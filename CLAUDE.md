# Watchmark: instructions for Claude

Watchmark is a Chrome (Manifest V3) extension that marks YouTube videos the user has already seen. The list is a Markdown file the user owns. Videos are matched by link ID or exact title and shown dimmed, with a badge, or hidden.

**Read `requirements.md` first.** It is the source of truth for behavior and for *why* decisions were made.
- `design/initial-requirements.md` and `design/screens/` are the original inputs. Never edit them.
- The current plan is `docs/superpowers/plans/2026-12-23-watchmark-v2.md` (brief version 2). The v1 plan, `docs/superpowers/plans/2026-12-22-watchmark-v1.md`, is done.
- The sibling project `D:/Workspace/Projetos/marknow` uses the same stack and conventions. Look there for working examples: the PNG icon writer, fake file handles in tests, the manifest and fonts tests.

## Stack

- TypeScript and Vite, with two builds:
  - `vite.config.ts` builds the service worker `src/background/index.ts` → `dist/background.js`, and the popup, options and offscreen HTML pages;
  - `vite.content.config.ts` builds the content script `src/content/index.ts` → `dist/content.js`, as one IIFE (D-02).
- `public/` (manifest, `_locales`, icons, fonts) is copied to `dist/`.
- No UI framework and no runtime npm dependencies (D-01). Dev dependencies: `typescript`, `vite`, `vitest`, `@types/chrome`, `@types/node`, `happy-dom` (D-10).
- Chrome APIs: `storage` (local and session), `alarms`, `offscreen`, `action`, `i18n`, `permissions`. Also the File System Access API, with the file handle kept in IndexedDB (FA-2).
- Tests: vitest. Core tests run in Node. Page tests opt in with `// @vitest-environment happy-dom` and use the saved samples in `fixtures/youtube/`.
- Chrome 122 or newer. Node 22 or newer.

## Commands

```bash
npm install
npm run build        # tsc --noEmit, then → dist/ (load unpacked in chrome://extensions)
npm test             # vitest
npx tsc --noEmit     # type check
```

Before saying work is done, run `npx tsc --noEmit`, `npm test` and `npm run build`, and report their real output. Chrome-only behavior, such as pickers, permission prompts, real YouTube pages and the look, cannot be unit-tested. Say plainly what was not checked in a real browser.

## Code map

Every file below is built (release 0.2.0). Update its line when a file is added or changes its role.

- `src/core/`: pure functions with no Chrome or DOM APIs, used by every context.
  - `types.ts`: shared types (`Settings`, `ParsedLine`, `LineStatus`, `SeenIndex`, `Patch`, `PendingMark` and the rest).
  - `ids.ts`: `videoIdFromUrl`, `findVideoLinks` (MD-4).
  - `parse.ts`: `parseList` (one pass over the lines, `ParsedLine` per list line), `lineStatus` (MD-1 to MD-8, §2.2, §2.3). Built; test fixture `fixtures/seen-videos.md`.
  - `match.ts`: `normalizeTitle`, `buildIndex`, `seenCount`, `decide`. `decide` is the one matching function, used by the page and the Detection test (DET-1 to DET-5).
  - `settings.ts`: `DEFAULTS`, `withDefaults`, `setDetection` (§9.3, DET-3) and `dimOpacity` (SA-2, the one strength-to-opacity formula, used by the page and the Appearance preview).
  - `lines.ts`: `splitText`, `joinText`, `dominantEol` (each line keeps its own EOL), `formatLine`, `applyPatches` (null on conflict) and `invert` (WR-5, WR-7, D-07).
  - `edit.ts`: `planMark`, `planUnmark` and `editText`, which is the only entry point for writes; undo is `editText(text, { kind: 'patches', patches: invert(prev) })` (WR-1 to WR-4, D-07).
  - `place.ts`: `placeFor` (§3.2, WH-1, D-12, D-13). Built.
  - `testvideo.ts`: `testVideo` (the §7.3 table as a `TestKind`, through `decide` with the other option off, SD-3), `testDetails`, `samples` (SD-4) and `TEST_TEXT` (message keys).
  - `url.ts`: `toRawUrl` (SF-2): https only, GitHub `blob` links to raw. Built.
  - `i18n.ts`: `Language`, `Key`, `t(lang, key, vars)` (`{name}` placeholders, numbers through `formatNumber`), `plural` (singular only for 1, D-30), `formatNumber`, `readAgo`, `readWhen` (`Intl`, LG-7), `badgeLabel` (SA-8), `newFile` (LG-9), `parts` (a template split for bold values, PO-11) and `defaultLanguage` (LG-2). Built.
  - `strings/en.ts` and `strings/pt.ts`: the two dictionaries. `en` is `as const` and its keys are `Key`; `pt` is `Record<Key, string>`, so a missing key fails `tsc` and the build (D-32). Built.
- `src/content/`: the content script.
  - `selectors.ts` holds **every** YouTube selector (YT-4), with values from `docs/spike-report.md` §6. Built. `AD` is unverified and `MEMBERS` depends on class names (`requirements.md` §16).
  - `cards.ts`: `findCards` (outermost card only, YT-5), `cardOf` (the outermost card of a node) and `readCard` (null for ads, collections and cards with no video link, DET-6, D-20). Built.
  - `marks.ts`: `createMarker` (`evaluate` clears a card's old mark before it decides again; the cache key is version, place, ID, title and the pending mark, YT-2, TS-3; it also keeps the card's button in step, and removes it when the card is cleared) and `clearAll` (marks, badges, buttons and the toast); the `data-wm` attribute and the badge on cards (D-09). Built.
  - `styles.ts`: `pageCss`, the one page stylesheet (attribute selectors gated by `data-wm-mode`, the bundled fonts). Built.
  - `badge.ts`: `renderBadge`, the Seen badge in a shadow root (also the Appearance preview). It sets the host's `lang` from `settings.language` (LG-3, LG-8) and takes its text from `badgeLabel` (SA-8). Built.
  - `button.ts`: `ensureButton` and `removeButton`, the `<watchmark-button>` in a shadow root (BT-1 to BT-5). The host stops Space and Enter keydown and keyup and never prevents them. It knows no video: the caller passes the pressed state, a click handler and the language (the label and the host's `lang`, LG-3, LG-8). `marks.ts` calls it on every `evaluate`, so the state, the label and the place follow the card. `belowMenu` (pure) gives the margins that put the host below the three-dot menu when its container is out of the flow (BT-5); the host then sits after the container (D-25).
  - `toast.ts`: `showToast` (returns a handle; `lang` sets the host's `lang`, LG-8, D-37), `closeToast` (empties the box; with a handle, only if that toast is still current) and `hideToast` (removes the host, for teardown). One `<watchmark-toast>` on the body with one `role=status` box that stays while marking is on (TS-1, TS-2). Built.
  - `index.ts`: `start` (the observers, one pass per frame, a full pass on `yt-navigate-finish`, `hello` and `count`), `teardown` (page restored, still listening) and `stop`. A button click goes through `toggle`: it reads the card again at click time (YT-2), sets the in-memory pending mark, sends `mark`, and shows the toast; `undo` sends the token (TS-3). The orphan check (SP-5) is local only: with `chrome.runtime.id` gone it disconnects the observers, removes the `yt-navigate-finish` listener and restores the page, with no chrome call (it does not remove the storage listener: a dead runtime fires no events). Built; it starts itself when it loads in the extension.
- `src/background/`: the service worker.
  - `index.ts`: `onInstalled` (default settings with Chrome's language on install; the update from 0.1.0 takes the language and reads a stored "Seen" as the default, D-31), the `hello`, `count`, `reread`, `mark` and `undo` messages and the `reread` alarm (it clears itself when no YouTube tab is open, SF-5). Marks, undos and every reread (hello, message, alarm) run through one `serial()` queue, so a reread cannot put old text over a mark (WR-6, D-08); `queuedReread` shares only a reread that is still waiting, and a fresh request makes it fresh (D-29, FA-9). A reread that gives `ok` for a file is followed by `flushPending` in the same queue job, and the `reread` message replies with the cache after the flush (WR-10). Built.
  - `offscreen.ts`: `ensureOffscreen`, behind one shared promise (FA-3). Built.
  - `source.ts`: `reread(fresh)` for the file source (offscreen) and the URL source (`fetch` with `no-store` and `credentials: omit`, the only network request, SP-1); keeps the old text when a read fails (FA-4, SF-2), but with `fresh` (a change of file or source) leaves an empty list with the new name and `readAt` 0 (FA-9); text does nothing. Built.
  - `queue.ts`: `serial`, jobs one at a time in call order; a failed job does not block the next (WR-6). Built.
  - `mark.ts`: `handleMark` and `handleUndo` with `MarkDeps`. They route to the file (through the offscreen `edit` message), the pasted text or local overrides, write the new text to `cache` after a file mark, and return a `MarkResult` with a message key (WR-1 to WR-12, TS-3). The override path is for a web source, or a file with writing off; pasted text always edits `settings.text` (WR-12). When the file answers a state, or throws, a file mark becomes a pending mark: override at once, entry in `pending`, `toastPending` (WR-10, D-24; D-15 is superseded). Every mark that decides an ID (file, text or local) drops that ID's pending entry through `dropPending`, and the undo token (`pending` field) puts it back. `MarkDeps` has `savePending`. Built.
  - `pending.ts`: `flushPending` (does nothing while `writeOnMark` is off; writes the `pending` entries to the current file in order through `deps.editFile`, never through `handleMark`; a failed entry keeps its place; cache, overrides and pending saved once at the end), `withEntry`, `markAction` and `tryEdit` (an edit that throws counts as `error`). Built.
  - `badge.ts`: `onCount` (the tab's badge and `counts[tabId]` in `storage.session`, behind a `serial()` queue), `onTabRemoved` and `refreshBadges` (no badge while marking is off, PO-9, D-06). Built.
- `src/offscreen/`: `file.ts` (`readFile`, `editFile`; it always calls `queryPermission` first and never prompts, FA-4; it keeps the BOM; `readFile` returns `name` with every state, FA-9; `editFile` decodes strictly and answers `{ error: 'encoding' }` without writing when the file is not UTF-8, WR-11) and `offscreen.ts`, the message listener for `{ target: 'offscreen', type: 'read' | 'edit' }`; it keeps its last handle in `held` (observed to keep the session grant alive; verified in the spike while an extension page is open). Built.
- `src/shared/`:
  - `storage.ts`: `loadState` (`State` is `settings`, `cache`, `overrides` and `pending`), `saveSettings`, `onState`, `listText`, `EMPTY_CACHE`. Built.
  - `i18n.ts`: `localize(root, lang)` fills `data-i18n`, `data-i18n-label` and `data-i18n-placeholder` from the dictionary; `applyLanguage(doc, lang)` also sets `<html lang>`, and the popup and settings pages call it at start and on every language change (LG-3). Built.
  - `handle.ts`: `loadHandle`, `storeHandle`, `forgetHandle` over the IndexedDB `watchmark` (thin, no unit test). Built.
  - `file-errors.ts`: `fileState`. Built.
  - `messages.ts`: `Msg`, `UndoToken` (file, text, local and pending variants), `MarkResult`. Built.
  - `theme.css`: the §8.4 light tokens, fonts, the focus ring and the shared components (`.switch`, `.seg`, `.seg.lang`, `.btn`, `.field`, `.mono`, `.pill`).
- `scripts/make-icons.mjs`: dependency-free PNG writer that draws `public/icons/{16,32,48,128}.png` (lime square, ink check, §8.2). Run it only to change the icon.
- `public/`: `manifest.json` (MV3, §9.2 permissions), `_locales/en` and `_locales/pt_BR` (`messages.json` with only `extName` and `extDescription`, LG-4), `icons/`, `fonts/` (woff2 and OFL licenses). Copied as is to `dist/`.
- `vite.config.ts` (service worker and HTML pages, also holds the vitest config) and `vite.content.config.ts` (content script IIFE).
- `test/manifest.test.ts`: permissions, icon files, bundled fonts, nothing remote in `src/**/*.html` and `*.css`, `_locales` holds only the name and description.
- `test/i18n.test.ts`: the two dictionaries (AC-17) and every function of `src/core/i18n.ts`. Tests use the real dictionaries; there is no fake `chrome.i18n` (`test/fake-i18n.ts` was removed).
- `test/contrast.test.ts`: WCAG contrast of the text pairs, with the tokens read from `src/shared/theme.css` (§8.4; no pinned failure). `test/a11y.test.ts`: a static audit of the keyboard, focus ring, switch and reduced-motion rules (§8.6, D-27). Run both after any color or focus-ring change.
- `src/popup/`: `view.ts` (`popupView`, `expiredBody`, `pendingNote`, hidden while writing is off; pure, PO-2, PO-7, PO-8, PO-10 to PO-15; each text helper takes the language first) and the page, 280 px wide with only the essentials (PO-14): `popup.html` (the icon, the name and the switch in the first row; the count line with the settings button; the first-use and expired views; every view is a `data-views` element), `popup.css` and `popup.ts` (the count line is built from `parts(lang, 'popupCount', …)` with the two numbers in `<strong>`; the pending line is set only in the expired view, PO-15; loads the handle at open so **Allow access** calls `requestPermission` first in its click, FA-5; no `runtime.onMessage`, it follows storage `onChanged`). Built.
- `src/options/`: the settings page: the shell, the MD file tab, the Appearance tab and the Detection tab.
  - `options.html`, `options.css`, `options.ts`: the header (icon, name, the three tabs, the language control, SG-1, LG-1) and one centered column up to 760 px; the tabs are routed by hash (`#file`, `#appearance`, `#detection`). `options.ts` saves `language` from the header radios and re-translates through storage; it registers no `runtime.onMessage` listener.
  - `appearance-tab.ts`: `initAppearanceTab`. Three preview cards (one `fieldset` radio group; the checked card gets `selected`) are the effect control: the Dim card's sample takes `dimOpacity`, and both cards draw the page's `renderBadge`, following the controls before they save (SA-7, D-26). Then the rows: the strength range (saved on `change`), the badge text (debounced 300 ms; null shows `badgeLabel(settings).text`, D-34, SA-8), four round color swatches and the corner `.seg`, each with its translated name as `aria-label` (the Portuguese corners carry the full name, `cornerTlName` and so on). The sample thumbnail is CSS only (SA-9); `.vh` hides legends and radios with a clip, not `display: none`.
  - `view.ts`: `tabFromHash`, `fileTabView` (the SF-11 booleans for each source), `statusLine` ("Connected, read 2 min ago" through `readAgo`, or the state message), `cleanSection` (SF-4), `fileStatusKey` and `appearanceView` (`showStrength`, `showBadge` and `showHideNote` for each mode). Pure.
  - `file-tab.ts`: `initFileTab`. Shows only what the source needs (SF-11): Change file (one click: picker, then `requestPermission` before any other await), Create a new file (`?create=1`), Allow access (`?allow=1`), the status line (`statusLine`, FA-7), the pending line (`pendingNote`, PO-15), the read-again buttons, the address (one `submitUrl` for Enter and the button: an unchanged saved address is a plain reread with no prompt, a changed or empty one goes through `confirmUrl`, `permissions.request` as the first await, SF-13), the tab's h1 is `navFile` ("MD file") and the rule radios have no help lines (images 9 to 11), the settings controls, the debounced text box (pasted text only), the list title and the rows.
  - `rows.ts`: `visibleRange` and `mountRows`, the virtual list (SF-12); its draw function takes the lines, the rule, the section and the language. A line with no title shows a muted "No title".
  - `detection-tab.ts`: `initDetectionTab`. The two matching switches (through `setDetection`, DET-3), the eight `places` checkboxes, and Test a video (SD-1 to SD-5): the example buttons (`#samples`, "Examples" then Link, Title and Not on the list, which fill the field) and the result panel, whose class is `seen` for the two seen rows and `neutral` for every other row of the §7.3 table, with one `aria-live` region. `options.ts` passes every tab's render function to `onState`.

## How to add new requirements without breaking existing ones

1. **Read `requirements.md` before changing anything.** Every existing ID (`MD-`, `DET-`, `YT-`, `WR-`, `AC-`, `NM-`, `D-` and so on) is a contract.
2. **Never edit or delete an existing requirement or decision unless the user explicitly asks to change it.** To change behavior:
   1. Strike the old text and add `Superseded by <ID> (<date>)`.
   2. Add the new item.
   3. Add a row to §0 Requirement history, with the date, the change, the IDs and the source.
   4. Record why.

   Never renumber an ID or reuse one.
3. A new requirement gets the next free ID in its group, or a new prefix, with acceptance criteria. A new non-obvious choice gets a new row in §14 Decisions, with the *why*.
4. If a new requirement conflicts with an existing one, stop and ask the user which one wins.
5. **Every new or changed requirement ships with automated tests** for everything that can be tested without a real browser:
   - Put decisions in small pure functions in `src/core/` or in the view helpers, and test them.
   - Keep Chrome-specific code thin.
   - Test I/O with fake file handles and a fake `chrome`.
   - Record coverage in `requirements.md` §15 and unverified items in §16.
   - Never claim a requirement is verified when only tests ran, not Chrome.
6. Do not add dependencies, options or abstractions the requirement does not need. Respect §1 "Out of v1" unless the user lifts an item.

## Keeping the docs current (every change)

- `requirements.md`: in the same change, update §0 (history, when a requirement changed), §14 (decisions), §15 (status and coverage) and §16 (open items; remove an item once it is verified or confirmed).
- `changelog.md`: add an entry under `[Unreleased]` for every change (Added / Changed / Fixed / Removed), citing requirement IDs. When releasing, move the entries under a new version heading with the date, and bump `version` in `public/manifest.json` and `package.json`.
- `README.md`: update it when install steps, features, permissions or limitations change.
- Update this file's code map when a file is added or changes its role.
- Do all of this in the same commit as the code, not later.

## Conventions and gotchas

- **Name:** **Watchmark**, with only the W in upper case, in the UI, Chrome and the docs (NM-1). The brief and the screens say "WatchMark". Use lowercase `watchmark` for identifiers, package name, IndexedDB and custom element tags (`watchmark-badge`).
- **Language:** the docs are in English; the UI is in Brazilian Portuguese and US English (LG-1). All UI text lives in `src/core/strings/` (`en.ts` and `pt.ts`), and code calls `t(lang, key, vars)` with `{name}` placeholders, `lang` being `settings.language` (LG-4, LG-5, D-30). HTML uses `data-i18n` attributes filled by `localize`. `_locales` holds only the extension's name and description. Pure functions return keys. Copy from `design/strings.json` is used verbatim, with "Watchmark"; Portuguese the screens do not show is [Proposed] (D-36).
- **The content script must stay a classic script:** no `import` or `export` in `dist/content.js` (D-02). A test checks this.
- **YouTube selectors live only in `src/content/selectors.ts`** (YT-4). When YouTube changes, fail quietly: no mark is better than a wrong one. A stale mark on a reused card is a serious bug (YT-2).
- **Untrusted text:** titles from the file and from YouTube are inserted with `textContent` only, never `innerHTML` (SP-2). Never remove YouTube's elements; hide with `display: none` (PG-2).
- **Never prompt for file permission in the background.** Call `queryPermission` before every read or write, and `requestPermission` only from a click (FA-4, FA-5). Pickers need a user gesture and run on the options page (FA-1).
- **Writes:** always through `editText` and the service worker's serial queue. Read the file again right before writing, and change only the affected lines (WR-5, WR-6).
- **Nothing loads from the network** except the web source (SP-1). Fonts are bundled in `public/fonts/` with their OFL licenses.
- **Windows shell:**
  - Run npm and npx from `D:/Workspace/Projetos/watchmark` with an uppercase `D:`. In marknow, a lowercase `d:` broke vitest.
  - Large heredocs with quotes have failed before. Create files with the Write tool.
- **Git** (owner decision, 2026-12-23, as in marknow): `develop` is the beta branch that receives the work, and `main` only gets releases. v1 was built on `feat/v1` and merged into `main`; `develop` was created from `main`. Start work from `develop` and commit locally; never push or merge without asking.
