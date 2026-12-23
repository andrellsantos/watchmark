# WatchMark: Chrome extension spec

**Version 2, December 23, 2026.** Replaces the first version. The popup and settings are now light, smaller and simpler, and the interface has two languages. Marks on YouTube did not change.

WatchMark marks YouTube videos the user has already seen. The list of seen videos lives in a Markdown (`.md`) file that the user owns and can change in the settings.

This document is the brief for building the extension. The images in `screens/` are the approved design, and `strings.json` has the interface text in English and Portuguese.

**How to read this spec**

- "Must" is required for v1. "Should" is expected unless there is a good reason not to.
- Items tagged **[Proposed]** were not explicitly decided by the product owner. They fill gaps in the design. Build them as written, and list them in your final summary so the owner can confirm.
- If an image and the text disagree, the text wins. Section 12 lists the known differences.
- Video titles and thumbnails in the images are sample content in Portuguese. Video IDs such as `sample_0006` are fake. The images show the English interface, except image 18.

## 1. Scope

**In v1**

- Mark seen videos on YouTube thumbnails, using a configurable `.md` file.
- Recognize a video in two ways only: **link ID** and **video title**.
- Three display modes: Dim, Badge only, Hide.
- Mark or unmark a video from its card and write the change to the file.
- Popup and a settings page with three tabs: MD file, Appearance, Detection.
- Interface in Brazilian Portuguese and US English, chosen in the settings.

**Out of v1**

- Recognizing videos by thumbnail image, image URL or image similarity.
- Marking videos automatically because they were played, or reading YouTube watch history.
- YouTube Data API, accounts, sync servers, analytics or any telemetry.
- A dark theme for the popup and settings.
- Mobile YouTube (`m.youtube.com`), YouTube Music, embedded players, other browsers.

## 2. The MD file

Each video is one line with its title and link. This is the main format:

```markdown
# Seen videos

## Investing
- [x] [Pare de escolher errado](https://www.youtube.com/watch?v=sample_0008)
- [ ] [Uma ação pode cair 50% e continuar cara](https://www.youtube.com/watch?v=sample_0003)

## Other
- [x] [Resumo em um minuto](https://www.youtube.com/shorts/sample_0021)
```

### 2.1 Parsing

- **MD-1** Read the file as UTF-8, one line at a time. Accept LF and CRLF, and an optional BOM.
- **MD-2** Track the current section from ATX headings (`#` to `######`). A section runs until the next heading of any level. Ignore fenced code blocks. **[Proposed]**
- **MD-3** Accept list markers `-`, `*` and `+`, any indentation, and `[x]` or `[X]` as checked.
- **MD-4** Extract an 11-character ID (`[A-Za-z0-9_-]{11}`, not followed by another ID character) from these forms, with any extra parameters:
  - `youtube.com/watch?v=ID`, with `v` anywhere in the query string
  - `youtu.be/ID`
  - `youtube.com/shorts/ID`, `/live/ID`, `/embed/ID`
  - Hosts `youtube.com`, `www.youtube.com` and `m.youtube.com`, with `http` or `https`
- **MD-5** The title is the Markdown link text. Without link text, use the rest of the line after removing the list marker, checkbox, URL and separators at the edges (`-`, `–`, `—`, `:`, `|`). Titles can contain escaped or balanced brackets.
- **MD-6** A line without a valid video link never counts as seen. Show it as "No link" in the settings.
- **MD-7** If the same ID appears more than once, count it once. It is seen if any of its lines counts as seen.
- **MD-8** Parsing must never throw on malformed input. Skip what cannot be read.

### 2.2 What counts as seen

One rule is active at a time:

| Setting value | Label | A line counts when |
|---|---|---|
| `checked` (default) | Only items checked with [x] | It is a checked list item |
| `any` | Any video link in the file | It has a valid video link |
| `section` | Only links in one section | It is under the heading named in "Section name" (case-insensitive, trimmed) |

With `section`, checkboxes are ignored: a `[ ]` item in the section counts as seen. Image 11 shows this.

### 2.3 Line status

| Status | Meaning |
|---|---|
| Seen | Has a valid link and matches the active rule |
| Not counted | Has a valid link but does not match the rule |
| No link | Has text but no valid video link |

Blank lines and headings are not listed.

## 3. Recognizing videos

- **DET-1 Link ID.** Read the ID from the card's own link (`href`) and compare it with the IDs in the file. This is exact and case-sensitive.
- **DET-2 Video title.** Compare the card's title with the titles in the file. Normalize both sides: Unicode NFD, remove combining marks, lowercase, replace every run of characters that are not letters or numbers (`[^\p{L}\p{N}]+`) with one space, then trim. Titles must then be equal. No fuzzy or partial matching. An empty normalized title never matches.
- **DET-3** Both options are on by default. Each has its own switch. At least one must stay on: turning off the last active one turns the other on.
- **DET-4** With both on, check the link first. If the card's ID exists anywhere in the file, the link decides the result, even when that line is not counted as seen. Use the title only when the ID is not in the file. **[Proposed]** This keeps a pending `[ ]` video from being marked because another video has the same title.
- **DET-5** Look up IDs and titles in a `Set` or `Map`. Do not scan the file for every card.
- **DET-6** Playlists, mixes, channels, ads and cards without a video link are never marked.

### 3.1 YouTube page behavior

YouTube is a single-page app that reuses elements. A card can start showing a different video without being re-created.

- **YT-1** Use one `MutationObserver` that covers `childList`, `subtree` and `attributes` with `attributeFilter: ['href']`. Batch work into one `requestAnimationFrame` or a short debounce. No polling loops.
- **YT-2** When a card's ID or title changes, clear the old mark and evaluate it again. A stale mark on the wrong video is a serious bug. Title text can change after `href`, so observe title changes too, for example with `characterData` limited to card titles.
- **YT-3** Run a full pass on `yt-navigate-finish`, but do not rely on it alone. It can fire before the thumbnails are updated.
- **YT-4** Keep all YouTube selectors in one file. Support both generations of cards:
  - Older: `ytd-rich-item-renderer`, `ytd-video-renderer`, `ytd-grid-video-renderer`, `ytd-compact-video-renderer`, `ytd-playlist-video-renderer`
  - Newer: `yt-lockup-view-model`, and `ytm-shorts-lockup-view-model` for Shorts
- **YT-5** A newer card can sit inside an older container. Resolve each video to one outer card so it is never marked or counted twice.
- **YT-6** Ignore changes made by the extension itself, to avoid observer loops.
- **YT-7** YouTube changes its markup often. **Check the selectors on the live site before building on them**, and fail quietly when nothing matches.

### 3.2 Where to mark

Every option is on by default except Shorts.

| Option | Where |
|---|---|
| Home | `/` |
| Subscriptions | `/feed/subscriptions` |
| Channel page | `/@handle`, `/channel/…`, `/c/…`, `/user/…` and their tabs |
| Members only | Cards with a members-only badge, on any page |
| Search results | `/results` |
| Recommended | Side and end-of-list suggestions on `/watch` |
| Playlists | `/playlist` and the playlist panel on `/watch` |
| Shorts | Shorts cards on any page |

- **WH-1** Members only and Shorts take priority over the page: a members-only card on a channel page follows the "Members only" option. **[Proposed]**
- **WH-2** Detect the members-only badge by structure or class, not by its text, because the text depends on the YouTube language. If no reliable signal exists, treat the card as a regular one and report it.

## 4. Marking on the page

![YouTube page with the popup open](screens/01-youtube-page-popup-open.png)

*Image 1. Default state: Dim mode with the popup open.*

### 4.1 Display modes

| Mode | Thumbnail | Badge | Title |
|---|---|---|---|
| Dim (default) | Grayscale, with opacity `1 - strength` (default strength 62%, so 0.38) | Yes | Secondary text color |
| Badge only | Unchanged | Yes | Unchanged |
| Hide | The whole card is removed from the layout | No | No |

![Badge only mode](screens/03-youtube-page-badge-only.png)

*Image 3. Badge only.*

![Hide mode](screens/04-youtube-page-hidden-mode.png)

*Image 4. Hide. The next cards take the free places.*

- **PG-1** Dim the image only. The badge keeps full opacity.
- **PG-2** Hide with `display: none` on the outer card. Never delete YouTube's elements. Hidden videos still count in the popup.
- **PG-3** The badge must not block clicks on the thumbnail or YouTube's hover preview (`pointer-events: none`).
- **PG-4** YouTube's own red progress bar is unrelated to WatchMark. Leave it alone.
- **PG-5** Changes in the settings or in the popup apply to open YouTube tabs without a reload.
- **PG-6** Turning the extension off removes every mark, button and hidden state.

### 4.2 Mark button

- **BT-1** Each recognized card gets a 44 × 44 px button with a check icon, to the right of the title.
- **BT-2** It is a real `<button>` with `aria-pressed`. Its label is "Mark as seen" or "Remove from seen list".
- **BT-3** Clicking it must not open the video or trigger YouTube's card click.
- **BT-4** It must not cover YouTube's three-dot menu. Where there is no room, as in the sidebar or Shorts, use a 32 px button over the thumbnail on hover and keyboard focus. **[Proposed]**

### 4.3 Toast

![Toast after marking a video](screens/02-youtube-page-dimmed-with-toast.png)

*Image 2. The fourth video was just marked.*

- **TS-1** After a change, show "Added to {file}" or "Removed from {file}" with an **Undo** button, at the bottom left. Use `role="status"`.
- **TS-2** Close it after 6 seconds, paused on hover and focus. A new action replaces it. **[Proposed]**
- **TS-3** Update the card right away. If the write fails, restore the card and say why in the toast.

## 5. Writing to the file

- **WR-1** With "Save when I mark a video" on, marking a new video adds one line: `- [x] [Title](https://www.youtube.com/watch?v=ID)`. Escape `\`, `[` and `]` in the title and remove line breaks.
- **WR-2** Add the line at the end of the file. With the `section` rule, add it at the end of that section, creating the section if needed.
- **WR-3** If the ID is already in the file as `[ ]`, change that item to `[x]` instead of adding a line. **[Proposed]**
- **WR-4** Unmarking **[Proposed]**:
  - With the `checked` rule, change `[x]` to `[ ]` on every line with that ID.
  - With `any` or `section`, delete the line only when it is a list item containing nothing but that video. Otherwise leave the file alone and say "This line has other text. Edit it in the file."
  - A video recognized only by title has a different or missing ID. Apply the change to the line whose title matched.
- **WR-5** Read the file again right before every write, and change only the affected lines. Keep the other bytes as they were: line endings, BOM, indentation, spacing and final newline.
- **WR-6** Queue writes so that quick clicks and several tabs cannot overwrite each other.
- **WR-7** Undo reverses only its own change. It must not restore an old copy of the whole file.
- **WR-8** With saving off, or with a web source, keep marks and unmarks in extension storage as local overrides on top of the file. The toast then says "Marked in WatchMark only" or "Unmarked in WatchMark only". **[Proposed]**
- **WR-9** With pasted text, always write to the stored text. There is no switch for it.

## 6. Popup

A small white popup, 280 px wide, with only the essentials: the on/off switch, how many videos on the page are seen, and a way into the settings. Do not add a large header or more controls.

| On | Off | First use | Access expired |
|---|---|---|---|
| ![On](screens/05-popup-on.png) | ![Off](screens/06-popup-off.png) | ![First use](screens/07-popup-first-use.png) | ![Expired](screens/08-popup-access-expired.png) |

- **PO-1 On.** Icon, name and switch in the first row. "4 of 9 seen here" and the settings button in the second. The numbers are the seen and total recognized videos on the current page. They update while the popup is open.
- **PO-2 Switch.** Turns marking on or off everywhere, not only on the current page.
- **PO-3 Off.** Shows "Marking is off" in place of the count.
- **PO-4 First use.** Shown when no source is set. "Choose file" opens the MD file tab. "Create a new file" opens the same tab, ready to create the file.
- **PO-5 Access expired.** Shown when Chrome no longer allows reading the file. Marks keep working from the last read. "Allow access" asks Chrome again. "Use another file" opens the MD file tab.
- **PO-6 Not on YouTube.** The same layout as On, with "Open YouTube to see your marks" in place of the count. **[Proposed]**
- **PO-7 Toolbar badge.** The icon shows the number of seen videos in that tab. No badge when it is 0 or when marking is off.
- **PO-8** The display mode and "read the file again" are not in the popup. They are in Appearance and MD file.

## 7. Settings page

A full-page options tab on a white background, with one centered column up to 760 px wide. The header has the name, three tabs and the language control. Each tab needs a working URL, for example `options.html#file`, `#appearance` and `#detection`. Changes save immediately, with no Save button.

### 7.1 MD file

![MD file, on this computer](screens/09-settings-file-local.png)

*Image 9. Local file with the default rule.*

![MD file, on the web](screens/10-settings-file-web.png)

*Image 10. Web source.*

![MD file, pasted text](screens/11-settings-file-paste-and-section-rule.png)

*Image 11. Pasted text, with the section rule selected.*

What each source shows:

| Control | On this computer | On the web | Paste text |
|---|---|---|---|
| Source field | File name, last read time | Address | Editable list |
| Read the file again | Yes | Yes | No |
| Change file | Yes | No | No |
| Reread automatically | Yes | Yes | No |
| Save when I mark a video | Yes | No | No |
| Counts as seen, and the video list | Yes | Yes | Yes |

- **SF-1 On this computer.** "Change file" opens the system file picker, for `.md`, `.markdown` and `.txt`.
- **SF-2 On the web.** An HTTPS address of a raw `.md` file, read only. Ask for host permission for that one origin when the user confirms the address. Convert `github.com/…/blob/…` links to `raw.githubusercontent.com`. **[Proposed]**
- **SF-3 Paste text.** The user edits the list directly. It is stored in the extension. This is the only source that shows the raw text.
- **SF-4 Counts as seen.** The three rules in section 2.2. The section name field appears only with the third one.
- **SF-5 Reread automatically.** Default on. Reads when a YouTube tab opens and every 5 minutes while at least one YouTube tab is open.
- **SF-6 Save when I mark a video.** Default on.
- **SF-7 Video list.** The title shows the number of unique seen videos. Each line shows its status, title and ID (section 2.3). It updates as the content or rule changes, and must stay smooth with 5,000 lines, for example by rendering only the visible rows.
- **SF-8** Switching sources keeps the settings of the others.

### 7.2 Appearance

![Appearance, Dim](screens/12-settings-appearance-dim.png)

*Image 12. Dim selected.*

![Appearance, Badge only](screens/13-settings-appearance-badge-only.png)

*Image 13. Badge only. Dim strength is not shown.*

![Appearance, Hide](screens/14-settings-appearance-hide.png)

*Image 14. Hide. No badge options.*

- **SA-1 Thumbnail effect.** Three preview cards: Dim, Badge only, Hide. They are the control and the preview. The badge in them follows the current text, color and corner, and the Dim card follows the strength.
- **SA-2 Dim strength.** 20% to 90%, step 1, default 62%. Only with Dim.
- **SA-3 Badge text.** Up to 18 characters. The default follows the language: "Seen" or "Já vi" (section 8). If empty, show only the check icon and keep the default text as its accessible name. **[Proposed]**
- **SA-4 Badge color.** Lime `#C8F04A` (default), Orange `#FF9A3D`, Pink `#FF6FB5`, White `#FFFFFF`. The badge text is always `#15180E`.
- **SA-5 Badge corner.** Top left (default), top right, bottom left, bottom right.
- **SA-6** **Do not ship the thumbnails from the images.** They belong to a YouTube channel. Draw a neutral sample thumbnail instead.

### 7.3 Detection

![Detection, matched by link](screens/15-settings-detection-link-match.png)

*Image 15. Recognized by link ID.*

![Detection, matched by title](screens/16-settings-detection-title-match.png)

*Image 16. Recognized by title, ignoring case.*

![Detection, not on the list](screens/17-settings-detection-not-on-list.png)

*Image 17. A video that is not on the list.*

- **SD-1** Switches for Link ID and Video title, following DET-3.
- **SD-2** The "Where to mark" checkboxes from section 3.2.
- **SD-3 Test a video.** Accepts a link or a title, and uses the same matching code as the YouTube page. It updates as the user types.
- **SD-4** The three example buttons fill the field. Take the first two from the user's own list when it has entries. **[Proposed]**

| Input | Title shown | Message |
|---|---|---|
| Seen, by link | Already seen | Recognized by the link ID. |
| Seen, by title | Already seen | Recognized by the title. |
| Valid ID, not seen | Not on the list | This ID is not marked as seen in {file}. |
| Title, not seen | Not on the list | No seen video has this title in {file}. |
| YouTube link without an ID, or other URL | Link without an ID | Check that the address is a YouTube video. |
| Matching option is off | Option turned off | Turn on “Link ID” to test a link. / Turn on “Video title” to test a title. |
| Empty | Nothing to test | Paste a link or type a video title. |

### 7.4 Narrow windows

![Settings in a narrow window](screens/19-settings-narrow.png)

*Image 19. At 400 px wide, the header wraps and there is no sideways scroll.*

## 8. Language

![Settings in Portuguese](screens/18-settings-in-portuguese.png)

*Image 18. The same page in Portuguese.*

- **LG-1** Two languages: Português (`pt-BR`) and English (`en-US`). The control is at the top right of the settings, on every tab. Each option is always written in its own language.
- **LG-2** On first use, follow Chrome's language: any `pt` variant opens in Portuguese, and everything else in English. **[Proposed]**
- **LG-3** A change applies at once to the settings, the popup, and the button labels and toasts on YouTube, without a reload. It is kept across sessions.
- **LG-4** `chrome.i18n.getMessage()` follows the browser language and cannot be switched by the user. **Load the interface text from the extension's own dictionaries.** Use `_locales` only for the name and description in the manifest.
- **LG-5** Take the text from `strings.json`, with `{name}` placeholders. Add typed keys. A missing translation must fail the build, not show an empty label.
- **LG-6** The badge text follows the language until the user types a custom one. After that, keep the custom text in both languages. **[Proposed]**
- **LG-7** Format numbers, dates and relative times with `Intl` in the chosen language. Handle singular and plural.
- **LG-8** Set `lang` on the popup and settings pages, and on the UI added to YouTube.
- **LG-9** Never translate file content, video titles or section names. A new file starts as `seen-videos.md` with "# Seen videos", or `videos-vistos.md` with "# Vídeos vistos". Changing the language later does not rename or edit it.

## 9. Visual design

White, simple and quiet. Lime marks only what is selected, seen or the main action. No dark backgrounds, large colored headers or decorative panels.

### 9.1 Colors

| Token | Value | Use |
|---|---|---|
| `white` | `#FFFFFF` | Popup and page background |
| `ink` | `#15180E` | Text, icons, switch track when on, checkboxes |
| `muted` | `#5C6150` | Secondary text, inactive tabs |
| `lime` | `#C8F04A` | Selected option, main button, "Seen" label, badge, switch knob when on, active tab line |
| `lime-soft` | `#DDF58F` | Active mark button on YouTube |
| `surface` | `#F4F5EF` | Segmented controls, unselected cards, neutral results |
| `language-track` | `#E9ECE0` | Background of the language control |
| `line` | `#E1E4D8` | Dividers |
| `border` | `#C3C7B6` | Secondary button borders |
| `field-border` | `#85896F` | Text fields, switch track when off, inactive check on YouTube |

Never use lime for text or thin icons on white, because the contrast is too low. On the YouTube page: dimmed title `#5C6150`, mark button border `#D8DACF`.

### 9.2 Type and sizes

- **Fonts:** Schibsted Grotesk (400 to 800) for the UI and JetBrains Mono (400, 500) for file names, IDs and file content. Bundle the font files with their licenses. Do not load them from the network.
- **Settings:** page title 28 px / 700, section title 17 px / 700, option label 15 px / 600, help text 14 px, status label 13 px / 600.
- **Popup:** name 16 px / 700, main text 15 px, help text 14 px.
- **Badge on YouTube:** 16 px / 800, padding `7px 13px 7px 10px`, radius 9 px, 12 px from the corner. Scale it down on small thumbnails, such as the sidebar.
- **Radii:** buttons and fields 10 px, segmented controls 11 px, preview cards 14 px.
- **Switch:** 44 × 26 px track, 18 px knob, 44 px touch area.
- **Segmented controls:** the selected option is lime. The language control is the exception: the selected option is white with a light shadow (`0 1px 3px rgba(21,24,14,.18)`).
- **Icon:** a lime rounded rectangle with an ink check, at 16, 32, 48 and 128 px.

### 9.3 Accessibility

- Everything works by keyboard, with a visible focus ring: 3 px, `#15180E`, 2 px away.
- Text contrast is at least 4.5:1. Never use color as the only signal.
- Use real buttons, inputs and labels. Switches use `role="switch"` and `aria-checked`.
- Respect `prefers-reduced-motion`.

## 10. Architecture

Manifest V3, TypeScript, no UI framework required. Minimum Chrome version: 122.

| Part | Responsibility |
|---|---|
| Content script | Finds cards, applies marks, shows buttons and toast |
| Service worker | Messages, alarms, write queue, toolbar badge, state in storage |
| Offscreen document | Reads and writes the local file |
| Popup | Section 6 |
| Options page | Section 7, file picker, permission requests |
| Shared core | Parser, matching, line editing, text dictionaries. Pure functions with no Chrome or DOM APIs |

### 10.1 Local file access

- **FA-1** Use the File System Access API. Pick with `showOpenFilePicker()` and create with `showSaveFilePicker()`, from the options page and after a click. A file picker opened from a popup can close the popup.
- **FA-2** Store the `FileSystemFileHandle` in IndexedDB. It cannot be stored in `chrome.storage`.
- **FA-3** The service worker cannot show pickers or permission prompts, and one published account also found the permission methods unusable there. Do file work in an offscreen document. Create it only once at a time, with a shared promise. No offscreen reason exists for file access, and `BLOBS` is the closest.
- **FA-4** Call `queryPermission()` before every read or write. If it is not `granted`, set the "access expired" state and keep the last parsed list. Never prompt in the background.
- **FA-5** Call `requestPermission({ mode })` only from a click. Use `readwrite` when writing is on and `read` when it is off. Try it in the popup. If the popup closes or the prompt does not appear, open the MD file tab with an "Allow access" button.
- **FA-6** Since Chrome 122, the prompt can offer "Allow on every visit". Without that choice, access ends when the browser session does, or earlier. Treat expiry as normal, not as an error.
- **FA-7** Handle a moved or deleted file (`NotFoundError`), a cancelled picker (`AbortError`) and a file locked by another app, each with a clear message.
- **FA-8** If the API is missing, as in Brave by default, offer Paste text and On the web instead.

**Test FA-1 to FA-6 in a small prototype before building the rest.** This is the riskiest part of the project, and Chrome's documentation does not cover extensions in detail. If file access does not work this way, stop and report it before choosing another approach.

### 10.2 Permissions

- `storage`, `alarms`, `offscreen`
- Host: `https://www.youtube.com/*`
- Optional host: `https://*/*`, requested for a single origin and only for a web source

Do not request `tabs`, `history`, `downloads`, `<all_urls>` or anything else without a stated reason.

### 10.3 Settings

Keep settings, the parsed list and local overrides in `chrome.storage.local`. Add a schema version for future migrations.

```ts
interface Settings {
  schemaVersion: 1;
  enabled: boolean;                               // true
  language: 'pt-BR' | 'en-US';                    // from Chrome's language on first use
  source: 'file' | 'url' | 'text';                // 'file'
  url: string;                                    // ''
  text: string;                                   // ''
  rule: 'checked' | 'any' | 'section';            // 'checked'
  section: string;                                // ''
  autoReload: boolean;                            // true
  writeOnMark: boolean;                           // true
  mode: 'dim' | 'badge' | 'hide';                 // 'dim'
  dimStrength: number;                            // 62
  badgeText: string | null;                       // null = default text of the language
  badgeColor: string;                             // '#C8F04A'
  badgeCorner: 'tl' | 'tr' | 'bl' | 'br';         // 'tl'
  matchLink: boolean;                             // true
  matchTitle: boolean;                            // true
  places: {
    home: boolean; subscriptions: boolean; channel: boolean; members: boolean;
    search: boolean; recommended: boolean; playlists: boolean; // all true
    shorts: boolean;                              // false
  };
}
```

### 10.4 Safety and performance

- **SP-1** The list and the user's activity never leave the computer. The only network request the extension makes is the web source, when set.
- **SP-2** Treat file content and YouTube titles as untrusted text. Insert them with `textContent`, never as HTML. No remote code.
- **SP-3** Isolate injected UI from YouTube's styles, for example with Shadow DOM.
- **SP-4** With 5,000 lines in the file, evaluating 100 new cards should take under 16 ms on a typical laptop.
- **SP-5** When the extension is reloaded or updated, old content scripts must stop quietly, without console errors.
- **SP-6** No interface text in the code. All of it comes from the dictionaries (section 8).

## 11. Acceptance checks

**Automated: core**

1. Every link form in MD-4 gives the right ID. IDs with 10 or 12 characters are rejected.
2. The file in images 9 and 11 gives 6 seen videos with `checked`, 7 with `any`, and 5 with `section` set to "Investing".
3. "PARE de escolher errado!" matches "Pare de escolher errado". "Pare de escolher" does not.
4. A card whose ID is in the file as `[ ]` is not marked, even if its title matches a seen video.
5. Marking, unmarking and undoing keep every other byte, in LF and CRLF files, with and without a BOM or final newline.
6. Titles with `[`, `]`, `\`, emoji and non-Latin letters survive being written and read again.
7. Turning off the last active detection option turns the other on.
8. Both dictionaries have the same keys and placeholders. Chrome set to `pt-BR` or `pt-PT` starts in Portuguese; `en-GB` or `es` starts in English.

**Automated: page, with saved HTML samples**

9. Older and newer cards are found, and nested cards count once.
10. When a card's `href` and title change to another video, the old mark disappears and the new video is evaluated.
11. Turning marking off restores the page.

**Manual, in Chrome**

12. Choose a file, restart Chrome, and check both permission choices. When access expires, marks remain and the popup shows image 8.
13. Mark ten videos quickly in two tabs. All ten are in the file, once each.
14. Edit the file in a text editor. The change appears after a reread, and later writes keep it.
15. Move between Home, a channel, a video and Search without reloading. No stale marks.
16. Check each place in section 3.2, including members-only cards.
17. Change the language with a YouTube tab and the settings open. Both update without a reload, a custom badge text stays, and nothing is cut off in either language.
18. Compare the popup and settings with the images.

## 12. Known differences from the images

- **Images 1 to 4** simplify the YouTube page. Match the marks, button, badge and toast, not YouTube's own layout. The real cards also have YouTube's three-dot menu.
- **Image 1** shows the popup over the page without Chrome's own frame. Chrome draws the frame and shadow.
- **Image 11** shows a custom section name typed by the user. The field starts empty.
- **Short corner names** in the Portuguese interface ("Alto esq.") need the full name as accessible text ("Alto à esquerda").
- **YouTube dark theme was not designed**, and the owner does not use it. **[Proposed]** Keep the marks readable there: same dimming, `#F4F7EA` for the inactive check, `#6E7657` for the button border and a transparent button background.

## 13. Suggested order

1. Prototype file access (section 10.1) and check the live YouTube selectors (section 3.1). Report the results.
2. Core with tests: parser, matching, line editing.
3. Content script with pasted text as the source: marks, modes, places.
4. Local file reading, permission states and automatic reread.
5. Mark button, writing, toast and undo.
6. Popup, then settings, with both languages from the start.
7. Web source, accessibility pass and all acceptance checks.

Deliver the source, a build that loads through "Load unpacked", tests, and a README with setup steps. In the final summary, list the **[Proposed]** items, anything that differs from this spec, and any check that was not run.

## 14. References

- [Persistent permissions for the File System Access API](https://developer.chrome.com/blog/persistent-permissions-for-the-file-system-access-api) (Chrome)
- [File System Access API](https://developer.chrome.com/docs/capabilities/web-apis/file-system-access) (Chrome)
- [File System Access API in a Chrome extension](https://dev.to/ashimanski/file-system-access-api-in-a-chrome-extension-8-things-that-broke-326m) (a developer's account; the source for the worker and offscreen notes in FA-3)
- [chrome.i18n](https://developer.chrome.com/docs/extensions/reference/api/i18n) (Chrome)
- [Reused YouTube thumbnail elements](https://stackoverflow.com/questions/74302553) (Stack Overflow; background for YT-2 and YT-3)
- [YouTube's different video elements](https://www.notaspider.dev/blog/youtube-like-preview) (a developer's account; background for YT-4)
