# Watchmark: requirements

This file is the source of truth for **what Watchmark must do and why**.
- It started as a copy of the approved brief `design/initial-requirements.md`, written with Claude Design on 2026-12-22.
- On 2026-12-23 the owner replaced the brief with its version 2 (light popup and settings, two languages), with new screens and `design/strings.json`. The changes are recorded here as new and superseded items (§0).
- The brief stays unchanged as the original input. This file is the one that changes.
- The approved design is in `design/screens/`, and the interface text in English and Portuguese is in `design/strings.json`.

**How to read it**

- "Must" is required for v1. "Should" is expected unless there is a good reason not to.
- Items tagged **[Proposed]** were not explicitly decided by the product owner. They fill gaps in the design. Build them as written. Each one is listed in §16 until the owner confirms it.
- If an image and the text disagree, the text wins. Section 11 lists the known differences.
- Video titles and thumbnails in the images are sample content in Portuguese. Video IDs such as `sample_0006` are fake. ~~Everything else in the UI is in English.~~ The images show the English interface, except image 18, which shows the Portuguese one (LG-1, 2026-12-23).

**How to change it**

- IDs are stable: `MD-4`, `DET-2`, `AC-5`, `NM-1`, `D-03` and so on. Never renumber or reuse an ID.
- To change a behavior:
  1. Strike the old text and add `Superseded by <ID> (<date>)`.
  2. Add the new item with a new ID.
  3. Add a row to §0.
- Decisions made while planning or building get a `D-xx` row in §14.
- See `CLAUDE.md` for the full process.

**Status**

- The status of each group of requirements is kept in §15.
- The values are `Planned`, `Implemented – unverified` (code and tests, not yet tried in Chrome), `Implemented` and `Superseded`.
- On 2026-12-22 (release 0.1.0), every group in §15 is `Implemented` or `Implemented – unverified`, except AC-11 to AC-16, which are `Not run – needs Chrome (owner)` (§16). Nothing is `Planned`.
- On 2026-12-23 the brief's version 2 added new groups to §15. The plan is `docs/superpowers/plans/2026-12-23-watchmark-v2.md`.
- On 2026-12-23 (release 0.2.0), every group of brief version 2 is `Implemented – unverified`: its code and tests are done, and none of it has been tried in Chrome. AC-11 to AC-16 and AC-18 are `Not run – needs Chrome (owner)` (§16). Nothing is `Planned`.

## 0. Requirement history

Newest last. Each row names the IDs it touches and where the change came from.

| Date | Change | IDs | Source |
|---|---|---|---|
| 2026-12-22 | Initial requirements, copied from the brief. The acceptance checks are numbered AC-1 to AC-16. | all | `design/initial-requirements.md` |
| 2026-12-22 | The name changes from "WatchMark" to **Watchmark**, with only the W in upper case. This applies in Chrome, in the UI text (WR-8 toasts) and in the docs. | NM-1, WR-8, PG-4, §11 | User, planning session |
| 2026-12-22 | Planning decisions D-01 to D-16 are recorded. | §14 | `docs/superpowers/plans/2026-12-22-watchmark-v1.md` |
| 2026-12-22 | D-17: a successful write to the file or the pasted text removes that video's local override, and undo puts it back. D-15 is read as the state at write time, not the stored `cache.state`. | D-17, D-15, WR-7, WR-8 | Task 10 review, controller ruling |
| 2026-12-22 | D-20: DET-6 is read by structure. A card with `yt-collection-thumbnail-view-model` is a collection and is never marked; a single video whose link has `list=RD…&start_radio=1` is a video. | D-20, DET-6 | Task 7, controller ruling after the spike |
| 2026-12-22 | D-22: a click on the mark button acts on the video its card shows at click time. The card flips at once through an in-memory pending mark. With a file source, writing on and no file chosen, there is no button. | D-22, BT-3, TS-3, YT-2, D-15 | Task 11, controller ruling |
| 2026-12-22 | D-23: on `touchstart` the mark button only stops the event; `click`, `mousedown` and `pointerdown` also call `preventDefault()`. This overrides the Task 11 brief's BT-3 list. | D-23, BT-3 | Task 11 review, controller ruling |
| 2026-12-22 | D-24: a mark that cannot reach the file is kept as a pending local mark, shown at once, and written to the file the next time access is `ok`. D-15 is superseded. New WR-10 and PO-10; TS-3 and FA-6 changed in part. | D-24, D-15, WR-10, PO-10, TS-3, FA-6, AC-12 | Owner decision after the Chrome check (2026-12-22) |
| 2026-12-22 | BT-5: on cards where YouTube lays the three-dot menu out of the flow, the mark button sits right below the menu, centered under it, instead of beside it. D-25: the lockup menu selector uses `:last-of-type`. | BT-5, BT-4, D-25, YT-4 | Owner, Chrome screenshot after Task 11 |
| 2026-12-22 | D-27: Undo has no keyboard shortcut; the keyboard path to reverse a mark is the mark button itself, and the toast's timer pauses while the pointer is over the toast or focus is inside it (already TS-2). D-28: the ink focus ring is drawn only on lime (the header and what sits in it, and inside a checked option), never outside a lime button on the dark page. The §8.3 pass found the second as a bug. | D-27, D-28, TS-2, §8.3 | Task 17, controller ruling and audit |
| 2026-12-22 | WR-11: a file that is not UTF-8 is never rewritten. The edit path decodes strictly and answers `encoding` without opening a writable stream; a mark says so in the toast and keeps nothing; the flush stops. Found by the final whole-branch review: a Windows-1252 or UTF-16 file was rewritten with U+FFFD in place of every non-UTF-8 byte. | WR-11, WR-5, WR-10 | Final review, controller ruling |
| 2026-12-22 | FA-9, D-29: a change of file or source sends a fresh reread: a failed read then leaves an empty list with the new name instead of keeping the old list, and `readAt` 0 gets its own popup sentence. A waiting reread is shared, a running one never is. Found by the final whole-branch review (after Change file with a refused prompt the popup said "from 1970-01-01", and after a switch the page kept the other source's list). | FA-9, D-29, FA-4, PO-7 | Final review, controller ruling |
| 2026-12-23 | Brief version 2. The popup and the settings are light, smaller and simpler; the interface has two languages, Brazilian Portuguese and US English, chosen in the settings; the text comes from `design/strings.json`. Marks on YouTube did not change. New: LG-1 to LG-9 (§7.5), PO-11 to PO-14, SG-1, SG-2, SF-11 to SF-13, SA-7 to SA-9, SD-5, WR-12, AC-17, AC-18 and §8.4 to §8.6. Superseded: PO-1, PO-3 to PO-6, SF-6 to SF-9, SA-1, SA-3, SA-6, WR-9, SP-6, D-11, D-28, the §6 and §7 intros, the §7.4 text, §8.1 to §8.3, the `badgeText` line of §9.3 and three items of §11. Copy now follows `strings.json`: a label quoted in an older item, such as "Write to the file when I mark a video" or "Marking is turned off", reads as its `strings.json` text ("Save when I mark a video", "Marking is off"). The brief renumbered its own PO, SF and acceptance IDs; this file keeps its IDs (D-03), mapped below. | LG-1 to LG-9, PO, SG, SF, SA, SD-5, WR-9, WR-12, SP-6, AC-17, AC-18, §8, D-11, D-28 | Owner: `design/initial-requirements.md` v2, `design/screens/`, `design/strings.json` |
| 2026-12-23 | With the popup's file row gone, the pending-marks line (PO-10) shows in the popup's Access expired view and on the MD file tab under the file's status (PO-15, D-35). | PO-10, PO-15, D-35 | Owner decision, planning session |
| 2026-12-23 | Planning decisions D-30 to D-36 are recorded. | §14 | `docs/superpowers/plans/2026-12-23-watchmark-v2.md` |
| 2026-12-23 | Popup copy (Task 4): `expiredBody` is now `strings.json`'s "For now, the last read is used, from {date}." (it no longer names the file or the video count); `expiredBodyNoRead` is reworded to "For now, the page has no list from {file}." **[Proposed]**; `popupCount` is `strings.json`'s "{seen} of {total} seen here". | FA-9, PO-7, PO-11 | Owner: `design/strings.json`; the reword is the implementer's |
| 2026-12-23 | Final whole-branch review fixes: FA-9's list of senders no longer names **Use this address** (struck; the senders are Enter and the read-again button with a new address, SF-13); Enter with the saved address unchanged rereads with no prompt, like the button (SF-13); the MD file tab's heading is "MD file" and it has no "Sync" heading and no rule help lines, as in images 9 to 11 (`ruleCheckedHelp`, `ruleAnyHelp`, `ruleSectionHelp` and `syncTitle` removed; `fileTitle` is now the source group's accessible name); AC-13 and AC-16 wording follows PO-14 and images 5 to 19. | FA-9, SF-13, SF-4, AC-13, AC-16 | final whole-branch review, controller's ruling: the approved screens govern where the text is silent |

**Brief version 2 IDs → this file.** Popup: the brief's PO-1 is PO-11, PO-2 is PO-2, PO-3 is PO-12, PO-4 is PO-13, PO-5 is PO-7, PO-6 is PO-8, PO-7 is PO-9, PO-8 is PO-14. MD file: the brief's SF-1 to SF-5 are SF-1 to SF-5, its SF-6 is SF-11 (the Save switch, now shown only for a file), its SF-7 is SF-12 and its SF-8 is SF-10; its source table is SF-11. Acceptance: the brief's 1 to 7 are AC-1 to AC-7, its 8 is AC-17, 9 to 11 are AC-8 to AC-10, 12 to 16 are AC-11 to AC-15, 17 is AC-18 and 18 is AC-16. The brief's §8 Language is §7.5 here, and its §9 Visual design is §8.4 to §8.6.

## 1. Scope

- **NM-1** The extension is named **Watchmark**, with only the W in upper case, in Chrome, in every UI text and in the docs. Added 2026-12-22 by the user. The brief and the screens say "WatchMark".

**In v1**

- Mark seen videos on YouTube thumbnails, using a configurable `.md` file.
- Recognize a video in two ways only: **link ID** and **video title**.
- Three display modes: Dim, Badge only, Hide.
- Mark or unmark a video from its card and write the change to the file.
- Popup and a settings page with three tabs: MD file, Appearance, Detection.
- Interface in Brazilian Portuguese and US English, chosen in the settings (LG-1, added 2026-12-23).

**Out of v1**

- Recognizing videos by thumbnail image, image URL or image similarity.
- Marking videos automatically because they were played, or reading YouTube watch history.
- YouTube Data API, accounts, sync servers, analytics or any telemetry.
- A dark theme for the popup and settings (added 2026-12-23).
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

With `section`, checkboxes are ignored: a `[ ]` item in the section counts as seen. Image 10 shows this.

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

![YouTube page with the popup open](design/screens/01-youtube-page-popup-open.png)

*Image 1. Default state: Dim mode with the popup open.*

### 4.1 Display modes

| Mode | Thumbnail | Badge | Title |
|---|---|---|---|
| Dim (default) | Grayscale, with opacity `1 - strength` (default strength 62%, so 0.38) | Yes | Secondary text color |
| Badge only | Unchanged | Yes | Unchanged |
| Hide | The whole card is removed from the layout | No | No |

![Badge only mode](design/screens/03-youtube-page-badge-only.png)

*Image 3. Badge only.*

![Hide mode](design/screens/04-youtube-page-hidden-mode.png)

*Image 4. Hide. The next cards take the free places.*

- **PG-1** Dim the image only. The badge keeps full opacity.
- **PG-2** Hide with `display: none` on the outer card. Never delete YouTube's elements. Hidden videos still count in the popup.
- **PG-3** The badge must not block clicks on the thumbnail or YouTube's hover preview (`pointer-events: none`).
- **PG-4** YouTube's own red progress bar is unrelated to Watchmark. Leave it alone.
- **PG-5** Changes in settings or in the popup apply to open YouTube tabs without a reload.
- **PG-6** Turning the extension off removes every mark, button and hidden state.

### 4.2 Mark button

- **BT-1** Each recognized card gets a 44 × 44 px button with a check icon, to the right of the title.
- **BT-2** It is a real `<button>` with `aria-pressed`. Its label is "Mark as seen" or "Remove from seen list".
- **BT-3** Clicking it must not open the video or trigger YouTube's card click.
- **BT-4** It must not cover YouTube's three-dot menu. Where there is no room, as in the sidebar or Shorts, use a 32 px button over the thumbnail on hover and keyboard focus. **[Proposed]**
- **BT-5** On video cards where YouTube lays the three-dot menu out of the flow at the top right, the mark button sits right below the menu, centered under it, and the title never runs under the button. Where the menu is in the flow, and for compact cards and cards with no menu, BT-4 is unchanged. *(Owner, 2026-12-22, after a Chrome screenshot of the Task 11 fix.)*
  - The host stays in the title's row after the menu container, so it still takes its width in the row and the title wraps before it. The Tab order is the menu, then the button.
  - Its top is 4 px below the menu container's bottom and its center lines up with the menu's center; it is never pushed past the row's inline end.
  - Measured once per placing; a width of 0 means "not laid out yet" and is asked again on the next pass.

### 4.3 Toast

![Toast after marking a video](design/screens/02-youtube-page-dimmed-with-toast.png)

*Image 2. The fourth video was just marked.*

- **TS-1** After a change, show "Added to {file}" or "Removed from {file}" with an **Undo** button, at the bottom left. Use `role="status"`.
- **TS-2** Close it after 6 seconds, paused on hover and focus. A new action replaces it. **[Proposed]**
- **TS-3** Update the card right away. ~~If the write fails, restore the card and say why in the toast.~~ Superseded in part by WR-10 and D-24 (2026-12-22): for a file source, a file that cannot be reached keeps the mark pending, the card stays marked and the toast says so. Any other failure still restores the card and says why.

## 5. Writing to the file

- **WR-1** With "Write to the file when I mark a video" on, marking a new video adds one line: `- [x] [Title](https://www.youtube.com/watch?v=ID)`. Escape `\`, `[` and `]` in the title and remove line breaks.
- **WR-2** Add the line at the end of the file. With the `section` rule, add it at the end of that section, creating the section if needed.
- **WR-3** If the ID is already in the file as `[ ]`, change that item to `[x]` instead of adding a line. **[Proposed]**
- **WR-4** Unmarking **[Proposed]**:
  - With the `checked` rule, change `[x]` to `[ ]` on every line with that ID.
  - With `any` or `section`, delete the line only when it is a list item containing nothing but that video. Otherwise leave the file alone and say "This line has other text. Edit it in the file."
  - A video recognized only by title has a different or missing ID. Apply the change to the line whose title matched.
- **WR-5** Read the file again right before every write, and change only the affected lines. Keep the other bytes as they were: line endings, BOM, indentation, spacing and final newline.
- **WR-6** Queue writes so that quick clicks and several tabs cannot overwrite each other.
- **WR-7** Undo reverses only its own change. It must not restore an old copy of the whole file.
- **WR-8** With writing off, or with a web source, keep marks and unmarks in extension storage as local overrides on top of the file. The toast then says "Marked in Watchmark only" or "Unmarked in Watchmark only". **[Proposed]**
- **WR-9** ~~With pasted text, write to the stored text.~~ Superseded by WR-12 (2026-12-23).
- **WR-12** With pasted text, always write to the stored text. There is no switch for it: `writeOnMark` applies only to a file source (SF-11), so WR-8's "writing off" means a file source with writing off. Added 2026-12-23 (brief v2 WR-9).
- **WR-10** Pending marks (D-24). With a file source and writing on, when the file cannot take a mark now (the offscreen edit answers `expired`, `missing`, `locked` or `error`, or throws):
  - The mark is kept as a pending mark: `pending` in `chrome.storage.local`, in click order, at most one entry per ID. A newer click on the same ID replaces the old entry and moves it to the end. Each entry is `{ id, seen, title }`.
  - The override for that ID is set at once, so the page shows the mark (WR-8 path). The file and the cached text are untouched, and `cache.state` shows why.
  - The answer is `ok: true` with the toast "Saved in Watchmark. It goes into {file} when you allow access." (with no file name yet: "...into your list..."). **[Proposed]** Its Undo restores the override and the pending entry from before the click.
  - After any reread that gives `state: 'ok'` for a file source (the popup's Allow access, the settings page's Change file and Allow access, the alarm, `hello`), the pending entries are written to the file that is current then, in order, inside the same queue job (WR-6):
    - a written entry leaves `pending`, and its override is removed (D-17);
    - an entry whose line has other text leaves `pending` and keeps its override;
    - a `conflict` or a file state stops the flush. That entry and the rest stay, in place, and `cache.state` shows the state.
    - The cache, the overrides and `pending` are each saved once at the end.
  - Every mark that decides an ID (to the file, to the pasted text, or local through WR-8) drops that ID's pending entry, so a later flush cannot write an older value over it. Undo puts the dropped entry back.
  - While writing is off (`writeOnMark` false) the entries stay stored and are not flushed. They are written at the first reread with access `ok` after writing is turned on again.
  - Other sources are unchanged (WR-8, WR-9).
  - Acceptance: AC-12 still holds. Ten marks while access is expired, then one Allow access, give ten lines with each ID once and an empty `pending`.
- **WR-11** A file that is not UTF-8 is never rewritten (added after the final review, 2026-12-22). The edit path decodes the file with a strict UTF-8 decoder (the BOM is kept). If a byte is not valid UTF-8, such as a Windows-1252 `ç` or a UTF-16 file, nothing is written: no writable stream is opened, and the offscreen edit answers `{ error: 'encoding' }`.
  - The read path stays lossy, so the marks from such a file still show. Reading never writes.
  - A mark, or the Undo of a file mark, that gets `encoding` answers `ok: false` with the toast "Couldn't write to {file}: it isn't saved as UTF-8. Save it as UTF-8 to mark from YouTube." (`errEncoding`) **[Proposed]**. It sets no override and adds no pending entry.
  - The flush of pending marks treats `encoding` like `conflict`: it stops, and that entry and the rest stay.
  - Acceptance: a Windows-1252 file and a UTF-16 LE file with a BOM come back byte for byte as they were, and a UTF-8 file with a BOM is still edited with its BOM kept (WR-5).

## 6. Popup

~~360 px wide. It has four states.~~ Superseded by PO-14 (2026-12-23). The images are the brief's version 2:

| On | Off | First use | Access expired |
|---|---|---|---|
| ![On](design/screens/05-popup-on.png) | ![Off](design/screens/06-popup-off.png) | ![First use](design/screens/07-popup-first-use.png) | ![Expired](design/screens/08-popup-access-expired.png) |

- **PO-1** ~~**Connected.** Shows how many recognized videos on the current page are seen and the total: "4 of 9 videos on this page already seen". Updates while the popup is open.~~ Superseded by PO-11 (2026-12-23).
- **PO-2 Switch.** Turns marking on or off everywhere, not only on the current page.
- **PO-3** ~~**Mode.** Dim, Badge only or Hide. Same setting as in Appearance.~~ Superseded by PO-14 (2026-12-23).
- **PO-4** ~~**File row.** File name, number of seen videos and time of the last read. The button reads the file again.~~ Superseded by PO-14 (2026-12-23).
- **PO-5** ~~**Turned off.** Gray header and "Marking is turned off". Do not show a count.~~ Superseded by PO-12 (2026-12-23).
- **PO-6** ~~**First use.** Shown when no source is set. "Choose MD file" opens the MD file tab. "Create a new file" opens the same tab, ready to create `seen-videos.md`.~~ Superseded by PO-13 (2026-12-23).
- **PO-7 Access expired.** Shown when Chrome no longer allows reading the file. Marks keep working from the last read. "Allow access" asks Chrome again. "Use another file" opens the MD file tab.
- **PO-8 Not on YouTube.** The connected layout, with "Open YouTube to see your marks" in place of the count. **[Proposed]**
- **PO-9 Toolbar badge.** The icon shows the number of seen videos in that tab. No badge when it is 0 or when marking is off.
- **PO-10 Pending marks.** When `pending` has entries, the source is a file and writing is on, ~~the file row and the Access expired view show~~ (where: superseded by PO-15, 2026-12-23) one more line: "{N} marks waiting to be written to {file}", or "1 mark waiting to be written to {file}" (with no file name yet: "...written to your list"). **[Proposed]** While writing is off nothing is waiting to be written, so the line is hidden. **Allow access** already reads again, and that writes them (WR-10).
- **PO-11 On.** Added 2026-12-23. The icon, the name and the switch in the first row. "{seen} of {total} seen here", with the two numbers in bold, and the settings button in the second. The numbers are the seen and total recognized videos on the current page, and they update while the popup is open (image 5).
- **PO-12 Off.** Added 2026-12-23. "Marking is off", in the muted color, in place of the count. No number (image 6).
- **PO-13 First use.** Added 2026-12-23. Shown when no source is set. The title "Choose your MD file", the help text, the main button "Choose file", which opens the MD file tab, and the link "Create a new file", which opens the same tab ready to create the file, named for the language (LG-9). This view has no switch (image 7).
- **PO-14 Only the essentials.** Added 2026-12-23. A small white popup, 280 px wide: the on/off switch, how many videos on the page are seen, and a way into the settings (the settings button, named "Open settings", opens the options page). The display mode and "Read the file again" are not in the popup; they are in Appearance and MD file. No large header and no other controls.
- **PO-15 Where pending marks show.** Added 2026-12-23 by the owner (D-35). When PO-10's conditions hold, its line shows in the Access expired view, under the body text, and on the MD file tab, under the file's status line. The On view does not show it.

## 7. Settings page

~~A full-page options tab with three sections. It needs a working URL for each, for example `options.html#file`, `#appearance` and `#detection`. Changes save immediately, with no Save button.~~ Superseded by SG-1 (2026-12-23).

- **SG-1** Added 2026-12-23. A full-page options tab on a white background, with one centered column up to 760 px wide. The header has the icon and name, the three tabs and the language control (LG-1). Each tab has a working URL: `options.html#file`, `#appearance` and `#detection`. Changes save at once, with no Save button.

### 7.1 MD file

![MD file, on this computer](design/screens/09-settings-file-local.png)

*Image 9. Local file with the default rule.*

![MD file, on the web](design/screens/10-settings-file-web.png)

*Image 10. Web source.*

![MD file, pasted text](design/screens/11-settings-file-paste-and-section-rule.png)

*Image 11. Pasted text, with the section rule selected.*

- **SF-1 On this computer.** Shows the file name and state. "Change file" opens the system file picker, for `.md`, `.markdown` and `.txt`.
- **SF-2 On the web.** An HTTPS address of a raw `.md` file, read only. Ask for host permission for that one origin when the user confirms the address. Convert `github.com/…/blob/…` links to `raw.githubusercontent.com`. **[Proposed]**
- **SF-3 Paste text.** The user edits the list directly. It is stored in the extension.
- **SF-4 What counts as seen.** The three rules in section 2.2. "Section name" appears only with the third one.
- **SF-5 Reread the file automatically.** Default on. Reads when a YouTube tab opens and every 5 minutes while at least one YouTube tab is open.
- **SF-6** ~~**Write to the file when I mark a video.** Default on. Disabled for a web source.~~ Superseded by SF-11 (2026-12-23): "Save when I mark a video", default on, shown only for a file.
- **SF-7** ~~**Count.** Number of unique seen videos, updated as the content or rule changes.~~ Superseded by SF-12 (2026-12-23).
- **SF-8** ~~**File content.** Editable for pasted text. Read-only for a local file or web source. **[Proposed]** It prevents accidental edits to the user's file.~~ Superseded by SF-11 (2026-12-23): only pasted text shows the raw text.
- **SF-9** ~~**How the extension read each line.** Status, title and ID for each line. Must stay smooth with 5,000 lines, for example by rendering only the visible rows.~~ Superseded by SF-12 (2026-12-23).
- **SF-10** Switching sources keeps the settings of the others.
- **SF-11 What each source shows.** Added 2026-12-23 (brief v2 §7.1).

  | Control | On this computer | On the web | Paste text |
  |---|---|---|---|
  | Source field | File name, last read time | Address | Editable list ("Video list") |
  | Read the file again | Yes | Yes | No |
  | Change file | Yes | No | No |
  | Reread automatically | Yes | Yes | No |
  | Save when I mark a video | Yes | No | No |
  | Counts as seen, and the video list | Yes | Yes | Yes |

  - Only pasted text shows the raw text. A local file and a web source show no file content.
  - Under the address: "Read only. Marked videos are kept in the extension."
  - With a file source, under the file's status line: PO-10's pending line (PO-15), and **Allow access** when access has expired (FA-5).
  - The section name field shows only with the `section` rule and starts empty (§11).
- **SF-12 Video list.** Added 2026-12-23. Its title gives the number of unique seen videos ("6 seen videos in the list", "1 seen video in the list"). Each line shows its status pill (Seen, Not counted, No link; §2.3), its title ("No title" when the line has none) and its ID. It updates as the content or the rule changes, and stays smooth with 5,000 lines by drawing only the visible rows.
- **SF-13 Confirming the address.** Added 2026-12-23, **[Proposed]** (D-33). Image 10 has no "Use this address" button. Enter in the address field, or the read-again button beside it, confirms the address: the permission request of SF-2 runs first in that key press or click, and a granted address is saved and read. With the saved address unchanged, the button just reads it again.

### 7.2 Appearance

![Appearance, Dim](design/screens/12-settings-appearance-dim.png)

*Image 12. Dim selected.*

![Appearance, Badge only](design/screens/13-settings-appearance-badge-only.png)

*Image 13. Badge only. Dim strength is not shown.*

![Appearance, Hide](design/screens/14-settings-appearance-hide.png)

*Image 14. Hide. No badge options.*

- **SA-1** ~~**Thumbnail effect.** Dim, Badge only, Hide.~~ Superseded by SA-7 (2026-12-23).
- **SA-2 Dim strength.** 20% to 90%, step 1, default 62%. Only with Dim.
- **SA-3** ~~**Badge text.** Up to 18 characters, default "Seen". If empty, show only the check icon and keep "Seen" as its accessible name. **[Proposed]**~~ Superseded by SA-8 (2026-12-23).
- **SA-4 Badge color.** Lime `#C8F04A` (default), Orange `#FF9A3D`, Pink `#FF6FB5`, White `#FFFFFF`. The badge text is always `#15180E`.
- **SA-5 Badge corner.** Top left (default), top right, bottom left, bottom right.
- **SA-6** ~~**Preview.** Updates live. **Do not ship the thumbnails from the images.** They belong to a YouTube channel. Draw two neutral sample thumbnails instead.~~ Superseded by SA-9 (2026-12-23).
- **SA-7 Thumbnail effect.** Added 2026-12-23. Three preview cards, Dim, Badge only and Hide, are both the control (one radio group) and the preview. The selected card is lime. The badge in them follows the current text, color and corner, the Dim card follows the strength, and they follow the controls before they save (D-26). The Hide card is an empty dashed frame; with Hide selected, "The card leaves the page and the next ones take its place." shows under the cards. Dim strength shows only with Dim (SA-2); badge text, color and corner show with Dim and Badge only (images 12 to 14). Colors are round swatches whose names are their accessible names; corners are a segmented control.
- **SA-8 Badge text.** Added 2026-12-23, **[Proposed]**. Up to 18 characters. While the user has not typed one (`badgeText: null`), the badge shows the language's default, "Seen" or "Já vi" (LG-6), and the field shows that text (D-34). If the typed text is empty, show only the check icon and keep the language's default text as its accessible name.
- **SA-9** Added 2026-12-23. **Do not ship the thumbnails from the images.** They belong to a YouTube channel. Draw one neutral sample thumbnail with CSS, used in the Dim and Badge only cards.

### 7.3 Detection

![Detection, matched by link](design/screens/15-settings-detection-link-match.png)

*Image 15. Recognized by link ID.*

![Detection, matched by title](design/screens/16-settings-detection-title-match.png)

*Image 16. Recognized by title, ignoring case.*

![Detection, not on the list](design/screens/17-settings-detection-not-on-list.png)

*Image 17. A video that is not on the list.*

- **SD-1** Switches for Link ID and Video title, following DET-3.
- **SD-2** The "Where to mark" checkboxes from section 3.2.
- **SD-3 Test a video.** Accepts a link or a title, and uses the same matching code as the YouTube page. It updates as the user types.
- **SD-4** The three sample buttons fill the field. Take the first two from the user's own list when it has entries. **[Proposed]**
- **SD-5** Added 2026-12-23. The sample buttons are labelled "Link", "Title" and "Not on the list", after the word "Examples" (images 15 to 17). What they fill in follows SD-4. The result is a panel: lime for "Already seen", `surface` for every other row of the table.

| Input | Title shown | Message |
|---|---|---|
| Seen, by link | Already seen | Recognized by the link ID. |
| Seen, by title | Already seen | Recognized by the title. |
| Valid ID, not seen | Not on the list | This ID is not marked as seen in {file}. |
| Title, not seen | Not on the list | No seen video has this title in {file}. |
| YouTube link without an ID, or other URL | Link without an ID | Check that the address is a YouTube video. |
| Matching option is off | Option turned off | Turn on "Link ID" to test a link. / Turn on "Video title" to test a title. |
| Empty | Nothing to test | Paste a link or type a video title. |

### 7.4 Narrow windows

~~Image 16. At 420 px wide, the columns stack and the navigation wraps.~~ Superseded by SG-2 (2026-12-23).

![Settings in a narrow window](design/screens/19-settings-narrow.png)

- **SG-2** Added 2026-12-23. At 400 px wide the header wraps (the language control goes to a second row), the controls stack, and nothing scrolls sideways (image 19).

### 7.5 Language

Added 2026-12-23 (brief v2 §8).

![Settings in Portuguese](design/screens/18-settings-in-portuguese.png)

*Image 18. The same page in Portuguese.*

- **LG-1** Two languages: Português (`pt-BR`) and English (`en-US`). The control is at the top right of the settings, on every tab. Each option is always written in its own language.
- **LG-2** On first use, follow Chrome's language: any `pt` variant opens in Portuguese, and everything else in English. **[Proposed]** (D-31 applies it on install and on the update from 0.1.0.)
- **LG-3** A change applies at once to the settings, the popup, and the button labels and toasts on YouTube, without a reload. It is kept across sessions.
- **LG-4** `chrome.i18n.getMessage()` follows the browser language and cannot be switched by the user. Load the interface text from the extension's own dictionaries. Use `_locales` (`en`, `pt_BR`) only for the extension's name and description in the manifest.
- **LG-5** Take the text from `strings.json`, with `{name}` placeholders. Keys are typed, so a missing translation fails `npm run build` (D-32), never shows an empty label. Text the screens do not show is translated by the controller and is [Proposed] (D-36).
- **LG-6** The badge text follows the language until the user types a custom one. After that, keep the custom text in both languages. **[Proposed]**
- **LG-7** Format numbers, dates and relative times with `Intl` in the chosen language. Handle singular and plural (D-30).
- **LG-8** Set `lang` on the popup and settings pages, and on the UI added to YouTube.
- **LG-9** Never translate file content, video titles or section names. A new file starts as `seen-videos.md` with "# Seen videos", or `videos-vistos.md` with "# Vídeos vistos". Changing the language later does not rename or edit it.

## 8. Visual design

§8.1 to §8.3 describe the dark design of 0.1.0. They are superseded by §8.4 to §8.6 (brief v2, 2026-12-23) for the popup and the settings. The YouTube page keeps its colors (repeated in §8.4) and the badge sizes (repeated in §8.5).

### ~~8.1 Colors ("Night lime")~~ Superseded by §8.4 (2026-12-23)

| Token | Value | Use |
|---|---|---|
| `lime` | `#C8F04A` | Headers, primary buttons, selected items, badge |
| `lime-soft` | `#DDF58F` | Highlighted code, active mark button |
| `ink` | `#15180E` | Page and popup background, text on lime |
| `surface` | `#2A2F1E` | Inputs, cards, segmented controls |
| `line` | `#3A4029` | Dividers |
| `border` | `#6E7657` | Input and secondary button borders |
| `text` | `#F4F7EA` | Main text on dark |
| `text-muted` | `#B2B8A2` | Secondary text on dark |
| `switch-off` | `#5A6048` | Switch track when off |
| `header-off` | `#C9CDBD` | Popup header when turned off |

On the light YouTube page: dimmed title `#5C6150`, button border `#D8DACF`, inactive check `#85896F`.

### ~~8.2 Type and sizes~~ Superseded by §8.5 (2026-12-23)

- **Fonts:** Schibsted Grotesk (400 to 800) for the UI and JetBrains Mono (400, 500) for file names, IDs and file content. Bundle the font files with their licenses. Do not load them from the network.
- **Settings:** page title 40 px / 800, section title 20 px / 800, option label 16 px / 600, help text 14 px.
- **Popup:** count 76 px / 800, state title 34 px / 800, body 15 px.
- **Badge:** 16 px / 800, padding `7px 13px 7px 10px`, radius 9 px, 12 px from the corner. Scale it down on small thumbnails, such as the sidebar.
- **Radii:** popup buttons 14 px, inputs 12 px, cards 16 px, large panels 24 px.
- **Switch:** 52 × 30 px track, 22 px knob, 44 px touch area.
- **Icon:** a lime rounded rectangle with an ink check, at 16, 32, 48 and 128 px.

### ~~8.3 Accessibility~~ Superseded by §8.6 (2026-12-23)

- Everything works by keyboard, with a visible focus ring: 3 px, `#F4F7EA` on dark and `#15180E` on lime.
- Text contrast is at least 4.5:1. Never use color as the only signal.
- Use real buttons, inputs and labels. Switches use `role="switch"` and `aria-checked`.
- Respect `prefers-reduced-motion`.

### 8.4 Colors (version 2)

Added 2026-12-23. White, simple and quiet. Lime marks only what is selected, seen or the main action. No dark backgrounds, large colored headers or decorative panels.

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

Never use lime for text or thin icons on white: the contrast is too low. On the YouTube page: dimmed title `#5C6150`, mark button border `#D8DACF` (as in 0.1.0).

### 8.5 Type and sizes (version 2)

Added 2026-12-23.

- **Fonts:** as §8.2: Schibsted Grotesk (400 to 800) for the UI and JetBrains Mono (400, 500) for file names, IDs, addresses and file content, bundled with their licenses.
- **Settings:** page title 28 px / 700, section title 17 px / 700, option label 15 px / 600, help text 14 px, status label 13 px / 600.
- **Popup:** name 16 px / 700, main text 15 px, help text 14 px.
- **Badge on YouTube:** 16 px / 800, padding `7px 13px 7px 10px`, radius 9 px, 12 px from the corner. Scale it down on small thumbnails, such as the sidebar (as §8.2).
- **Radii:** buttons and fields 10 px, segmented controls 11 px, preview cards 14 px.
- **Switch:** 44 × 26 px track, 18 px knob, 44 px touch area.
- **Segmented controls:** the selected option is lime. The language control is the exception: the selected option is white with a light shadow (`0 1px 3px rgba(21,24,14,.18)`).
- **Icon:** a lime rounded rectangle with an ink check, at 16, 32, 48 and 128 px (unchanged).

### 8.6 Accessibility (version 2)

Added 2026-12-23.

- Everything works by keyboard, with a visible focus ring: 3 px, `#15180E`, 2 px away (on white everywhere, so D-28 no longer applies).
- Text contrast is at least 4.5:1. Never use color as the only signal.
- Use real buttons, inputs and labels. Switches use `role="switch"` and `aria-checked`.
- Respect `prefers-reduced-motion`.
- A short visible label needs its full name as accessible text, such as the Portuguese corners ("Alto esq." is "Alto à esquerda", §11).

## 9. Architecture

Manifest V3, TypeScript, no UI framework required. Minimum Chrome version: 122.

| Part | Responsibility |
|---|---|
| Content script | Finds cards, applies marks, shows buttons and toast |
| Service worker | Messages, alarms, write queue, toolbar badge, state in storage |
| Offscreen document | Reads and writes the local file |
| Popup | Section 6 |
| Options page | Section 7, file picker, permission requests |
| Shared core | Parser, matching, line editing, and (since 2026-12-23) the text dictionaries. Pure functions with no Chrome or DOM APIs |

### 9.1 Local file access

- **FA-1** Use the File System Access API. Pick with `showOpenFilePicker()` and create with `showSaveFilePicker()`, from the options page and after a click. A file picker opened from a popup can close the popup.
- **FA-2** Store the `FileSystemFileHandle` in IndexedDB. It cannot be stored in `chrome.storage`.
- **FA-3** The service worker cannot show pickers or permission prompts, and one published account also found the permission methods unusable there. Do file work in an offscreen document. Create it only once at a time, with a shared promise. No offscreen reason exists for file access, and `BLOBS` is the closest.
- **FA-4** Call `queryPermission()` before every read or write. If it is not `granted`, set the "access expired" state and keep the last parsed list. Never prompt in the background.
- **FA-5** Call `requestPermission({ mode })` only from a click. Use `readwrite` when writing is on and `read` when it is off. Try it in the popup. If the popup closes or the prompt does not appear, open the MD file tab with an "Allow access" button.
- **FA-6** ~~Since Chrome 122, the prompt can offer "Allow on every visit". Without that choice, access ends when the browser session does, or earlier.~~ Superseded by D-24 (2026-12-22): for an extension, Chrome's prompt offers only "Allow", and the grant ends as soon as no extension page is open. Treat expiry as normal, not as an error.
- **FA-7** Handle a moved or deleted file (`NotFoundError`), a cancelled picker (`AbortError`) and a file locked by another app, each with a clear message.
- **FA-8** If the API is missing, as in Brave by default, offer Paste text and On the web instead.
- **FA-9** A change of file or source starts a fresh list (added after the final review, 2026-12-22, D-29). The `reread` message has an optional flag, `fresh: true`.
  - The settings page sends it after **Change file** (once the new handle is stored), after **Create a new file**, ~~after **Use this address**~~ (superseded by SF-13, 2026-12-23: the control is gone) after a new web address confirmed by Enter or the read-again button (SF-13), and after every switch of the source radio. The switch now sends a reread at all. Allow access, the popup's reread, `hello` and the alarm are not fresh.
  - On a fresh reread a failed read does not keep the old list. `cache` becomes `{ text: '', name, readAt: 0, state }`: `name` is the handle's name (the offscreen `read` now returns `name` with every state; reading it needs no permission) or the address's name, and with no handle or no address the state is `none` and the name is `''`. A good read is the same as before.
  - FA-4 still holds without `fresh`: a reread of the same file that cannot read keeps the last list.
  - `readAt` 0 means nothing was read from this file. ~~The popup's access-expired sentence then reads "Until then, the page has no list from {file}." (`expiredBodyNoRead`) **[Proposed]**, never "from 1970-01-01".~~ Superseded by the Task 4 copy (2026-12-23): the popup's access-expired sentence then reads "For now, the page has no list from {file}." (`expiredBodyNoRead`) **[Proposed]**, never "from 1970-01-01".
  - With a file source and `cache.state` `none` there is no mark button (D-22), so a switch from the web source to a file with none chosen shows none.
  - Pending marks still go into the current file after Change file (Task 18, WR-10).
  - Acceptance: after Change file with the prompt refused, the page, the popup and the table name the new file and show no old list; after a switch of source, no more than one reread later the other source's list is gone.

**Test FA-1 to FA-6 in a small prototype before building the rest.** This is the riskiest part of the project, and Chrome's documentation does not cover extensions in detail. If file access does not work this way, stop and report it before choosing another approach.

### 9.2 Permissions

- `storage`, `alarms`, `offscreen`
- Host: `https://www.youtube.com/*`
- Optional host: `https://*/*`, requested for a single origin and only for a web source

Do not request `tabs`, `history`, `downloads`, `<all_urls>` or anything else without a stated reason.

### 9.3 Settings

Keep settings, the parsed list and local overrides in `chrome.storage.local`. Add a schema version for future migrations.

```ts
interface Settings {
  schemaVersion: 1;
  enabled: boolean;                               // true
  language: 'pt-BR' | 'en-US';                    // added 2026-12-23: from Chrome's language on install (LG-2, D-31)
  source: 'file' | 'url' | 'text';                // 'file'
  url: string;                                    // ''
  text: string;                                   // ''
  rule: 'checked' | 'any' | 'section';            // 'checked'
  section: string;                                // ''
  autoReload: boolean;                            // true
  writeOnMark: boolean;                           // true
  mode: 'dim' | 'badge' | 'hide';                 // 'dim'
  dimStrength: number;                            // 62
  // badgeText: string;                           // 'Seen'  (superseded 2026-12-23 by the line below, SA-8)
  badgeText: string | null;                       // null = the language's default text (SA-8, LG-6)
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

### 9.4 Safety and performance

- **SP-1** The list and the user's activity never leave the computer. The only network request the extension makes is the web source, when set.
- **SP-2** Treat file content and YouTube titles as untrusted text. Insert them with `textContent`, never as HTML. No remote code.
- **SP-3** Isolate injected UI from YouTube's styles, for example with Shadow DOM.
- **SP-4** With 5,000 lines in the file, evaluating 100 new cards should take under 16 ms on a typical laptop.
- **SP-5** When the extension is reloaded or updated, old content scripts must stop quietly, without console errors.
- **SP-6** ~~Put UI text in `_locales/en/messages.json`, so that Portuguese can be added later.~~ Superseded by LG-4 and LG-5 (2026-12-23): no interface text in the code; all of it comes from the dictionaries.

## 10. Acceptance checks

**Automated: core**

- **AC-1** Every link form in MD-4 gives the right ID. IDs with 10 or 12 characters are rejected.
- **AC-2** The file in images 9 and 10 (images 9 and 11 of the brief's version 2) gives 6 seen videos with `checked`, 7 with `any`, and 5 with `section` set to "Investing".
- **AC-3** "PARE de escolher errado!" matches "Pare de escolher errado". "Pare de escolher" does not.
- **AC-4** A card whose ID is in the file as `[ ]` is not marked, even if its title matches a seen video.
- **AC-5** Marking, unmarking and undoing keep every other byte, in LF and CRLF files, with and without a BOM or final newline.
- **AC-6** Titles with `[`, `]`, `\`, emoji and non-Latin letters survive being written and read again.
- **AC-7** Turning off the last active detection option turns the other on.
- **AC-17** Added 2026-12-23. Both dictionaries have the same keys and, for each key, the same placeholders, and no value is empty. Chrome set to `pt-BR` or `pt-PT` starts in Portuguese; `en-GB` or `es` starts in English.

**Automated: page, with saved HTML samples**

- **AC-8** Older and newer cards are found, and nested cards count once.
- **AC-9** When a card's `href` and title change to another video, the old mark disappears and the new video is evaluated.
- **AC-10** Turning marking off restores the page.

**Manual, in Chrome**

- **AC-11** Choose a file, restart Chrome, and check both permission choices. When access expires, marks remain and the popup shows image 8. *(Note, 2026-12-22: Chrome offers only "Allow" for an extension origin, so there is one permission choice to check, not two. Verified by the owner; see §16. Not run.)*
- **AC-12** Mark ten videos quickly in two tabs. All ten are in the file, once each.
- **AC-13** Edit the file in a text editor. The change appears after a reread, and later writes keep it.
- **AC-14** Move between Home, a channel, a video and Search without reloading. No stale marks.
- **AC-15** Check each place in section 3.2, including members-only cards.
- **AC-16** Compare the popup and settings with the images.
- **AC-18** Added 2026-12-23. Change the language with a YouTube tab and the settings open. Both update without a reload, a custom badge text stays, and nothing is cut off in either language.

## 11. Known differences from the images

- **All images** show the name "WatchMark". Use "Watchmark" (NM-1).
- ~~**Image 6** shows a large "0". Do not show a number when marking is off (PO-5).~~ Superseded 2026-12-23: the brief's version 2 replaced the image.
- ~~**Images 9 and 10** show the file content as editable in every source. It is editable only for pasted text (SF-8).~~ Superseded 2026-12-23: the images were replaced; see SF-11.
- ~~**Image 10** shows the write switch on for a web source. It must be disabled there (SF-6). It also shows an empty address with content, because it is a mockup.~~ Superseded 2026-12-23: the image was replaced; see SF-11.
- **Images 1 to 4** simplify the YouTube page. Match the marks, button, badge and toast, not YouTube's own layout. The real cards also have YouTube's three-dot menu, and the mark button sits below it (BT-5).
- **Image 1** shows the popup over the page without Chrome's own frame. Chrome draws the frame and shadow. (Added 2026-12-23.)
- **Image 11** shows a section name typed by the user. The field starts empty. (Added 2026-12-23.)
- **Short corner names** in the Portuguese interface ("Alto esq.") need the full name as accessible text ("Alto à esquerda"). (Added 2026-12-23.)
- **`strings.json`** writes the name "WatchMark" ("Marked in WatchMark only"). Use "Watchmark" (NM-1). (Added 2026-12-23.)
- **YouTube dark theme was not designed**, and the owner does not use it. **[Proposed]** Keep the marks readable there: same dimming, `#F4F7EA` for the inactive check, `#6E7657` for the button border and a transparent button background.

## 12. Suggested order

1. Prototype file access (section 9.1) and check the live YouTube selectors (section 3.1). Report the results.
2. Core with tests: parser, matching, line editing.
3. Content script with pasted text as the source: marks, modes, places.
4. Local file reading, permission states and automatic reread.
5. Mark button, writing, toast and undo.
6. Popup, then settings.
7. Web source, accessibility pass and all acceptance checks.

Deliver the source, a build that loads through "Load unpacked", tests, and a README with setup steps. In the final summary, list the **[Proposed]** items, anything that differs from this spec, and any check that was not run.

## 13. References

- [Persistent permissions for the File System Access API](https://developer.chrome.com/blog/persistent-permissions-for-the-file-system-access-api) (Chrome)
- [File System Access API](https://developer.chrome.com/docs/capabilities/web-apis/file-system-access) (Chrome)
- [File System Access API in a Chrome extension](https://dev.to/ashimanski/file-system-access-api-in-a-chrome-extension-8-things-that-broke-326m) (a developer's account; the source for the worker and offscreen notes in FA-3)
- [chrome.i18n](https://developer.chrome.com/docs/extensions/reference/api/i18n) (Chrome; why LG-4 uses the extension's own dictionaries)
- [Reused YouTube thumbnail elements](https://stackoverflow.com/questions/74302553) (Stack Overflow; background for YT-2 and YT-3)
- [YouTube's different video elements](https://www.notaspider.dev/blog/youtube-like-preview) (a developer's account; background for YT-4)

## 14. Decisions (and why)

Decisions made while planning (`docs/superpowers/plans/2026-12-22-watchmark-v1.md`, and from D-30 on `docs/superpowers/plans/2026-12-23-watchmark-v2.md`). Those marked *owner* change behavior the brief did not settle, and are listed in §16 until confirmed.

| ID | Decision | Why |
|----|----------|-----|
| D-01 | Stack: TypeScript, Vite and vitest. No UI framework and no runtime npm dependencies. | §9 asks for no framework. This is the same toolchain as the sibling project `marknow`, so the tooling, conventions and tests carry over. |
| D-02 | The content script is built as its own IIFE bundle (`vite build -c vite.content.config.ts` → `dist/content.js`). A test checks that it has no `import` or `export`. | Manifest content scripts cannot be ES modules. The core is shared with the options page, so one Rollup build would split it into a shared chunk and add an `import` to the content script. |
| D-03 | Keep the brief's IDs (`MD-`, `DET-`, `YT-`, …) instead of renumbering. Number the acceptance checks AC-1 to AC-16. New items get new prefixes, such as `NM-1`. | The brief, the screens' notes and the plan already cite these IDs. Renumbering would break that traceability. |
| D-04 | `settings`, `cache` (last read text, name, time and file state) and `overrides` live in `chrome.storage.local`. Every context (content scripts, popup, options) reacts to `chrome.storage.onChanged`. | This gives PG-5 (live updates in every tab) without messaging tabs, so the `tabs` permission is never needed (§9.2). The popup reads the active tab's `url` through the YouTube host permission, and `tabs.create` needs no permission. |
| D-05 | The cache keeps the raw text, not parsed lines. Each context runs the same pure `parseList` and `buildIndex`. With pasted text, the list is `settings.text` itself, not a copy. | There is one source of truth and no derived data to keep in sync. Parsing and indexing 5,000 lines takes a few milliseconds and runs only when the list or a setting changes. |
| D-06 | Counts per tab: each content script sends `count` to the service worker. The worker sets that tab's badge through `sender.tab.id` and stores `{ seen, total }` in `chrome.storage.session`. The popup reads that and listens to its changes. | PO-1 (live count) and PO-9 (badge per tab), without the `tabs` permission or a channel from the popup to the page. |
| D-07 | File edits are line patches (`replace`, `delete`, `insert`, each with an index and the exact line text). Undo applies the inverted patches to the current file. A target line is found by its exact text nearest to its index. If it is gone, undo stops with a message instead of guessing. | WR-5 and WR-7. The file is read again before every write and may have changed since, so line numbers alone are unsafe. Inverting a patch reverses only its own change and never restores an old copy of the file. |
| D-08 | Every mark and undo, from every tab, goes through one serial queue in the service worker. The offscreen document reads the file again right before each write. | WR-6: quick clicks and several tabs cannot overwrite each other. |
| D-09 | Marks are data attributes on YouTube's own elements (`data-wm`, `<html data-wm-mode>`, `--wm-dim`), styled by one injected stylesheet. Injected UI (badge, button, toast) lives in shadow roots of `watchmark-*` host elements. | The dim must change YouTube's own thumbnail image, which a shadow root cannot style. The attributes are outside the observer's `attributeFilter: ['href']`, so they cause no observer loop (YT-6). Shadow DOM isolates the injected UI (SP-3). |
| D-10 | Page tests run in `happy-dom`, a dev dependency only, against saved YouTube HTML samples in `fixtures/youtube/`. | AC-8 to AC-10 need a real DOM, `MutationObserver` and shadow roots. A hand-made fake DOM, as in marknow, would not exercise the observer. |
| D-11 | ~~All UI text is in `public/_locales/en/messages.json`. Pure functions return message keys, and tests check that each key exists with its exact English text.~~ Superseded by D-30 (2026-12-23). | SP-6 (Portuguese later). Copy is kept in one place and checked automatically. |
| D-12 | *owner*: pages that are not in the §3.2 table, such as `/feed/history` and `/feed/library`, are never marked. | §3.2 lists where to mark. Marking watch history as "seen" adds no information. |
| D-13 | *owner*: a card that is both members-only and a Short follows the "Members only" option. | WH-1 puts both before the page but does not order them. |
| D-14 | The YouTube page loads the bundled fonts too, through `web_accessible_resources` (fonts only, `use_dynamic_url: true`) and `@font-face` in the injected stylesheet. | Images 1 to 4 show the badge in Schibsted Grotesk. A shadow root cannot declare fonts, and nothing may load from the network (§8.2). |
| D-15 | ~~*owner*: when the source is a local file with writing on but access is not `ok` (expired, missing, locked), marking fails. The card is restored and the toast says why (TS-3). It does not fall back to local overrides.~~ Superseded by D-24 (2026-12-22). | This keeps the file the source of truth and makes the problem visible. Overrides are used only when the user chose not to write, or for a web source (WR-8). |
| D-16 | A throwaway prototype comes first (`spike/`, ignored by git). Its results go in `docs/spike-report.md` and the HTML samples in `fixtures/youtube/`. If file access does not work as §9.1 says, work stops and the owner decides. | Spec §9.1 and §12 step 1: file access in extensions is the riskiest part and is poorly documented, and YouTube's markup must be checked live (YT-7). |
| D-17 | A successful file or text write removes that video's local override (WR-8), and undo puts it back. The state D-15 checks is the live one, answered by the write itself, not the stored `cache.state`. | `decide` checks overrides first, so an override made with writing off or under a web source would keep hiding the file's state after the user switches back. Removing it on write keeps the file the source of truth (D-15) without silently dropping every override when the source changes. A stored `locked` state must not block later marks. |
| D-18 | **Change file** is one click: `showOpenFilePicker`, then `requestPermission` right after it resolves, before any other await (IndexedDB included), then `storeHandle`, `saveSettings({ source: 'file' })` and `reread`. The page keeps the handle for its lifetime. A refused prompt still keeps the file, and the reread then reports `expired`. **Allow access** loads the handle at open and calls `requestPermission` first in its click. | The spike (check 7) showed `requestPermission` works in the click right after the picker, so no second click is needed. User activation is short-lived, and an IndexedDB write would spend it. A live handle was seen to keep Chrome's grant alive (check 5). |
| D-19 | The section name is saved trimmed, and without a trailing closing sequence: a `#` run that follows whitespace (`cleanSection`: `Seen #` and `Seen ##  ` are `Seen`; `C#` stays `C#`). | CommonMark counts a closing `#` sequence only when a space comes before it, so `## Seen #` is the heading "Seen" and `## C#` is "C#". A name ending in `" #"` could never match its own heading. Found while reviewing Task 6; narrowed after the Task 13 review. |
| D-20 | DET-6: a card is a collection (mix, playlist, Liked, Watch later) when it contains `yt-collection-thumbnail-view-model`, and `readCard` returns `null` for it. A video whose link has `list=RD…&start_radio=1` is a video, read by `v`. Ads are a list of known ad tags (`AD`) and a rich item with no lockup is skipped. | In the captures the collection tag held for 80 of 80 collections and 0 of 1,213 videos. 14 of the 52 Home cards are music videos with a `list=RD…&start_radio=1` link, so `list=RD` would skip real videos. No ad was captured, so the ad tags are a guess. |
| D-21 | The content script keeps one cache key per card: `version \n place \n ID \n title`. A changed key clears the card's mark before its video is decided again. A change inside a card marks its OUTERMOST card dirty (`cardOf`), never the nearest inner lockup. The count (`count` message) is unique IDs, over evaluated cards that have no `[hidden]` ancestor, and is sent only when it changes. The dimmed title in YouTube's dark theme uses `#B2B8A2` under `html[dark]` ([Proposed]). | YT-2 makes a stale mark on a reused card a serious bug, and YouTube changes the ID, then the title, in separate steps. YouTube keeps earlier pages' cards in the DOM, so a card judged on a page where its place is off must be judged again when the page changes, and earlier pages' leftovers must not inflate the popup count. Hide mode still counts (PG-2). The dark colour keeps the title readable; the spec has none (§11). D-22 adds the pending mark to this key as a fifth part. |
| D-22 | The mark button never carries a video. Its click handler holds only the card, and at click time the script reads the card again (`readCard`) and decides the direction from what the card shows now. A mark flips the card at once through an in-memory pending map by video ID (applied in `evaluate`, part of the cache key), cleared when the worker answers; on `ok: false` or no answer the card goes back and the toast says why. A stored change arrives through `onState` and re-marks the card. The button is drawn only when a mark can be written: not for a file source with writing on and no file chosen. Teardown removes every button and the toast. | A card that YouTube reuses for another video (YT-2) must never mark the video it showed before: that is the worst bug here. The pending map keeps TS-3 ("update the card right away") without touching the stored state. With no file chosen every mark would fail with an empty file name (D-15), so the button is left out. |
| D-23 | The mark button stops `click`, `mousedown` and `pointerdown` with `preventDefault()` and `stopPropagation()`, but on `touchstart` it calls only `stopPropagation()`. | In Chromium a cancelled `touchstart` drops the tap, so `click` never fires and a touch screen could not mark. Stopping propagation still keeps the card's link from seeing the touch, and the `click` that follows is cancelled, so BT-3 holds. |
| D-24 | *owner* (supersedes D-15): with a file source and writing on, a mark the file cannot take now is kept as a pending mark (WR-10). It sets the override at once, waits in `chrome.storage.local` `pending`, and is written when a reread gives `ok`, in the same queue job, by calling the offscreen edit directly (never through the mark path). A failed entry keeps its place. Every mark that decides an ID (file, text or local) drops that ID's pending entry, and Undo puts it back. While writing is off the entries stay and are not flushed. The cache, overrides and pending are saved once at the end of a flush. The undo token of a pending mark is local (`where: 'pending'`): an Undo after the flush wrote the line restores only the local state. | The owner ran the extension in Chrome (2026-12-22): for an extension the permission prompt offers only "Allow", and the session grant is lost as soon as no extension page is open. So after **Allow access** in the popup and a reload of YouTube the state was `expired` again, and with D-15 almost every click would fail. The owner chose to keep the mark and write it when access returns. The flush uses the file that is current then, also after Change file. |
| D-25 | The lockup entry of `MENU` matches the menu container as `div:last-of-type`, not `div:last-child`. | BT-5 puts our `<watchmark-button>` after the menu container, so the container is no longer its parent's last child and `:last-child` would stop finding the menu (and the button would then be placed again after the title block). Our host is not a `div`, so `:last-of-type` keeps matching. |
| D-26 | The Appearance preview shares the page's `renderBadge` and one `dimOpacity` formula (`src/core/settings.ts`, also used for `--wm-dim`), and follows the controls, not the saved state. The range saves on `change` (when released) and the text 300 ms after the last keystroke, as SF-3; while dragging or typing the preview is already right and a storage update does not overwrite the control in use. | A second copy of the formula could drift from the page and the preview would lie; saving on every `input` of a drag would write storage dozens of times a second. |
| D-27 | *controller ruling*: Undo gets no keyboard shortcut and no focus move. The keyboard path to reverse a mark is the mark button itself: it keeps focus and a second Space or Enter toggles the mark back (YT-2 reads the card again, so it undoes the video the card shows). The toast's 6 s timer pauses while the pointer is over the toast and while focus is inside it, and runs again only when both have left (WCAG 2.2.1, TS-2). | A shortcut would need a `commands` entry and a key that never clashes with YouTube's own keys, and moving focus to the toast would take it away from the page. The button is already the control the user is on, so its toggle is the keyboard path. On YouTube the toast sits at the end of the page, so it is not practical to tab to it in time; the timer pause helps pointer users and anyone who does reach it (WCAG 2.2.1). Found in the Task 11 review (§16). |
| D-28 | ~~Superseded by §8.6 (2026-12-23): on the white design the ring is 3 px `#15180E`, 2 px away, everywhere.~~ The ink focus ring (`--ink`) is used only where the ring is drawn on lime: the options header and its links, the popup switch in the lime header, and a checked segmented option, where the ring is drawn inside the option (`outline-offset: -4px`). A lime button on the dark page (`.btn.primary`) uses the default `--text` ring. The `on-lime` class is gone from those buttons. | The ring is drawn outside the control (2 px offset), so it falls on whatever is outside. Around a lime button on the dark page an ink ring was ink on ink (1:1), invisible; outside a checked option it fell on `surface` (1.4:1). §8.3 says `#15180E` on lime, which these changes now do. Found in the Task 17 code audit, not seen in Chrome. |
| D-29 | The worker shares a `reread` request only with a job that is still **waiting** in the queue, never with one that is running. A fresh request that joins a waiting job makes that job fresh. `source.ts` no longer shares an in-flight read (the queue does it). | A running reread's answer is older than a request that arrives during it: an Allow access that landed in a `hello`'s reread got that run's `expired` result and no flush ran. While a job waits it has not read anything yet, so sharing loses nothing, and N tabs saying hello still make one read. |
| D-30 | The interface text lives in two typed dictionaries in the core: `src/core/strings/en.ts` (`en`, whose keys are the type `Key`) and `src/core/strings/pt.ts` (`pt: Record<Key, string>`). `t(lang, key, vars?)` in `src/core/i18n.ts` fills `{name}` placeholders. Keys keep their 0.1.0 `messages.json` names; the English text is the `strings.json` text where the screens give one, otherwise the 0.1.0 text. Plurals use a `…One` / `…Many` key pair, chosen by `n === 1` in both languages. Numbers go through `Intl.NumberFormat`, clock times and older dates through `Intl.DateTimeFormat`, in the chosen language. `_locales` keeps only `extName` and `extDescription`, in `en` and `pt_BR`. | LG-4: `chrome.i18n` cannot switch language. A `Record<Key, string>` makes a missing or extra Portuguese key a type error (LG-5). Keeping the key names keeps the port mechanical and the 0.1.0 tests meaningful. CLDR's Portuguese rule puts 0 in "one" ("0 vídeo visto"), which reads wrong in Brazilian Portuguese, and English never uses the singular for 0, so `n === 1` is right for both. |
| D-31 | On install, `language` is `defaultLanguage(chrome.i18n.getUILanguage())`: any `pt` tag gives `pt-BR`, everything else `en-US`. On the update from 0.1.0, a stored settings object without `language` gets it the same way, and a stored `badgeText` of exactly `"Seen"` becomes `null`. `schemaVersion` stays 1; `withDefaults` fills a missing `language` with `en-US` and a missing `badgeText` with `null`. | LG-2. 0.1.0 wrote all of `DEFAULTS` into storage, so its default `"Seen"` cannot be told from a typed "Seen"; reading it as the default lets the owner's badge follow Portuguese (LG-6). Two added fields with defaults need no schema bump. |
| D-32 | `npm run build` runs `tsc --noEmit` before the two Vite builds. | Vite strips types without checking them, so a missing translation would build. LG-5 asks for it to fail the build. |
| D-33 | **[Proposed]**: the web address is confirmed by Enter in the field or by the read-again button beside it (SF-13). `permissions.request` stays the first await in that handler (as Use this address did, Task 16). With the field equal to the saved address, the button sends a plain `reread`. | Image 10 has no "Use this address" button, and the permission prompt needs a user gesture. The read-again button is already beside the field, so one control does both. |
| D-34 | **[Proposed]**: while `badgeText` is `null` the badge text field shows the language's default as its value. Any edit saves the typed text; an empty field saves `''` (check icon only, SA-8). | SA-8 keeps the 0.1.0 meaning of an empty text (icon only), so "use the default" cannot be an empty field with a placeholder. Showing the default as the value also matches images 12 and 18. |
| D-35 | *owner*: with the popup's file row gone, PO-10's pending line shows in the Access expired view and on the MD file tab under the file's status line (PO-15). | Chosen by the owner on 2026-12-23. The brief asks for no more popup controls, and pending marks wait mostly while access has expired, which is when that view shows. |
| D-36 | The Portuguese text of every string the screens do not show (errors, toasts, pending marks, statuses and labels written for 0.1.0) is translated by the controller and is **[Proposed]**. `strings.json`'s "WatchMark" is written "Watchmark" (NM-1). | `strings.json` covers only what the screens show, and LG-5 forbids an empty label. The owner confirms the translations in §16. |
| D-37 | A language change reaches the YouTube page through the stored settings, like every other setting (D-04): the buttons' labels, the badge's default text and the `lang` of each `watchmark-*` host update at once; a toast already on screen keeps its text and the next one uses the new language. | LG-3 and LG-8 with no new message. A toast closes within 6 seconds (TS-2), so keeping the text it was opened with costs little and keeps its Undo stable. |
| D-38 | The pages' header shows the name through `data-i18n="extName"`, so `extName` ("Watchmark" in both) is also a dictionary key; `_locales` keeps its own `extName` for the manifest. | Task 1: `localize` no longer reads `_locales`, and the name must not be text in the HTML (LG-4). Keeping the 0.1.0 key name leaves both pages' HTML unchanged. |

## 15. Test coverage and status

Automated tests run with `npm test`, without a browser. Manual checks run in real Chrome. Keep this table current (see `CLAUDE.md`). Never mark a group `Implemented` while its manual column has not been run.

| Requirements | Status | Automated (planned file) | Manual only |
|---|---|---|---|
| NM-1 name | Implemented – unverified | `manifest.test.ts`: `extName` is "Watchmark" | the name in Chrome's toolbar and in `chrome://extensions` |
| MD-1 to MD-8, §2.2, §2.3 | Implemented | `ids.test.ts` (MD-4, AC-1), `parse.test.ts` (MD-1 to MD-3, MD-5 to MD-8, §2.2, §2.3, with `fixtures/seen-videos.md` for images 9 and 10) | — (pure logic, nothing Chrome-only) |
| DET-1 to DET-5, settings §9.3 | Implemented | `match.test.ts` (AC-2, AC-3, AC-4, WR-8 override, SP-4 core timing: 100 decisions on 5,000 lines under 16 ms), `settings.test.ts` (§9.3 defaults, AC-7) | — (pure logic; SP-4 in the page is measured with the content script) |
| DET-6, YT-4, YT-5, §3.2, WH-1, WH-2, AC-8, D-12, D-13, D-20 | Implemented – unverified | `place.test.ts` (the §3.2 table, members before Shorts before the page, `/feed/history` is null); `cards.test.ts` on the nine `fixtures/youtube/` captures: the top-level card count of each file, an 11-character id and a non-empty title for every card that reads, a nested newer card counts once, older and newer cards found together (Search, Watch), collections read as null (80 of 80 in the captures), a `start_radio=1` music video reads as a video, members-only found by structure (4 of 4 in `members`, 1 in `channel`, 2 in `watch`), Shorts take the id from `/shorts/`, panel rows, `compact`, synthetic ad markup (marked as made up) reads as null, an empty `title=""` falls back to the text, and `cardOf` finds the outermost card (Task 8) | the selectors on the live site in English and dark theme (YT-7), ads |
| §4.1 modes, PG-1 to PG-6, §8.2 badge, D-09, D-14 | Implemented – unverified | `marks.test.ts`: dim (`data-wm=seen`, one badge, `data-wm-mode=dim`, `--wm-dim` 0.38), Badge only, Hide (the card stays in the DOM, no badge, still counted, PG-2); the badge host has `pointer-events: none` and its content is in a shadow root (PG-3, SP-3); the badge text is text, never markup (SP-2); the small badge on compact cards; `renderBadge` (colour, corner, icon only with the accessible name "Seen" for SA-3, called twice); `pageCss` (dim on the image only, so the progress bar is untouched for PG-1 and PG-4; hide is `display: none !important`; a light and a dark title colour; every rule gated by `data-wm-mode`; three `@font-face` rules from the extension, nothing remote); PG-5 (a settings or override change in storage re-marks; Hide and `--wm-dim` follow); PG-6 (off restores the page; on again brings the marks back) | the look on real YouTube against images 1 to 4, light and dark theme; that the thumbnail box is positioned |
| YT-1 to YT-3, YT-6, AC-9, AC-10, SP-3, SP-5 | Implemented – unverified | `marks.test.ts`: AC-9 (the `href` moves: old mark gone; the new video is evaluated; `href` then title in a later frame, ending seen, seen again and not seen, with the badge removed); YT-2 (the title alone, as text and as the `title` attribute; the marker's cache key has the version, place, ID and title; a badge that YouTube wiped is put back; a card that stops reading is cleared; an error leaves no mark); a change deep in an inner lockup marks the outermost card only (YT-5); a card added later is evaluated (YT-1); `yt-navigate-finish` runs a full pass, and the same card goes from a disabled place to an enabled one when only the path changes (YT-3); our own badge schedules no pass (YT-6, with a control that a foreign change does); AC-10 (off leaves no `data-wm`, no `watchmark-*` node, no style and no `<html>` attribute, and later mutations do nothing); SP-5 (with `runtime.id` gone, a mutation or a navigation tears down, sends nothing, makes no more chrome calls and leaves `storage.onChanged`); leftovers of an older script are cleared at start; counts (unique IDs, only on a change, a card in `[hidden]` is left out and still marked); `hello` once. `build.test.ts`: `dist/content.js` is a classic script (D-02) | real YouTube: a card that YouTube reuses for another video while scrolling and navigating (the manual check of Task 8), SP-5 after reloading the extension, SP-4 on a real page |
| BT-1 to BT-5, TS-1 to TS-3, D-22, D-25 | Implemented – unverified | `button.test.ts`: BT-2 (a real `<button type=button>` with `aria-pressed` and the two labels), BT-1 (44 px and 32 px in the shadow CSS), BT-3 (a click, `mousedown`, `pointerdown` and `touchstart` never reach the card or the link, and `click`, `mousedown` and `pointerdown` are default-prevented; only a click toggles), BT-4 (just before the menu's container and never inside it; after the title block with no menu; over the thumbnail on a compact card, shown on `:hover` and `:focus-within`), the dark-theme variables ([Proposed] §11), a cloned host is replaced, BT-5 (`belowMenu`: absolute and fixed give a result, static, relative and a width of 0 give null, top is the menu bottom minus the row top plus 4, end centers the host under the menu and is never below 0, and mirrored for a right-to-left row; on the page, with stubbed `getComputedStyle` and `getBoundingClientRect`: after an absolute container with `margin-top` and `margin-inline-end`, a right-to-left row (stubbed `direction`) gives the same margin, before an in-flow one with no margins, a second pass neither moves the host nor measures again, a width of 0 asks again; D-25: the menu is still found once the host is after its container), `touchstart` is not default-prevented (D-23); on the page: one button per card with the right state, no button for a file source with writing on and no file (D-15) and one for every other state, YT-2 (a reused card, then clicked, marks the new video; a card that no longer reads does nothing; the direction follows the card; the card is found from the clicked button with `cardOf`), the pending mark (two quick clicks; a card reused before the answer; `ok:false` for an older click; `ok:true` re-reads the stored state, also when storage did not change), TS-3 (the card flips before the answer; `ok:true` shows "Added to {file}" with Undo; `ok:false` reverts and shows the error; no answer reverts and says `errUnreachable` for every source), Undo (sends the token, a successful undo hides the toast with no text, a failed one shows `errUndo`, no answer shows `errUnreachable`, a late answer does not close a newer toast), the button goes when its place is turned off, AC-10 and PG-6 (no `watchmark-*` node after `teardown` or disabling, toast included), YT-6 (our own button and toast schedule no pass, and a real change does: positive control). `toast.test.ts`: TS-1 (`role=status`, text, Undo; the box is there empty before the text and is reused by the next toast; teardown removes the host), SP-2, TS-2 (6000 ms, hover and focus pause and resume with the time left, a new toast replaces the old one and has its own 6 s); Space and Enter `keydown` and `keyup` stop at the host and are never default-prevented, Tab passes (final review M5) | clicks on real cards on Home, in the sidebar and in search, YouTube's hover preview, the three-dot menu, Space and Enter on the focused button on /watch (the video must not pause), the place below it, the look against images 1 to 4 |
| WR-1 to WR-9, TS-3 (worker side), AC-12 (the D-15 error rows are superseded by WR-10) | Implemented – unverified (the page's immediate card update and toast, TS-1 to TS-3, come with the content script) | `edit.test.ts` (AC-5 and AC-6 covered), `queue.test.ts` (WR-6 `serial`: order, one at a time, a failure does not block), `mark.test.ts` (D-17 override removed on write and restored by undo; the cache follows every successful file edit; a stored `locked` state does not block a mark; AC-12 in memory: 10 marks at once give 10 lines, each ID once, and the same video twice gives one; WR-8/WR-9 routing for every source, writing on or off and every file state, marks and unmarks; TS-3 and D-24: an expired, missing, locked or failed file keeps the file and the old text, stores the state and gives a pending mark (see the WR-10 row); `toastOtherText`; WR-7 undo of a file, text and local mark, only its own lines, `errUndo` on conflict), `worker.test.ts` (the `mark` and `undo` messages, WR-6 a mark queued behind a pending reread is not lost, the alarm reread waits in the queue, tabs share one reread) | AC-12 in two real tabs, AC-13, the write through the offscreen document in Chrome |
| WR-10, D-24, PO-10, AC-12 with pending marks | Implemented – unverified | `mark.test.ts`: a mark with an expired, missing, locked or failing file (or a throwing edit) gives `ok` with `toastPending` (`toastPendingNoName` with no file name), sets the override and the pending entry, leaves the file untouched and stores the state; an unmark is kept the same way; two clicks on one ID leave one entry, last, with the last value; undo restores the override and the entry (or removes both) and the redo token puts the mark back; every mark that decides an ID (file, text or local) drops that ID's pending entry, and Undo puts it back (the token carries it; the redo drops it again); writing off, a web source and pasted text never make one. `pending.test.ts`: `withEntry`; the flush writes in order, removes the entries and their overrides, writes the cache, overrides and pending once each; `other-text` leaves pending and keeps the override; a file state, a `conflict` or a throw stops it and keeps the failed entry and the rest in place, with the state and the latest text in the cache; no flush for another source, an empty list, or while writing is off (the entries and the cache stay, and the first flush after it is on writes them); AC-12 (ten marks while expired, one flush: ten lines, each ID once); a mark queued behind a flush is not lost. `worker.test.ts`: the same through the messages (a reread with access flushes and replies with the final cache; a reread that is not `ok` writes nothing; `hello` and `reread` at once share one read and one flush; a mark queued while the flush waits lands after it; a failing flush keeps the entries and the reread still answers). `storage.test.ts`: `pending` defaults to `[]` and `onState` follows it. `popup.test.ts` and `popup-page.test.ts`: `pendingNote` singular, plural, none, `your list` with no name, only for a file, hidden while writing is off; the line in the file row and in the Access expired view | Chrome: mark with no access, see the toast and the popup count, click **Allow access**, see the lines in the file (§16) |
| WR-11 (a file that is not UTF-8) | Implemented – unverified | `file.test.ts`: a Windows-1252 file and a UTF-16 LE file with a BOM give `{ error: 'encoding' }`, `createWritable` is never called and the bytes are as they were; `readFile` still returns text from the Windows-1252 file; a UTF-8 file with a BOM still edits and keeps its BOM. `mark.test.ts`: a mark gives `errEncoding` with no override, no pending entry and the cache untouched; Undo gives `errEncoding`. `pending.test.ts`: the flush stops on `encoding` and keeps that entry and the rest | a mark on a real Windows-1252 file and a real UTF-16 file in Chrome: the toast shows, the file is not touched |
| FA-9, D-29 (fresh reread), PO-7 with `readAt` 0 | Implemented – unverified | `source.test.ts`: a fresh reread of an expired file gives `{ text: '', name, readAt: 0, state }`, with no handle `none` and no name, with a throwing message an empty list with state `error`, a good read is as before; the URL source, a failed fresh read keeps the address's name, and no address yet gives the empty cache (not without `fresh`); a plain reread still keeps the old list (FA-4). `file.test.ts` and `offscreen.test.ts`: `readFile` returns `name` with `expired`, `missing` and `locked`. `worker.test.ts`: tabs that say hello while a job waits share one read; a request while a reread runs gets its own run and its flush (D-29); a fresh request that joins a waiting job makes it fresh; a fresh reread with no file chosen gives state `none`. `options.test.ts`: Change file, a source switch, and Enter or the read-again button with a changed address send `{ type: 'reread', fresh: true }` (the read-again button with the saved address, or with a file, sends a plain `reread`). `popup.test.ts`, `popup-page.test.ts`: `expiredBody`, and the page with `readAt` 0 | Change file with the prompt refused, then the popup (no "1970-01-01"); a switch from the web source to a file, and back, in Chrome |
| FA-1 to FA-8 | Implemented – unverified; FA-1 (pick) and the offscreen read (FA-2, FA-3) verified in Chrome 2026-12-22 (FA-2 to FA-4, FA-6, FA-7 and SF-5 reading, FA-5 in the popup, and FA-1, FA-5, FA-7 and FA-8 on the settings page, see the SF row) | `file.test.ts` (`fileState`, `readFile`, `editFile`: a failed `write` or `close` aborts the stream and keeps the file (final review M3), FA-4 never prompts, FA-7 states, WR-5 fresh read before the write, BOM kept), `offscreen.test.ts` (FA-3 one shared offscreen document, the message listener), `source.test.ts` (FA-4 `reread` keeps the old text, SF-5 alarm clears itself, `hello`, `onInstalled`), `storage.test.ts` (`loadState` defaults, `listText`, two saves started together both land and a failed save does not block the next) | the file access spike passed in Chrome on 2026-12-22 (`docs/spike-report.md`); reading through the offscreen document with a stored handle, AC-11; the pickers and prompts on the settings page |
| PO-2, PO-7 to PO-9, FA-5 (popup side) | Implemented – unverified; the PO-8 not-on-YouTube view verified in Chrome 2026-12-22 (0.1.0 popup) | `popup.test.ts` (`popupView` order and every state, `readAgo`, `readWhen`, the badge text and colors PO-9, per-tab counts and `onRemoved`, `refreshBadges`, `popup.html` role=switch and every `data-i18n` key), `popup-page.test.ts` (the switch saves `enabled`, PO-8 rendered, the MD file tab URLs, **Allow access**: `requestPermission` runs synchronously in the click, `readwrite` or `read`, granted sends `reread`, prompt, denied or a throw opens `?allow=1#file`), `worker.test.ts` (`count` through `sender.tab.id`, no tab ignored, badge off and on) | AC-16 against images 5 to 8, the badge colors, **Allow access** in the real popup, how long the grant lasts |
| §7 shell, §7.1 SF-1 to SF-10, §7.4, FA-1, FA-5 (settings side), FA-7, FA-8, PO-6 | Implemented – unverified (the web address is in the SF-2 row) | `options.test.ts`: `tabFromHash` (§7), `fileTabView` (SF-11, SF-4, FA-8, `showAllow`), `statusLine` (SF-11, FA-7), `cleanSection` (SF-4, D-19: `Seen #` and `Seen ##  ` give `Seen`, `C#` stays), the page draws and follows storage before the handle loads and Allow access waits for it, picker errors name no file, `fileStatusKey` (FA-7); the page in happy-dom: three tabs with working hashes and `aria-current`, `role="switch"` and `aria-checked`, every field labelled, no Save button, the file card, the list title with its count (D-30, SF-12) and the rows follow the rule (SF-9), a title is text and never HTML (SP-2), no file yet, FA-8 without the picker API, SF-10 (switching the source changes only `source`), the source table of SF-11 (each source shows only its own panels, and the web source has no write switch, SF-6 and SF-8 being superseded), SF-3 (text saved 300 ms after the last keystroke, and the box keeps unsaved text), SF-4 (rule radio, section field and clean name), the Sync switches, **Change file** (D-18: `requestPermission` before `storeHandle`, then the save and `reread`; `readwrite` or `read`; a refusal keeps the file; `AbortError` silent; other errors shown through `fileState`; the types are `.md`, `.markdown` and `.txt`), **Create a new file** (`?create=1` writes `# Seen videos\n`; `AbortError` silent), **Allow access** (in the left column of the file card, after the status line and the pending line; `requestPermission` runs synchronously in the click, `readwrite` or `read`, granted sends `reread`, a refusal or a throw shows a message and does not loop, `?allow=1` needs a handle); `rows.test.ts`: `visibleRange` (SF-9), and the page test that 5,000 lines draw at most 30 rows | AC-16 against images 9 to 11 and 19, the pickers and the permission prompt (including a refused one), Create, pasted text, switching rules, the 400 px layout |
| SD-1 to SD-4, DET-3 (settings side) | Implemented – unverified | `testvideo.test.ts`: `testVideo` one test per row of the §7.3 table (seen by link, seen by title, valid ID not seen, title not seen, link without an ID or other URL, empty, option turned off for a link and for a title), a link tests only the link and a title only the title (SD-3), an override wins (WR-8); `testDetails`; `TEST_TEXT` gives the exact English text (the `strings.json` copy since 2026-12-23) and its keys are typed `Key`, so a missing one fails `tsc` (D-30); `samples` (SD-4: the user's first two seen lines, rule applied, the screens' samples for an empty list, and they give the three results of images 15 to 17). `options.test.ts`, the page in happy-dom: the switches are `role=switch` and labelled and save through `setDetection` (the last one on stays on), eight checkboxes in the §3.2 order with Shorts off and each saving `places` with the other seven kept, the result updates on `input`, with the option switches and with the list and the rule, a pasted list is named "your pasted list", a title is text and never HTML (SP-2), the three sample buttons, no `runtime.onMessage` | AC-16 against images 15 to 17 (layout, colors, the checkbox look), typing in the real field |
| SF-2 (web source), SP-1 (the one request) | Implemented – unverified (the button **Use this address** was replaced by Enter and the read-again button in Task 6, SF-13) | `url.test.ts`: `toRawUrl` (https only; `github.com/…/blob/…` becomes `raw.githubusercontent.com`; http, other schemes, invalid text and empty give null). `source.test.ts`: `reread` for `url` fetches with `{ cache: 'no-store', credentials: 'omit' }` and never uses the offscreen document; saves text, the name (last path segment, decoded; the host for `/`; a malformed escape does not throw) and state `ok`; a 404 gives state `error` with `error` `404`, a network error gives the message, both keep the old text and name; a good read clears the error; a GitHub page address is read from the raw host; an address that is not https is never fetched. `options.test.ts`, the page in happy-dom: the field is enabled with the read-again button beside it and the help text under it (there is no **Use this address**, SF-13); Enter, or the button with a changed address, calls `permissions.request` for that one origin synchronously, granted saves `source` and the converted address then sends `reread`, denied or a throw shows a message and changes nothing, an invalid address requests nothing; a failed read is said under the field; the address is text, never HTML (SP-2) | AC-16 against images 9 to 11; the real permission prompt; a real read from GitHub raw and from another site; the write switch is hidden for the web source (SF-11) |
| SA-2, SA-4, SA-5, D-26 | Implemented – unverified | `appearance.test.ts`: `dimOpacity` (62 gives 0.38, the 20 to 90 ends, 0 and 33); the range runs 20 to 90 in steps of 1 with a label, a visible value and an `aria-valuetext` in step, saves on release and not before; its fill and thumb are ink, never lime (`accent-color: var(--ink)`, §8.6 3:1); each swatch is a radio named in the language (Lime to White, Limão to Branco) inside a labelled radio group and saves `badgeColor`; the corner is a `.seg` that saves `badgeCorner` | AC-16 against images 12 and 18 |
| §8 visual (0.1.0, §8.1 to §8.3), D-27, D-28 | Superseded by §8.4 to §8.6 (2026-12-23) except D-27. Was: Implemented – unverified (a code audit, no keyboard or screen-reader run) | `manifest.test.ts` (icons, bundled fonts, nothing remote). `contrast.test.ts`: every text pair of §8.1 at least 4.5:1, read from `theme.css` (text and text-muted on ink and surface, ink on lime, lime-soft and header-off, lime on ink and surface), ink on the four badge colors, `#5C6150` on white, `#B2B8A2` on YouTube dark `#0F0F0F`, and 3:1 for the inactive check and the input border; one **known failure** is pinned (the field placeholder, 4.1:1, §16). `a11y.test.ts`: no positive `tabindex`, the one focusable `div` is the row list with a role and a name, only `<button>` carries `role=switch` and every switch has `aria-checked` and a name, no outline removed and every outline 3 px, the ring tokens `#F4F7EA` and `#15180E`, the ink ring only on lime (D-28), the ring inside the toast and the button shadow roots, the result is a polite live region, one reduced-motion rule on the extension pages, and no animation or transition in any content-script CSS. `appearance.test.ts`: the range has an `aria-valuetext` in step with its value; a storage echo does not overwrite the badge text field while it has focus. `toast.test.ts` (D-27, fake timers): hover and focus pause the 6 s timer and resume it with the time left | the real keyboard walk and screen-reader run (§16), the focus ring seen on every control, `prefers-reduced-motion` in Chrome |
| PO-1, PO-3 to PO-6, SF-6 to SF-9, SA-1, SA-3, SA-6, WR-9, SP-6, D-11, D-28, §8.1 to §8.3 | Superseded (2026-12-23) | their tests change with the items that replace them, in the rows below | — |
| LG-2, LG-4, LG-5, LG-7, AC-17, D-30 to D-32, D-36, D-38 | Implemented – unverified (Task 1) | `i18n.test.ts` (AC-17: the same keys and the same placeholders in both dictionaries, no empty value, never "WatchMark"; `defaultLanguage` for `pt-BR`, `pt-PT`, `pt`, `PT-br`, `en-GB`, `es`, `fr-CA` and empty; `t` fills placeholders with the `strings.json` copy; D-30 plurals, singular only for 1; LG-7 `formatNumber`, `readAgo` and `readWhen` (today, yesterday and an older date) in both languages; `badgeLabel`; `newFile`; `parts`), `settings.test.ts` (D-31: `language` `en-US` and `badgeText` null by default, a bad stored value falls back, a stored one is kept), `source.test.ts` (D-31 `onInstalled`: install in Chrome's language; the update from 0.1.0 takes the language and turns a stored "Seen" into null, keeps a typed text and every other field; an update with a language leaves the settings alone), `build.test.ts` (D-32: `build` starts with `tsc --noEmit && `), `manifest.test.ts` (LG-4: `_locales/en` and `pt_BR` hold only `extName` "Watchmark" and `extDescription`), `storage.test.ts` (`localize` in both languages), `popup.test.ts` (every `data-i18n` key of `popup.html` is in the dictionary; the popup's computed text in Portuguese), and the pages in Portuguese: `popup-page.test.ts`, `options.test.ts` (the MD file tab, and Create a new file makes `videos-vistos.md` with `# Vídeos vistos`), `appearance.test.ts` (the badge text field and preview show "Já vi" while `badgeText` is null), `button.test.ts` (the button label and the toast). The missing-key check of LG-5 was run by hand: with a key removed from `pt.ts`, `npm run build` fails in `tsc` | Chrome set to `pt-BR`, `pt-PT`, `en-GB` and `es` on a fresh install, and the update from 0.1.0 (AC-17's second half); the pages in Portuguese with nothing cut off (AC-18) |
| LG-3, LG-6, LG-8, LG-9, D-37 | Implemented – unverified (Task 2) | `popup-page.test.ts` and `options.test.ts` (a storage change to `pt-BR` sets `<html lang>` and re-translates the shell, the computed text and the open tab without a reload), `marks.test.ts` (every badge is rebuilt in the new language with `lang`; a typed badge text stays, LG-6), `button.test.ts` (every button's label and `lang` follow the change; a toast after it is Portuguese), `toast.test.ts` (D-37: the open toast keeps its text, the next one and its host use the new language), `options.test.ts` (LG-9: Create a new file in both languages) | AC-18 |
| LG-1 | Implemented – unverified (Task 5) | `options.test.ts`: the header has a radio group named "Language" ("Idioma" in Portuguese) with the shared `.seg.lang` classes, last in the header; its two options read "Português" and "English" in both languages, in that order, each with its own `lang` (`pt-BR`, `en-US`; both words are dictionary keys with the same value in both dictionaries); the checked option follows the stored language, also after a change made elsewhere; choosing English saves `language` `en-US` and the page re-translates through storage | AC-18; nothing cut off in Portuguese; the look against images 9 and 18 |
| PO-11 to PO-15, D-35 | Implemented – unverified (Task 4) | `popup.test.ts`: `expiredBody` in both languages and with `readAt` 0, `pendingNote` unchanged (singular, plural, none, "your list", file source only, writing on), `readWhen` with `timeStyle: 'short'` ("07:30" in Portuguese); `popup-page.test.ts`: On "4 of 9 seen here" with two `<strong>` and "4 de 9 já vistos aqui", the count follows the session, a language change re-translates the count, Off "Marking is off" with no digit, PO-8 in place of the count, first use with no switch and the two URLs, Access expired (title, body with the formatted date, buttons, switch, Portuguese, FA-9 body), the pending line only there and only for a file source with writing on, never in the On view, file names only through `textContent` (SP-2), no mode radios, file row or reread button in any view, the "Open settings" button name and click, `width: 280px` in `popup.css` | AC-16 against images 5 to 8: the 24 px icon, the sizes, the settings icon, the underlined links, nothing cut off in Portuguese |
| SG-1, SG-2 | Implemented – unverified (Task 5) | `options.test.ts`: the header has the icon, the name, the three tab links (hashes, one `aria-current="page"`) and the language control; every tab panel starts with an `h1`; `options.css` has `max-width: 760px` on `main` and `flex-wrap: wrap` on the header, and no `@media (min-width: 860px)` two-column rule. The three tab bodies are unchanged and now stack in the one column until Tasks 6 to 8 rebuild them | AC-16 against images 9 and 19: the 760 px column, the header wrapping at 400 px with the language control on the second row, nothing scrolling sideways, in both languages |
| SG (the MD file tab), SF-11 to SF-13, PO-15 (tab), WR-12, D-33 | Implemented – unverified (Task 6) | `options.test.ts`: `fileTabView` for the three sources (every SF-11 boolean), `statusLine` ("Connected, read 2 min ago", "Conectado, lido há 2 min", just now, h, d, and the 0.1.0 messages for `expired`, `missing`, `locked`, `error` and `none`); the page for each source (the panels, the one textarea only for pasted text, the read-again button for file and web only, Change file only for a file, the two switches by source, "Video list" label, no "Use this address"); the list title in both languages with 6, 1 and 0 seen (D-30); the pending line under the status line, in the left column before Allow access, hidden for the web, with writing off or with no entries, and as text; the read-again button with a file sends `{ type: 'reread' }`; the address: Enter and the button with a changed address call `permissions.request` before any await, granted saves and sends `{ type: 'reread', fresh: true }`, denied or a throw changes nothing, the button and Enter with the saved address send a plain `reread` and request nothing (an unchanged address never sends `fresh`, FA-4), an empty field with no saved address gives the invalid-address message for both, `http://` and other bad text request nothing. `rows.test.ts`: the pill texts (Seen, Not counted, No link, and Visto, Não conta, Sem link) and "No title" / "Sem título" as a muted title that is not a status. `mark.test.ts` (WR-12): pasted text with writing off edits the text, sets no override, answers the text toast and Undo removes the line; a file source with writing off still takes the override path (WR-8) | AC-16 against images 9 to 11: the card, the icon buttons, the pills, the nothing-cut-off check in Portuguese; the permission prompt from Enter and from the read-again button |
| SA-7 to SA-9, D-34, LG-6 (field) | Implemented – unverified | `appearance.test.ts`: `appearanceView` (Dim: strength and badge rows; Badge only: badge rows; Hide: no rows and the note); the page in happy-dom: one `fieldset` radio group with a visually hidden legend and three clipped (not `display: none`) radios named Dim, Badge only and Hide (Esmaecer, Só selo, Ocultar), choosing a card saves `mode` and the checked card has `selected`, the Dim card's art takes `dimOpacity` (0.38) and follows the range on `input` before the save while Badge only is not dimmed, the badge in both cards follows the text, color and corner as text and never markup (SP-2) and the Hide card has none, the strength row shows only with Dim, the badge rows with Dim and Badge only, the Hide note only with Hide; the field shows "Seen" or "Já vi" while `badgeText` is `null` and switches with the language, a typed "Assistido" saves 300 ms after the last key and survives a language change in the field and the badge, an empty field saves `''` and the badge is the icon with the default text as its name, a storage echo never overwrites the focused field (D-34); the Portuguese corner shows "Alto esq." and is named "Alto à esquerda" (and the other three); no `<img>`, no `[src]`, no remote URL in the tab or its CSS (SA-9); no `segmented` class left | AC-16 against images 12 to 14 and 18 |
| SD-5 | Implemented – unverified | `options.test.ts`: the examples group reads "Examples", then Link, Title and Not on the list as `.btn.secondary` (Exemplos, Link, Título, Fora da lista); the field has the placeholder "Paste a link or a title" and an accessible name; the result panel has `seen` for seen by link and by title and `neutral` for every other row (not on the list, no ID, option off, empty); one live region; the ID follows the title; the result text follows a language switch. `testvideo.test.ts`: the §7.3 texts in Portuguese | AC-16 against images 15 to 17 (see the Task 8 checks in §16) |
| §8.4 to §8.6 | Implemented – unverified (Task 3) | `contrast.test.ts`: the ten tokens read from `theme.css` with their exact values; text at 4.5:1 for ink on white 18.0, surface 16.4, language-track 15.0, lime 13.7 and lime-soft 15.0, and muted on white 6.4 and on surface 5.8; field-border on white 3.6 (3:1, non-text); the four badge colors and the two YouTube dimmed titles as in 0.1.0; placeholders are `muted` at full opacity; no `color: var(--lime)` in `theme.css`, `popup.css` or `options.css`; none of the 0.1.0 dark tokens left. `a11y.test.ts`: every outline in the three stylesheets is `3px solid var(--ink)` with `outline-offset: 2px`, no `on-lime` class; the 0.1.0 checks stay (no positive `tabindex`, switch roles, one reduced-motion rule, no animation in the content script). The shared components (`.switch`, `.seg`, `.seg.lang`, `.btn`, `.btn.icon`, `.field`, `.mono`, `.pill`) are in `theme.css`; both pages render dark text on white with their 0.1.0 layout until Tasks 4 to 8 | the keyboard walk and the focus ring on white; the look of the components in Chrome |
| AC-1 to AC-7 | Implemented | the automated core checks, in the files of their rows above (`ids`, `parse`, `match`, `settings`, `edit`) | — |
| AC-8 to AC-10 | Implemented – unverified | the automated page checks on saved HTML, in the `cards.test.ts` and `marks.test.ts` rows above | the same behavior on real YouTube (AC-14, AC-15) |
| AC-11 to AC-16 | **Not run – needs Chrome (owner).** None is marked PASS | — | AC-11 to AC-16 as listed in §16 |
| SP-1 to SP-6 | Implemented – unverified (SP-4 is measured for the core only) | `manifest.test.ts` (SP-1: the §9.2 permissions, no remote URL in `src/**/*.html` and `*.css`, the fonts bundled with their licenses; ~~SP-6: every message in `_locales/en` is non-empty~~, now LG-4: `_locales/en` and `pt_BR` hold only the name and description). `source.test.ts` (SP-1: the one network request is the web source's `fetch` with `cache: 'no-store'` and `credentials: 'omit'`, never for a file or pasted text, and never for an address that is not https). `marks.test.ts`, `toast.test.ts`, `options.test.ts`, `appearance.test.ts` (SP-2: a title or a name with markup in it, from the file, YouTube or the address field, ends up as text in the badge, the toast, the file rows, the Detection result, the address and the preview; `src` has no `innerHTML`, found by search and not by a test), `marks.test.ts`, `button.test.ts`, `toast.test.ts` (SP-3: badge, button and toast content in shadow roots, and `pointer-events: none` on the badge host), `match.test.ts` (SP-4 core: 100 decisions on 5,000 lines under 16 ms), `marks.test.ts` (SP-5: with `chrome.runtime.id` gone the script disconnects and makes no chrome call), ~~`testvideo.test.ts` (the Detection texts) and `popup.test.ts` (every `data-i18n` key of `popup.html`): each key exists in `messages.json` (SP-6)~~, now LG-5: the keys are typed and `popup.test.ts` checks every `data-i18n` key of `popup.html` against the dictionary | SP-4 on a real page, SP-5 after reloading the extension in Chrome, the real fonts and no remote requests in the Network panel |

## 16. Open and unverified items

- ~~**Not yet checked in Chrome:** `dist/` loads in Chrome without errors (Task 2 scaffold; no browser was available).~~ **Verified 2026-12-22 by the user:** the Task 2 build of `dist/` loads unpacked with no errors. The popup is still an empty stub until Task 12.
- **[Proposed] items waiting for the owner:** MD-2, DET-4, WH-1, BT-4, TS-2, WR-3, WR-4, WR-8, PO-8, SF-2, SF-8, SA-3, SD-4, PO-10 and the pending-mark toast (WR-10), and the YouTube dark theme in §11.
- **Plan decisions waiting for the owner:** D-12, D-13 and D-17 (a file or text write removes that video's local override; undo restores it). D-15 is superseded by D-24, which the owner chose.
- **Brief version 2 (2026-12-23), waiting for the owner:**
  - Task 5 (SG-1, SG-2, LG-1): check the settings page at 400 px in Chrome in both languages: the header wraps with the language control on the second row, nothing scrolls sideways, "Arquivo MD" and the Portuguese labels are not cut off. No new [Proposed] text: "Language" and "Idioma" are `strings.json` text (`languageLabel`), and "Português" and "English" are the same in both dictionaries (`langPortuguese`, `langEnglish`; LG-1);
  - [Proposed] LG-2 (Chrome's language on first use), LG-6 and SA-8 (the badge text follows the language until one is typed), SF-13 and D-33 (Enter or the read-again button confirms the address), D-34 (the field shows the default text);
  - Task 6 checks in Chrome (not run, AC-16 against images 9 to 11):
    - the three sources show only what the table of SF-11 lists, in both languages and at 400 px: the file card with the name in mono, the status line, the pending line and **Allow access** at the left, the read-again icon button and **Change file** at the right; the address field with its icon button; the pasted-text box; the pills (Seen in lime, the other two on surface) and the muted "No title";
    - on the web source, type a new address and press Enter, then another and click the read-again button: Chrome shows its permission prompt for that one site both times (the prompt needs the key press or the click, FA-5), and after you allow it the list follows; with the address unchanged the button reads again and shows no prompt;
    - with pasted text and **Save when I mark a video** gone, a mark button on YouTube adds the line to the pasted text and the toast says "Added to your pasted list" (WR-12);
    - [Proposed] text from Task 6: `connectedHoursAgo` "Connected, read {n} h ago" / "Conectado, lido há {n} h" and `connectedDaysAgo` "Connected, read {n} d ago" / "Conectado, lido há {n} d" (`strings.json` has only the "just now" and "min ago" forms). `readAgain`, `pasteLabel`, `noTitle` and the new `urlHelp` are `strings.json` text in both languages ("Read the file again" / "Ler o arquivo de novo", "Video list" / "Lista de vídeos", "No title" / "Sem título"); `urlLabel` "Address of the .md file" / "Endereço do arquivo .md" is still the 0.1.0 text, [Proposed];
  - the Portuguese text of every string the screens do not show (D-36), written in Task 1 in `src/core/strings/pt.ts`, all **[Proposed]** (every other key's Portuguese is the `strings.json` text; Task 6 removed `readJustNow`, `readMinAgo`, `readHoursAgo`, `readDaysAgo`, `fileConnected`, `useUrl`, `urlHelp`, `listCountOne`, `listCountMany`, `contentLabel` and `rowsTitle` from this list and added `connectedHoursAgo` and `connectedDaysAgo`):
    - toasts and errors: `toastPending` "Salvo no Watchmark. Vai para {file} quando você liberar o acesso.", `toastPendingNoName` "Salvo no Watchmark. Vai para a sua lista quando você liberar o acesso.", `pastedTextName` "sua lista colada", `errExpired` "O Chrome não permite mais o acesso a {file}. Abra o Watchmark para liberar.", `errMissing` "{file} foi movido ou apagado.", `errLocked` "{file} está em uso por outro app. Tente de novo.", `errGeneric` "Não foi possível gravar em {file}.", `errEncoding` "Não foi possível gravar em {file}: ele não está salvo em UTF-8. Salve em UTF-8 para marcar pelo YouTube.", `errUndo` "Não foi possível desfazer: essa linha mudou no arquivo.", `errUnreachable` "Não foi possível salvar essa mudança. Tente de novo.";
    - popup: `connectedHoursAgo` "Conectado, lido há {n} h", `connectedDaysAgo` "Conectado, lido há {n} d", `popupPendingOne` "1 marcação esperando para ser gravada em {file}", `popupPendingMany` "{n} marcações esperando para serem gravadas em {file}", `popupPendingOneNoName` "1 marcação esperando para ser gravada na sua lista", `popupPendingManyNoName` "{n} marcações esperando para serem gravadas na sua lista", `expiredBodyNoRead` "Por enquanto a página não tem lista de {file}.", `whenToday` "hoje às {time}", `whenYesterday` "ontem às {time}", `whenDate` "{date} às {time}", `switchLabel` "Marcação ligada ou desligada" (Task 4 took `popupCount` and `expiredBody` from `strings.json`, so they are no longer [Proposed], and removed `popupShowLabel`, `videoCountOne`, `videoCountMany` and `popupFileMeta` with the controls they named);
    - MD file tab: `fileTitle` "De onde vem a lista" (since the final review only the accessible name of the source radio group; the tab heading is `navFile`), `urlLabel` "Endereço do arquivo .md", `urlPlaceholder` "https://example.com/videos-vistos.md", `errUrlInvalid` "Digite um endereço https, como https://example.com/videos-vistos.md.", `errUrlDenied` "O Chrome não permitiu que o Watchmark lesse {site}.", ~~`ruleCheckedHelp` "Itens com [ ] ficam pendentes", `ruleAnyHelp` "Para listas simples, sem caixas de seleção", `ruleSectionHelp` "Útil quando o arquivo tem outras anotações", `syncTitle` "Sincronização"~~ (removed in the final review: images 9 to 11 show no rule help lines and no Sync heading), `fileNone` "Nenhum arquivo escolhido ainda", `errRead` "Não foi possível ler {file}.", `errPicker` "Não foi possível abrir esse arquivo.";
    - Detection tab: `placePlaylists` "Playlists", `placeShorts` "Shorts", `testLabel` "Link ou título do vídeo" (since Task 8 the accessible name of the test field, which shows the `strings.json` placeholder); Task 8 removed `detTitle`, `detLineLabel` and `detNote` (image 15 has a "Detection" heading, no example line and no note) and added `testPlaceholder` and `samplesLabel`, both `strings.json` text;
    - Appearance tab (Task 7): `cornerTlName` "Alto à esquerda", `cornerTrName` "Alto à direita", `cornerBlName` "Baixo à esquerda" and `cornerBrName` "Baixo à direita" (the accessible names of the short corners, §11); the old `appTitle`, `appCornerHelp`, `appOnList` and `appNotOnList` are removed (image 12 has an "Appearance" heading and no help or sample titles);
  - LG-7 changed the [Proposed] time forms of Task 12: the clock time and an older date now come from `Intl` in the chosen language, so the expired sentence reads `today at 8:05 AM`, `yesterday at 9:14 PM` and `Dec 19, 2026 at 7:30 AM` in English, and `hoje às 08:05`, `ontem às 21:14` and `19 de dez. de 2026 às 07:30` in Portuguese (the time uses `timeStyle: 'short'`, so the hour has two digits in Portuguese, as in image 8's `9:14 PM` in English; Task 4) (it was `today at 08:05` and `2026-12-19 at 07:30`);
  - where a `strings.json` entry has the same meaning and placeholders as a 0.1.0 key, the English text is now that entry (D-30), for example `popupOff` "Marking is off", `firstUseTitle` "Choose your MD file", `expiredTitle` "Allow the file again", `ruleTitle` "Counts as seen", `writeLabel` "Save when I mark a video", and the Detection help texts. The keys whose shape changes: `popupCount` and `expiredBody` took the `strings.json` text in Task 4; `listTitleOne` and `listTitleMany` replaced `listCountOne` and `listCountMany` in Task 6, and `readAgo` now gives the "Connected, …" forms;
  - plan decisions D-30 (singular only for 1, in both languages), D-31 (a stored "Seen" from 0.1.0 is read as the default) and D-37 (a toast already open keeps its language).
- **Chrome check AC-18** (LG-3, LG-6, LG-8, LG-9, D-37): change the language with a YouTube tab and the settings open; both update without a reload, a custom badge text stays, a toast on screen keeps its text, and nothing is cut off.
- ~~**Brief version 2, not built yet:** the groups marked `Planned` in §15.~~ Built by 2026-12-23 (release 0.2.0): every group is `Implemented – unverified` in §15. Nothing of brief version 2 was checked in a real browser: AC-18, AC-11 to AC-16 and the comparison with images 5 to 19 are still to run (lists above).
- **MD file tab status line (known limit):** the status line ("Connected, read 2 min ago") is computed when the tab renders and is not refreshed by a timer, so it can show an old "just now" while the tab stays open. It refreshes on any state change, such as the 5-minute reread. Check in Chrome that this is acceptable; a timer is not built.
- **New UI copy waiting for the owner.** It is not in the brief and was written in the plan:
  - `your pasted list` ({file} when the source is pasted text; `pastedTextName` in `messages.json`, as are the strings below, all [Proposed], in the file since Task 10; since brief v2 Task 1 these keys live in `src/core/strings/en.ts`);
  - the write errors `Chrome no longer allows access to {file}. Open Watchmark to allow it.`, `{file} was moved or deleted.`, `{file} is in use by another app. Try again.` and `Couldn't write to {file}.`;
  - `Couldn't undo: that line changed in the file.`;
  - ~~the time forms `read just now`, `read N min ago`, `read N h ago` and `read N d ago`;~~ replaced in Task 6 by the "Connected, …" forms (see the Task 6 checks);
  - the popup copy taken from images 5 to 8 (`popupOff`, `popupNotYouTube` from PO-8, `modeDim`, `modeBadge`, `modeHide`, `openSettings`, `firstUseTitle`, `firstUseBody`, `chooseFile`, `createFile`, `expiredTitle`, `allowAccess`, `useAnotherFile`);
  - the popup copy written in Task 12, all [Proposed]: `switchLabel` "Marking on or off" (the accessible name of the switch). Task 4 removed `popupShowLabel`, `rereadLabel`, `videoCountOne`, `videoCountMany` and `popupFileMeta` with the controls they named, and replaced the old expired sentence with `strings.json`'s `For now, the last read is used, from {date}.`;
  - the pending marks copy (WR-10, PO-10, all [Proposed], in `messages.json`): `Saved in Watchmark. It goes into {file} when you allow access.` (`toastPending`), `Saved in Watchmark. It goes into your list when you allow access.` (`toastPendingNoName`), `1 mark waiting to be written to {file}` and `{N} marks waiting to be written to {file}` (`popupPendingOne`, `popupPendingMany`), and with no file name `1 mark waiting to be written to your list` and `{N} marks waiting to be written to your list` (`popupPendingOneNoName`, `popupPendingManyNoName`);
  - the toast `…when you allow access.` is also shown for `locked`, `missing` and `error`, where allowing access does not help (M4, owner to decide a wording for those states);
  - ~~the file row shows `{file} was moved or deleted.` and `{file} is in use by another app. Try again.` (the existing `errMissing` and `errLocked`) in place of the read time when the file is missing or locked.~~ Superseded by PO-14 (2026-12-23): the popup has no file row and `fileNote` is gone. The two texts remain for the toasts and the settings status line.
- **Verified in the Task 1 spike (Chrome, 2026-12-22, `docs/spike-report.md`):**
  - the handle survives in IndexedDB across a browser restart (FA-2);
  - `queryPermission` works in the offscreen document and in the service worker, and an offscreen append with `createWritable` works (FA-3);
  - after a restart without a persistent grant, `queryPermission` returns `prompt` and nothing prompts (FA-4);
  - **Allow access** in the popup makes `requestPermission` return `granted`, and the popup stays open (FA-5). The grant also lasts after the popup closes, shown in the follow-up run (check 5, see below);
  - `requestPermission` works in the same click right after `showOpenFilePicker`, so one click suffices (Task 13);
  - `chrome.tabs.query({ url })` returns YouTube tabs with their `url` without the `tabs` permission (SF-5).
- **Still open from the spike:**
  - Create (`showSaveFilePicker`) was not run in the spike. Task 13 builds it, and it is still unverified in Chrome (see the Task 13 checks);
  - the service-worker-stop variant of FA-2 was not run;
  - the live selectors for each card kind, the members-only signal (WH-2), how ads, mixes and playlists differ (DET-6), and the room beside the three-dot menu (BT-4).
- ~~**Does a grant from the popup survive for the offscreen document after the popup closes?**~~ **Verified 2026-12-22 by the user (spike follow-up, `docs/spike-report.md` check 5):** with the offscreen document holding its handle, an append gave `prompt`, **Allow access** in the popup followed, then 6 reads and 9 appends all gave `granted` with the popup closed. This was shown while an extension page was open. The prompt's option texts were not recorded.
- **Verified 2026-12-22 by the user in Chrome, on the build after Task 13:** the user picked a file through the settings page (FA-1), and the popup then showed the not-YouTube view (PO-8) with `seen-videos.md`, "16 videos, read just now", the switch and the mode control. This also shows the offscreen read with the stored handle (FA-2, FA-3). **Still unverified:** the permission prompt's options, the other popup states, and how long the grant lasts.
- ~~**Does the prompt offer "Allow on every visit", and how long does the grant last with no extension page open?**~~ **Verified 2026-12-22 by the owner in Chrome:** for the extension's origin the prompt offers only "Allow", and the grant is lost as soon as no extension page is open (the popup's **Allow access**, then a reload of YouTube, gives `expired` again). This is why D-24 keeps marks as pending (WR-10).
- **FA-9 checks in Chrome (not run):** on first use, choose a file and refuse the prompt: the popup says "For now, the page has no list from {file}." and the page marks nothing. Switch from file A to file B with the prompt refused: nothing from A stays. Switch the source from the web address to the file with no file chosen: the page and the popup show the other source's list for no more than the time of one reread, and no mark button.
- **FA-9 copy waiting for the owner ([Proposed]):** `For now, the page has no list from {file}.` (`expiredBodyNoRead`; Task 4 changed "Until then" to "For now" to match the new expired sentence). Portuguese: `Por enquanto a página não tem lista de {file}.`
- **Final review checks in Chrome (not run):**
  - M5: on /watch, focus the mark button with Tab and press Space and Enter: the mark toggles and the video does not pause or start;
  - M6: the three woff2 fonts load on YouTube (Network panel) with `use_dynamic_url: true`; if they do not, drop `use_dynamic_url` from `web_accessible_resources` (D-14);
  - M4, SP-4: the layout cost on Home with the buttons on (each new card reads its menu's position once, BT-5): scroll Home in the Performance panel and look for long layout tasks.
- **WR-11 check in Chrome (not run):** save a list as Windows-1252 and as UTF-16 (Notepad's "Unicode"), choose it, click a mark button: the toast says the file is not saved as UTF-8, the file is not touched (compare its bytes), and the marks it already holds still show.
- **WR-11 copy waiting for the owner ([Proposed]):** `Couldn't write to {file}: it isn't saved as UTF-8. Save it as UTF-8 to mark from YouTube.` (`errEncoding`).
- **WR-10 and PO-10 checks in Chrome (not run):**
  - with access expired, click the mark button on a video: the card marks at once and the toast says "Saved in Watchmark. It goes into {file} when you allow access.";
  - the popup shows "1 mark waiting to be written to {file}" in the Access expired view only (PO-15; the file row is gone), and the line follows each new mark;
  - click **Allow access**: the lines appear in the file, in click order, and the popup line goes;
  - **Change file** to another file while marks are pending: the pending marks go into the new file;
  - an Undo while the mark is pending removes it from the page and from the popup count.
- **Task 4 popup checks in Chrome (not run, AC-16 against images 5 to 8):**
  - On: the 24 px lime check icon, "Watchmark" 16/700, the switch, "4 of 9 seen here" with both numbers bold, the settings icon button opens the options page; Off: "Marking is off" in the muted color and no number; first use: no switch, "Choose file" and the underlined "Create a new file" open `options.html#file` and `?create=1#file`; Access expired: the title, the body with the date, "Allow access" and the underlined "Use another file", and the pending line under the body when marks wait;
  - the popup is 280 px wide with no scrollbar and nothing cut off in Portuguese (the longest line is "Abra o YouTube para ver suas marcas");
  - **Allow access** still shows the prompt from the click (the 0.1.0 behavior, FA-5, D-18).
- **Task 12 checks in Chrome (not run, no browser was available):**
  - compare the four popup states and PO-8 with images 5 to 8 (AC-16): sizes, colors, the switch ~~, the segmented control, the file row~~ (both gone from the popup, PO-14; see the Task 4 checks above);
  - the toolbar badge is lime with ink text, shows the seen count per tab, disappears at 0 and when marking is off (PO-9);
  - **Allow access** in the real popup: the prompt appears, the popup stays open, `reread` runs, the view turns to connected; when no prompt shows, the options tab opens with `?allow=1#file` (this tab is built in Task 13);
  - the count and the badge need the content script: built in Task 8, which sends `count` (see the Task 8 checks).
- **Task 13 checks in Chrome (not run, no browser was available):**
  - **Change file:** one click opens the picker, then Chrome's permission prompt appears right after it, and after you allow it the file name and count appear (D-18, FA-1, FA-5). With the prompt dismissed, the file is kept, the tab says Chrome needs you to allow it, and **Allow access** shows;
  - **Create a new file:** the popup's **Create a new file** opens `?create=1#file`, the save picker suggests `seen-videos.md`, and the new file holds `# Seen videos` (PO-6). A cancelled picker shows nothing;
  - **Allow access** on this page (`?allow=1#file`, or an expired file): the prompt appears from the click, a refusal shows a message and does not loop;
  - **Paste text:** typing saves after a short pause, the count and the table follow, and the box is not rewritten under the cursor (SF-3);
  - **Rules:** the three rules change the count and the pills, and the section name field shows only with the section rule (SF-4). A name typed as `Investing #` is saved as `Investing`;
  - **Web source:** the option is selectable, the write switch is disabled and the content is read-only (SF-6, SF-8); the address field is built in Task 16, see below;
  - **Layout:** compare with images 9 and 10 at full width and with image 16 at 420 px (columns stack, navigation wraps, table title with an ellipsis), and with 5,000 lines the table scrolls smoothly (SF-9);
  - the keyboard walk: tab order, the focus ring on the segmented control, the radios and the switches.
- **Task 13 copy waiting for the owner.** Screens 9, 10 and 16 give the labels (all in `messages.json`, transcribed from the screens). These are not in any screen, all [Proposed]:
  - `seen video in the list` (the count when it is 1; `seen videos in the list` is the screens' form);
  - `No file chosen yet` (`fileNone`, the file name slot before any file);
  - `Couldn't read {file}.` (`errRead`, the file card when the last read failed) and `Couldn't open that file.` (`errPicker`, any picker failure other than a cancel, and a failed Allow access of an unknown kind; it names no file);
  - the status line `Chrome needs you to allow the file again` reuses the popup's `expiredTitle`, and `{file} was moved or deleted.` and `{file} is in use by another app. Try again.` reuse `errMissing` and `errLocked`;
  - the pill `No link` follows MD-6, and the dash in the ID column of a line without a link is not copy.
- ~~**Task 15 checks in Chrome**~~ Superseded by the Task 8 checks below (2026-12-23); the Detection tab was rebuilt. The unchanged checks (the sample buttons, the switches, the checkbox saving, the keyboard walk) are repeated there.
- **Task 15 checks in Chrome, superseded (not run, no browser was available):**
  - compare the Detection tab with images 13, 14 and 15 (AC-16): the example line with its two highlights, the two switches, the note, the two-column checkboxes, the Test a video panel, the white field, the three chips, and the lime result card (Already seen) against the light card (Not on the list);
  - the three sample buttons give the three results of the images with the user's own list, and the screens' samples with an empty one;
  - turning a switch off changes the result for the same text; turning off the last one on turns the other on (DET-3);
  - a checkbox ticked here changes what the YouTube page marks, in every open tab (PG-5; needs the content script, Task 8);
  - the keyboard walk: the focus ring on the checkboxes, the switches and the chips.
- **Task 8 checks in Chrome (not run, no browser was available; AC-16 against images 15 to 17):**
  - the "Detection" heading, then the two switch rows with a line under each, no example line and no note;
  - "Where to mark": the eight checkboxes in four columns in the §3.2 order (Shorts unticked), wrapping to fewer columns at 400 px with nothing scrolling sideways;
  - "Test a video": the mono field with the placeholder, "Examples" in the muted color and the three white buttons; the panel is lime for "Already seen" and light gray for every other row, with the title in bold, the ID in mono beside it, the file's title and the message under it;
  - the buttons give the three results of the images with your own list, and the screens' samples with an empty one; turning a switch off changes the result for the same text, and turning off the last one on turns the other on (DET-3);
  - a checkbox ticked here changes what YouTube marks, in every open tab (PG-5); the keyboard walk shows the focus ring on the switches, the checkboxes and the buttons; a screen reader announces the result once when it changes;
  - the same in Portuguese: "Exemplos", "Link", "Título", "Fora da lista", "Já visto".
- **Task 15 copy waiting for the owner.** The labels are transcribed from screens 13 to 15 and §7.3 (all in `messages.json`). These are not in the brief, all [Proposed]:
  - **SD-4 samples when the list is empty:** the screens' `https://www.youtube.com/watch?v=sample_0006&t=90s`, `pare de escolher errado` and `https://youtu.be/sample_0001` (`samples` in `src/core/testvideo.ts`). With a list, the first two come from its first and second seen lines; the third is always `https://youtu.be/sample_0001`, which would give "Already seen" if the list holds that ID;
  - the file name in "This ID is not marked as seen in {file}." and "No seen video has this title in {file}.": the file's name, `your pasted list` for pasted text, and `No file chosen yet` when there is no file (`fileNone`);
  - the result card also shows the ID and the title the file has for it, as images 13 and 14 do; the screens do not show the cards for "Link without an ID", "Option turned off" and "Nothing to test", so those use a plain outlined card;
  - when a link is typed while Link ID is off, "Option turned off" is shown before "Link without an ID", so turning the option on is the first thing the user is told;
  - a link is an input that starts with `http://` or `https://` or contains `youtube.com/` or `youtu.be/`; anything else is a title.
- **Task 16 checks in Chrome (not run, no browser was available).** Task 6 replaced **Use this address** with Enter and the read-again button (SF-13) and removed the write switch from the web panel; the checks below read that way:
  - compare the web source panel with image 10 (AC-16): the address field with its placeholder and the line `Read only. Marked videos are kept in the extension.`;
  - type a `github.com/…/blob/…` link and press Enter or click the read-again button: Chrome asks to read `raw.githubusercontent.com` only, and after you allow it the file name, the count and the table follow. Denying shows a message and keeps the old source;
  - an address with a bad scheme (`http://`) shows a message and Chrome does not ask;
  - a 404 address shows `Couldn't read {address}.` under the field, and the old list keeps marking;
  - no cookies are sent to the address (`credentials: 'omit'`), and no other request leaves the extension (SP-1).
- **Task 16 copy waiting for the owner (all [Proposed], not in the brief or the screens):** ~~the button `Use this address` (`useUrl`)~~ (removed in Task 6), `Enter an https address, like https://example.com/seen-videos.md.` (`errUrlInvalid`) and `Chrome didn't allow Watchmark to read {site}.` (`errUrlDenied`, also shown when the request throws). A failed read reuses `errRead` with the address in place of a file name.
- **Web source permission is never removed:** the optional host permission stays granted when the source changes away from the web or the address changes. Out of scope for v1 (the user can remove it on the extension's page in `chrome://extensions`).
- **Decision waiting for the owner:** D-19 (the section name is saved without a closing `#` sequence after a space; `C#` is kept).
- **Name in the screens:** every image says "WatchMark". The name is "Watchmark" (NM-1).
- **Task 7 (cards), open:**
  - **Owner question, DET-6 (D-20):** a music video whose link has `list=RD…&start_radio=1` (14 of the 52 Home cards in the capture) is marked as a video. Only a card with `yt-collection-thumbnail-view-model` is a mix. Confirm that you want these marked.
  - **Ad tags are unverified.** No ad was captured. `AD` in `selectors.ts` lists `ytd-ad-slot-renderer`, `ytd-in-feed-ad-layout-renderer`, `ytd-display-ad-renderer` and `ytd-promoted-video-renderer`, and the test uses made-up markup. Capture an ad and check them.
  - **Members-only (WH-2) depends on two YouTube class names:** `ytBadgeShapeCommerce` (lockups) and `ytBadgeShapeMembership` (the playlist row). There is no signal for Shorts, `ytd-video-renderer`, `ytd-grid-video-renderer` or the panel row: those read as regular cards. If the classes change, members-only cards are treated as regular ones.
  - **Selectors are checked on the Portuguese UI and the light theme only** (YT-7). Check the English UI and the dark theme in Chrome.
  - **Earlier pages' cards stay in the DOM** (spike report §3.2), so `findCards` returns them too. Open. Done in Task 8: the count leaves out cards inside `[hidden]` (`INACTIVE_PAGE`), and the cache key has the place, so a card is decided again when its place changes. Not done: the place comes from `location.pathname` for every card, leftovers of other pages included, and marking does not skip hidden cards (it is harmless: they are not visible). Check in Chrome, with Home and Recommended set differently: go from Watch back to Home and confirm that no card keeps a mark decided for the other place after `yt-navigate-finish`.
- **Task 8 checks in Chrome (not run, no browser was available):**
  - the brief's manual check: in the service worker console run `chrome.storage.local.set({ settings: { ...defaults, source: 'text', text: '- [x] [T](https://www.youtube.com/watch?v=<a real ID on your Home>)' } })`. That card is dimmed with "Seen", and Hide and Badge only switch live;
  - the badge against images 1 to 4 (AC-16): lime, 16 px / 800 Schibsted Grotesk, 12 px from the corner, the check icon, 75% on the Watch sidebar and on Shorts, and all four corners (SA-5);
  - **the thumbnail box must be positioned.** The badge is `position: absolute` inside `yt-thumbnail-view-model` or `a#thumbnail`. The stylesheet only adds `position: relative` with zero specificity when YouTube leaves the box static. Check the badge sits on the thumbnail on every card kind;
  - **`[hidden]` for leftovers is unverified.** The count leaves out cards inside a `[hidden]` ancestor (earlier pages' cards, spike report §3.2). It is not known that YouTube uses `hidden` for inactive pages. If it does not, the popup count may include cards of an earlier page; marking is not affected. Check the popup after going from Home to Search and back;
  - **`html[dark]` is unverified** (the captures are light only; the spike report says the attribute is `dark`). The dimmed title uses `#5C6150` in light and `#B2B8A2` in dark. The dark colour is [Proposed] and not in the spec. Check both, and whether the title colour wins over YouTube's own text colour on the inner link;
  - scroll Home, open a video and come back, switch Home to Subscriptions and Search: no card ever keeps a mark that belongs to the video it showed before (YT-2, AC-9). Hover previews and the three-dot menu keep working through the badge (PG-3);
  - reload the extension on `chrome://extensions` with a YouTube tab open: the old script stops with no console error (SP-5) and the new one marks again after a page reload;
  - the title observer also watches the `title` attribute, which is not in YT-2's wording ("characterData limited to card titles"). It was added because the lockup titles carry the text in that attribute.
- **Task 11 checks in Chrome (not run, no browser was available):**
  - mark and unmark a card on Home and in the Watch sidebar, then click **Undo**: the file and the card stay in sync (the file shows the line added, checked, unchecked or removed, and the card follows);
  - the 44 px button below the three-dot menu (BT-5) and its fallbacks: there may be no room in some layouts (search results, the channel grid, a narrow window). The menu must stay clickable and the title must not wrap badly (BT-4). The fallback with no menu (after the title block) is unverified: no capture lacks the menu;
  - clicking the button never opens the video or starts YouTube's hover preview (BT-3), also on a Shorts shelf and with the keyboard (Tab, Space, Enter);
  - the compact 32 px button appears on hover and on keyboard focus only, and does not cover the duration or the Seen badge in any of the four corners. Its corner (bottom left, 8 px) is [Proposed];
  - the dark-theme colors of the button (`#6E7657` border, `#F4F7EA` check, transparent background, §11) and the toast, which is always dark as in image 2, against `html[dark]`, which is still unverified;
  - the toast against image 2 (bottom left, `role=status` announced by a screen reader, closes after 6 s, pauses on hover and focus);
  - the button is not shown when the source is a file, writing is on and no file is chosen; after choosing one it appears without a reload;
  - **BT-5, fixed blind, to confirm in Chrome:** on video lockups YouTube positions the menu's container (`.ytLockupMetadataViewModelMenuButton`) absolutely at the top right. `button.ts` reads its computed `position` and the rects of the container and the row once per placing and, when it is `absolute` or `fixed`, puts the host after the container with `margin-top` 4 px below the menu and `margin-inline-end` to center it under the menu (`belowMenu`). Check on Home, Subscriptions and Channel, in a narrow window too, that the button is below the dots and centered under them, that the menu still opens, that the title does not run under the button, and that a card with a one-line title does not grow noticeably. Also check a right-to-left page (the margin counts from the row's left edge then, and the button must stay inside the card);
  - **Undo by keyboard (§8.3), decided in Task 17 (D-27):** no shortcut. A keyboard user reverses a mark with the mark button itself (Space or Enter again), and the toast's timer pauses while the pointer is over it or focus is inside it. Both are tested in code; the real keyboard run is in the Task 17 list below (not run).
  - touch: on a touch screen a tap on the button should mark (D-23: `touchstart` is not cancelled). Check it in Chrome's device mode or on a touch screen;
  - [Proposed] copy: `errUnreachable` "Couldn't save that change. Try again." (a mark or an undo that got no answer, for every source), `btnMark`, `btnUnmark` and `toastUndo` (the spec's own words for BT-2 and TS-1).
- ~~**Task 14 checks in Chrome**~~ Superseded by the Task 7 checks below (2026-12-23); the Appearance tab was rebuilt.
- **Task 7 checks in Chrome (not run, no browser was available):**
  - compare the Appearance tab with images 12 to 14 and 18 (AC-16): the heading "Appearance", the three cards (the selected one lime with a bold name, the others surface, radius 14), the CSS sample thumbnail in Dim (gray, dimmed) and Badge only, the empty dashed frame in Hide, then the rows with a line between them: the slider with "62%" at the right, the text field, the four round swatches (the selected one with an ink ring), the four corners as a segmented control; in Hide only the note under the cards;
  - the slider fill and thumb are ink, as in image 12; move it: the Dim card dims live and the value follows, the YouTube page changes after you let go (one `dimOpacity`, D-26);
  - the badge text field shows "Seen" (English) or "Já vi" (Portuguese) until you type; switch the language with the tab open: the field and the badge follow, and a typed text stays; clear the field: only the check icon, and a screen reader says the default text;
  - the keyboard walk: Tab reaches the cards, the slider, the field, the swatches and the corners; the arrow keys move inside each group; the focus ring shows on the card and on the swatch; a screen reader says "Alto à esquerda" for the short Portuguese corner;
  - the layout at 400 px: the rows wrap and nothing scrolls sideways (SG-2).
- ~~**Task 14 copy waiting for the owner.**~~ Superseded by Task 7 (2026-12-23): the labels now follow `design/strings.json` (the heading is "Appearance", the old title, corner help and sample titles are gone); the one new [Proposed] text is the Portuguese full corner names, listed in the Task 1 list above. The color names (`Lime`, `Orange`, `Pink`, `White`, the brief names them; the screens show swatches only) stay [Proposed] in English. The samples show a duration chip (`48:23`) as the screens do; it is decoration, hidden from screen readers.
- **Task 17: contrast.** `contrast.test.ts` checks every text pair of §8.1 and the four badge colors; all pass 4.5:1 except one, reported to the owner and not changed (no color was touched):
  - ~~**Fails:** the field placeholder on the settings page is 4.1:1.~~ **Closed (Task 3, 2026-12-23):** placeholders are `muted` on white at full opacity, 6.4:1; the pinned failure is gone from `contrast.test.ts`.
  - ~~Passes: text on ink 16.5, text-muted on ink 8.8, text on surface 12.7, text-muted on surface 6.7, ink on lime 13.7, ink on lime-soft 15.0, lime on ink 13.7, lime on surface 10.5, ink on header-off 11.1, ink on text 16.5, ink on the badge colors `#C8F04A` 13.7, `#FF9A3D` 8.5, `#FF6FB5` 7.0, `#FFFFFF` 18.0, `#5C6150` on white 6.4, `#B2B8A2` on YouTube dark `#0F0F0F` 9.4.~~ **Superseded by the §8.4 tokens (2026-12-23):** those tokens no longer exist; `contrast.test.ts` now checks the §8.4 pairs (the badge colors and the YouTube dimmed titles are unchanged).
  - Non-text (3:1): the inactive check `#85896F` on white 3.6 and the input border on the page 3.8 pass. The mark button's border `#D8DACF` on white is 1.4 and would not pass 3:1 alone; the check inside it (3.6) is what identifies the control (the brief's color, not changed).
- **Task 17: keyboard and screen-reader pass, not run (no browser was available).** Done as a code audit (`a11y.test.ts`). Still to do by hand in Chrome:
  - Tab through the popup (all four states), the three settings tabs and a YouTube card's button: every control is reached in a sensible order, shows the 3 px ring (`#15180E` on white, 2 px away), and the row list on the MD file tab scrolls with the arrow keys;
  - with a screen reader: the switches read as "on" or "off" with their names, the Dim strength range reads "62%" (`aria-valuetext`), the toast text is announced, the Detection result is announced when it changes, and the row list is announced as a region with a list inside;
  - the system setting "reduce motion" on: the switch knobs jump with no slide (the extension pages). The toast, the button and the badge have no animation.
- **Task 17: acceptance checks AC-11 to AC-16 are not run (need Chrome and the owner). None is marked PASS.**
  - **AC-11** Not run. Choose a file, restart Chrome, check the popup shows image 8 when access is gone and the marks remain. "Check both permission choices" cannot be done: Chrome offers only "Allow" for an extension origin (verified by the owner 2026-12-22, above), so there is one choice, and D-24 and WR-10 cover the loss of the grant;
  - **AC-12** Not run. Mark ten videos quickly in two tabs: ten lines in the file, once each (the in-memory part is automated; with no access, the pending marks, see the WR-10 list);
  - **AC-13** Not run. Edit the file in a text editor: the change appears after a reread (the 5-minute alarm, the MD file tab's read-again button), and later writes keep it;
  - **AC-14** Not run. Move between Home, a channel, a video and Search without reloading: no stale marks (also the Task 7 and Task 8 notes above);
  - **AC-15** Not run on the full list. Seen in Chrome by the owner: on Home, seen cards are dimmed and grey, the progress bar is not dimmed, the badge sits top-left, the title is dimmed and the button shows pressed, also on members-only cards. Not seen: Subscriptions, a channel, Search, Recommended, Playlists, Shorts and the dark theme;
  - **AC-16** Not run. Compare the popup and the settings with images 5 to 19 (the per-task lists above).
- **Seen in Chrome by the owner, 2026-12-22** (the only checks of 0.1.0 done in a browser): the extension loads; picking a file and the offscreen read work; the popup's connected and expired views work; the Home-page marks as in AC-15 above; the mark button no longer covers the three-dot menu (BT-5); Chrome offers only "Allow", and the grant ends when no extension page is open.
