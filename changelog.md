# Changelog

All notable changes to Watchmark, newest first.
- The format is based on [Keep a Changelog](https://keepachangelog.com).
- Versions follow `public/manifest.json`.
- Each entry cites the requirement IDs from `requirements.md` it touches (for example `MD-4`, `WR-5`, `D-07`).

## [Unreleased]

Planning, spike docs, the project scaffold and the first behavior: the worker reads the local file (no page marks or UI yet).

### Added
- D-17: a successful file or text write removes that video's local override and undo puts it back (the `override` field of the undo token), so an old override cannot keep hiding what the file says. A file mark no longer checks the stored `cache.state`: the write itself reports the live state, so a stale `locked` cannot block marks. The cache is also refreshed when a mark changes nothing (WR-8, D-15).
- Marks and undo (Task 10): `src/background/mark.ts` writes a mark to the local file (through the offscreen `edit` message), to the pasted text, or to local overrides, and returns a toast message key and an undo token. After a file write the new text goes to `cache`, so every tab updates. A file that cannot be written (expired, missing, locked, other) gives an error message, keeps the old text, stores its state in `cache.state` and never falls back to overrides. A line with other text gives `toastOtherText`. Undo applies the inverted patches of that one mark only, and gives `errUndo` when the line changed (WR-1 to WR-9, WR-7, TS-3, D-15). `src/background/queue.ts` (`serial`) runs every mark, undo and reread one at a time, from every tab, so ten quick marks give ten lines (WR-6, AC-12, D-08). `src/shared/messages.ts` holds the message types, and the worker now answers `mark` and `undo`. The toast texts are in `messages.json`; the pasted-list name, the four write errors and the undo error are new copy waiting for the owner.
- Reading the local file (Task 9): `src/offscreen/file.ts` (`readFile`, `editFile`) reads and writes the user's file inside an offscreen document. It always calls `queryPermission` first and never prompts; a permission other than `granted` gives the "expired" state. `editFile` reads the text again right before writing and keeps the BOM. `src/shared/file-errors.ts` maps a failed call to `missing`, `locked`, `expired` or `error`; `src/shared/handle.ts` keeps the file handle in IndexedDB. `src/background/offscreen.ts` creates the one offscreen document behind a shared promise, and `src/background/source.ts` `reread` saves the text and its state to the cache, keeping the old text when a read fails. The service worker handles `hello`, `reread` and the 5-minute alarm, which clears itself when no YouTube tab is open or auto reload is off, and `onInstalled` writes the default settings (FA-2 to FA-4, FA-6, FA-7, SF-5). Concurrent rereads share one in-flight promise, so several tabs opening at once cause one offscreen read and one cache write.
- `src/shared/storage.ts` (`loadState`, `saveSettings`, `onState`, `listText`, `EMPTY_CACHE`) and `src/shared/i18n.ts` (`t`, `localize`), the helpers every page and the worker use (D-04, SP-6).
- `docs/spike-report.md`: the file access results from Chrome (2026-12-22). The file access gate passed except check 5 (PARTIAL, follow-up pending); YouTube selectors and fixtures are still pending (D-16).
- The offscreen document keeps its most recently loaded file handle in `held`, still loading from IndexedDB on every request. A live handle may keep Chrome's session grant alive after the popup that granted it closes. Unverified, and removable if the follow-up spike run shows no effect (FA-5).
- `src/core/lines.ts` and `src/core/edit.ts`: byte-preserving line edits. `splitText` and `joinText` keep every line's own EOL, the BOM, indentation and the final newline. `planMark` adds `- [x] [Title](...)` at the end of the file or of the section (creating the section when missing), or flips an existing `[ ]` to `[x]`. `planUnmark` flips `[x]` to `[ ]` or deletes a line holding only that video, and refuses lines with other text. `applyPatches` and `invert` give undo that reverses only its own lines. `editText` is the single entry point (WR-1 to WR-5, WR-7, AC-5, AC-6).
- `src/core/match.ts` and `src/core/settings.ts`: `normalizeTitle`, `buildIndex`, `seenCount` and `decide` (override, then link, then title; an ID in the file decides even when its line is not counted), plus `DEFAULTS`, `withDefaults` (never throws, drops unknown keys, deep-merges `places`) and `setDetection` (at least one detection option stays on). Covers the SP-4 timing for the core (DET-1 to DET-5, §9.3, AC-2 to AC-4, AC-7).
- `src/core/parse.ts` and `src/core/types.ts`: `parseList` reads a Markdown list (LF or CRLF, optional BOM, headings as sections, fenced blocks ignored, `-`, `*` and `+` markers, `[x]`, `[X]` and `[ ]`) into lines with ID, title and `onlyVideo`, and `lineStatus` gives seen, not counted or no link for the three rules. Parsing never throws. `fixtures/seen-videos.md` holds the lists from images 9 and 10 (MD-1 to MD-3, MD-5 to MD-8, §2.2, §2.3).
- `src/core/ids.ts`: `videoIdFromUrl` and `findVideoLinks` read the 11-character video ID from `watch?v=`, `youtu.be/`, `/shorts/`, `/live/` and `/embed/` links on youtube.com, www.youtube.com, m.youtube.com and youtu.be over http or https, and reject anything else, including a 12th ID character (MD-4, AC-1).
- Project scaffold (Task 2): Manifest V3 with the §9.2 permissions, two Vite builds (`dist/background.js` as an ES module, `dist/content.js` as one IIFE, D-02), vitest with happy-dom available (D-10), no runtime dependencies (D-01). The background, content, popup, options and offscreen entries are empty stubs.
- The icon: a lime rounded square with an ink check at 16, 32, 48 and 128 px, drawn by `scripts/make-icons.mjs` (§8.2).
- Bundled fonts Schibsted Grotesk (variable, 400 to 900) and JetBrains Mono (400, 500) with their OFL licenses, `src/shared/theme.css` with the §8.1 color tokens, the focus ring and reduced motion (§8.2, §8.3).
- `public/_locales/en/messages.json` with `extName` = `Watchmark` (NM-1, SP-6) and `test/manifest.test.ts`.
- `requirements.md` is the living source of truth. It holds:
  - the brief `design/initial-requirements.md` (Claude Design, 2026-12-22), with the brief's IDs kept and the acceptance checks numbered AC-1 to AC-16 (D-03);
  - §0 Requirement history;
  - §14 Decisions D-01 to D-16;
  - §15 Test coverage and status, where every requirement is `Planned`;
  - §16 Open and unverified items.
- The implementation plan `docs/superpowers/plans/2026-12-22-watchmark-v1.md`. It has 17 tasks in the brief's §12 order, starting with the file-access and YouTube-selector spike, which is a gate (D-16).
- The file-access and YouTube-selector spike (D-16). The throwaway spike extension in `spike/` is local and not committed. `docs/spike-report.md` is the report for FA-1 to FA-6 and YT-7. Its file access part is filled in (see the Task 9 entry); the selector part is still pending.
- `README.md`, with the technical overview and how to build, test and load the extension, and `CLAUDE.md`, with the project instructions for Claude Code.

### Changed
- NM-1: the extension is named **Watchmark**, with only the W in upper case, instead of the brief's "WatchMark". This applies in Chrome, in the UI text (the WR-8 toasts now read "Marked in Watchmark only" and "Unmarked in Watchmark only") and in the docs. The screens still show "WatchMark" (§11).
