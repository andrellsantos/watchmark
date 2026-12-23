# Watchmark

A Chrome extension that marks the YouTube videos you have already seen.

The list of seen videos is a Markdown file **you own**, for example in your notes or Obsidian vault:

```markdown
# Seen videos

## Investing
- [x] [Pare de escolher errado](https://www.youtube.com/watch?v=sample_0008)
- [ ] [Uma ação pode cair 50% e continuar cara](https://www.youtube.com/watch?v=sample_0003)
```

Watchmark reads that list and marks matching videos on YouTube. A marked video can be **dimmed** with a "Seen" badge, shown with **the badge only**, or **hidden**. You can mark or unmark a video from its card, and the change is written back to the file.

> **Status:** version 0.2.0 is built and unit-tested. Only part of 0.1.0 was checked in Chrome, and **nothing that is new in 0.2.0 has been checked in a real browser yet.**
> - **New in 0.2.0:** a light, simpler popup and settings page; two interface languages, Brazilian Portuguese (pt-BR) and US English (en-US); the MD file tab shows only what each list source needs; the Appearance tab uses three preview cards; the Detection tab has example buttons and a result panel. The marks on YouTube did not change.
> - **Built:** the list parser and matching, reading and writing the local file, the web source, pasted text, the popup and toolbar badge, the three settings tabs (MD file, Appearance, Detection), the marks on YouTube in three modes, the mark button with Undo, and pending marks.
> - **Seen working in Chrome (0.1.0, 2026-12-22):** the extension loads; picking a file and reading it; the popup's connected and access-expired views; on the YouTube Home page, seen cards are dimmed and grey (the progress bar is not), with the badge top-left, the title dimmed and the button shown as pressed, also on members-only cards; the mark button no longer covers the three-dot menu. The 0.1.0 popup and settings screens were replaced in 0.2.0, so those checks do not carry over to the new look.
> - **Not checked in Chrome:**
>   - everything in 0.2.0: the light popup and settings against the design (images 5 to 19), the language switch with a YouTube tab open (AC-18), Chrome's language on a first install and the update from 0.1.0 (AC-17), and nothing cut off in Portuguese or at 400 px;
>   - the rest of 0.1.0: writing to the file from the button, Undo, pending marks, the other pages (Subscriptions, channel, Search, Recommended, Playlists, Shorts), the dark theme, the web source, the keyboard and screen-reader use, and the acceptance checks AC-11 to AC-16.
>
>   The list is in [requirements.md](requirements.md) §16.
> - The requirements are in [requirements.md](requirements.md).
> - The implementation plans are in [docs/superpowers/plans/2026-12-23-watchmark-v2.md](docs/superpowers/plans/2026-12-23-watchmark-v2.md) (0.2.0) and [docs/superpowers/plans/2026-12-22-watchmark-v1.md](docs/superpowers/plans/2026-12-22-watchmark-v1.md) (0.1.0).

## Features

- **Recognizes videos two ways:** by the link's video ID, and by exact title, ignoring case, accents and punctuation. Each way has its own switch.
- **Three display modes:** Dim (grayscale thumbnail, strength 20–90%), Badge only, and Hide.
- **Choose where to mark:** Home, Subscriptions, channel pages, members-only cards, Search, Recommended, Playlists and Shorts.
- **Test a video:** on the Detection tab, paste a link or type a title to see whether Watchmark would mark it, and why.
- **Three list sources:**
  - a file on this computer, read and written through Chrome's File System Access API;
  - an HTTPS address of a raw `.md` file, read only (GitHub `blob` links are converted to raw). Watchmark asks Chrome for access to that one site when you press Enter in the address field or click its read-again button; marks made from YouTube are kept in the extension, not in the list;
  - text pasted into the settings. Marks from YouTube are always written into this text.
- **What counts as seen:** items checked with `[x]`, any video link in the file, or only the links under one heading.
- **Mark button on each card.** It adds or checks a line in the file or the pasted text, shows a toast with **Undo**, and keeps every other byte of the file as it was.
- **Popup:** an on/off switch, the count of seen videos on the current page, and a button for the settings. It asks you to allow the file again when Chrome ends the access. The toolbar icon shows the count for the current tab. The display mode and the file's status are on the settings page.
- **Two languages:** Brazilian Portuguese (pt-BR) and US English (en-US). The first time, Watchmark uses Chrome's language (any Portuguese gives pt-BR, anything else en-US). You change it with the **Português** / **English** control in the settings header, and the popup, the settings and the button, badge and toast on YouTube follow at once, with no reload. A badge text you type stays as you typed it.
- **Light interface:** a white, 280 px popup with the essentials, and a settings page in one centered column, with the Appearance tab's preview cards and the Detection tab's example buttons.
- **Private:** the list and your activity never leave your computer. The only network request is the web source, when you set one.

## Requirements

- Google Chrome **122 or newer**. Other browsers are out of scope. Brave hides the File System Access API by default, so use pasted text or a web source there.
- [Node.js](https://nodejs.org) 22 or newer, only to build.

## Build and install

1. Build the extension:
   ```bash
   npm install
   npm run build
   ```
   This creates the `dist/` folder. `npm run build` type-checks the code with `tsc --noEmit` (a missing translation fails here), then runs two Vite builds:
   - the popup, options page, offscreen document and service worker;
   - the content script, as a single classic script (`dist/content.js`).
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the project's **`dist`** folder.
4. Optional: pin Watchmark from the puzzle-piece menu.

After changing the code, run `npm run build` again. Then click the reload icon (⟳) on the Watchmark card in `chrome://extensions`, and reload any open YouTube tab.

## First use

1. Click the Watchmark icon and choose **Choose file**, or **Create a new file** to start with `seen-videos.md` (`videos-vistos.md` in Portuguese). The language starts as Chrome's and changes in the settings header.
2. In the **MD file** settings tab, click **Change file** (or **Create a new file**, which writes `seen-videos.md` where you save it) and pick your file. Chrome asks to allow access. You can also choose **Paste text** and type the list there, or **On the web** to read a raw `.md` address.
3. Open YouTube. Videos in your list are marked. Use the check button next to a title to mark or unmark one.

If Chrome stops allowing access, marks keep working from the last read. The popup then shows **Allow access**. Click it and allow the file in Chrome's prompt. If no prompt appears, the popup opens the MD file tab, which has the same button.

Chrome ends the access to your file as soon as no Watchmark page is open, so it is often gone when you click the mark button on YouTube. The mark is then kept inside Watchmark and shown at once, and the popup says how many marks are waiting. They are written to the file, in order, the next time access is allowed (**Allow access** in the popup or on the settings page, also after **Change file**).

## Development

```bash
npm test          # vitest: core (parser, matching, line edits) and page tests on saved YouTube HTML (happy-dom)
npx tsc --noEmit  # type check
npm run build     # bundle into dist/
node scripts/make-icons.mjs   # redraw public/icons/*.png (only to change the icon)
```

Before saying a change is done, run all three main commands (test, type check, build). Chrome-only behavior, such as pickers, permission prompts and real YouTube pages, is checked by hand. See the "Manual only" column in [requirements.md](requirements.md) §15.

### Architecture

| Part | Where | Responsibility |
|---|---|---|
| Shared core | `src/core/` | Parser, matching, line edits and the interface text in English and Portuguese. Pure functions with no Chrome or DOM APIs. Unit-tested. |
| Content script | `src/content/` → `dist/content.js` | Finds YouTube cards, applies marks, and shows the button, badge and toast (in Shadow DOM). |
| Service worker | `src/background/` | Messages, the reread alarm, the write queue, the toolbar badge and state in storage. |
| Offscreen document | `src/offscreen/` | Reads and writes the local file. The service worker cannot use File System Access permissions. |
| Popup | `src/popup/` | On/off switch, count, the first-use and access-expired views. |
| Options page | `src/options/` | MD file, Appearance and Detection tabs, file pickers and permission requests. |
| Shared helpers | `src/shared/` | Storage, i18n, the IndexedDB file handle, file errors, message types and the theme CSS. |

State (settings, the last text read and local overrides) lives in `chrome.storage.local`. Every part reacts to `chrome.storage.onChanged`, so a change in the popup or settings applies to open YouTube tabs without a reload. The file handle is kept in IndexedDB, because `chrome.storage` cannot hold it.

### Layout

```
public/manifest.json         Manifest V3
public/_locales/             the extension's name and description only (en, pt_BR)
public/icons/                lime icon with a check (16/32/48/128), drawn by scripts/make-icons.mjs
public/fonts/                Schibsted Grotesk and JetBrains Mono (woff2, OFL licenses); nothing loads from the internet
src/core/                    ids, parse, match, settings, lines, edit, place, testvideo, url, i18n
src/core/strings/            the interface text: en.ts and pt.ts (typed, a missing key fails the build)
src/content/                 selectors (every YouTube selector), cards, marks, styles, badge, button, toast, index
src/background/              index, offscreen, source, queue, mark, badge
src/offscreen/               offscreen.html, file
src/popup/  src/options/     pages
fixtures/seen-videos.md      the sample list from the design (images 9 and 10)
fixtures/youtube/            saved YouTube card HTML, for page tests
test/                        vitest tests
design/                      the original brief and the approved screens (inputs, not changed)
```

### Permissions explained

- `storage`: settings, the last list read and local marks.
- `alarms`: reread the file every 5 minutes while a YouTube tab is open.
- `offscreen`: a hidden extension page that reads and writes the local file.
- Host `https://www.youtube.com/*`: mark videos on YouTube, and see the current tab's address so the popup can show the count.
- Optional host `https://*/*`: asked only for the single site of a web source, when you press Enter in the address field or click the read-again button next to it. Chrome shows its own prompt for that one site, and Watchmark reads the list from there with no cookies. It is not removed when you change the source; you can remove it on Watchmark's page in `chrome://extensions`.

Watchmark never asks for `tabs`, `history`, `downloads` or access to all sites.

## Limitations (known in advance)

- Desktop YouTube only (`www.youtube.com`). Not `m.youtube.com`, YouTube Music or embedded players.
- Videos are recognized by link ID and exact title only. There is no matching by thumbnail and no automatic marking of what you play.
- YouTube changes its markup often. When a selector stops matching, Watchmark marks nothing rather than the wrong thing. Every selector is in `src/content/selectors.ts`.
- Chrome offers an extension only "Allow" for a file, not "Allow on every visit", and the access ends when no Watchmark page is open. A mark made without access waits inside Watchmark and is written to the file when you click **Allow access**. Until then the file does not have it, and nothing outside Chrome sees it.
- The file must be saved as UTF-8 for Watchmark to write to it. With another encoding (Windows-1252, UTF-16) the marks still show, but a click on the mark button writes nothing and the toast says so.
- The web source is read only. Marks made there are kept inside Watchmark, not in the file.
