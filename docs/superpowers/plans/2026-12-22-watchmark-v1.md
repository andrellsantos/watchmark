# Watchmark v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Watchmark v1. It is a Chrome MV3 extension that marks YouTube videos the user has already seen, using a Markdown list the user owns.

**Architecture:**
- A pure core in `src/core/` holds the parser, matching and line edits, with no Chrome or DOM APIs. Every context uses it.
- The content script marks cards. It is built as a separate IIFE bundle (D-02).
- The service worker owns rereads, alarms, the write queue and the toolbar badge.
- An offscreen document does all File System Access work (FA-3).
- The popup and the options page are plain TypeScript and HTML.
- State lives in `chrome.storage.local` (`settings`, `cache`, `overrides`). Every context reacts to `chrome.storage.onChanged`, so there is no tab messaging and no `tabs` permission (D-04).

**Tech Stack:** TypeScript, Vite (two builds), vitest with happy-dom (dev only), Chrome MV3 (`storage`, `alarms`, `offscreen`, `action`, `i18n`, `permissions`), the File System Access API and IndexedDB.

**Spec:** `requirements.md` is the living copy of `design/initial-requirements.md`, with history, decisions D-01 to D-16, test coverage and open items. The approved screens are in `design/screens/`. Executors read both the plan and the spec.

## Global Constraints

- **Platform:**
  - Chrome ≥ 122 (`"minimum_chrome_version": "122"`), Manifest V3.
  - `www.youtube.com` only. Not `m.youtube.com`, YouTube Music or embeds (§1).
- **Permissions:** exactly these.
  - `storage`, `alarms`, `offscreen`.
  - Host `https://www.youtube.com/*`.
  - Optional host `https://*/*`, requested for a single origin and only for a web source.
  - Never `tabs`, `history`, `downloads`, `scripting` or `<all_urls>` (§9.2).
- **Dependencies:**
  - No runtime npm dependencies.
  - Dev dependencies: `typescript`, `vite`, `vitest`, `@types/chrome`, `@types/node`, at the versions marknow uses, plus `happy-dom` (D-10).
- **Network and fonts:**
  - The only network request is the web source (SP-1).
  - Fonts are bundled woff2 files with their OFL licenses in `public/fonts/`. A test asserts that no HTML or CSS file loads anything remote.
- **Untrusted text:** file content and YouTube titles are inserted only with `textContent` or attributes, never as HTML (SP-2).
- **Page integrity:** injected page UI lives in Shadow DOM (SP-3). YouTube elements are never removed or re-parented (PG-2).
- **Text:**
  - Every UI string lives in `public/_locales/en/messages.json` (SP-6). Code calls `t(key)`. Pure functions return message keys, not text.
  - Spec copy is used verbatim. Copy that appears only in a screen is transcribed from that screen. When an image and the text disagree, the text wins (§11).
- **Content script:** `dist/content.js` is one classic script with no `import` or `export` (D-02). A test enforces it.
- **Selectors:** every YouTube selector lives in `src/content/selectors.ts` (YT-4), with the values confirmed in Task 1.
- **Requirements process** (`CLAUDE.md`):
  - Never delete or renumber an ID. A changed item is marked `Superseded by …`.
  - Every task updates, in the same commit as the code: `requirements.md` §15 (coverage) and §16 (open items), `changelog.md` `[Unreleased]`, `README.md` (features and limits), and the `CLAUDE.md` code map.
- **Shell:**
  - Run npm and npx from `D:/Workspace/Projetos/watchmark`, with an uppercase `D:`. In marknow, a lowercase `d:` broke vitest.
  - Create files with the Write and Edit tools, not with large heredocs.
  - Tests build CRLF and BOM text in code. They never rely on a fixture file's line endings.
- **Before every commit:** `npx tsc --noEmit`, `npm test` and `npm run build` pass.
- **Commit messages:** use `feat:`, `fix:`, `test:`, `docs:` or `chore:` and cite requirement IDs, as marknow does.

## Review Focus

1. **A stale mark on a reused card (YT-2).** YouTube changes `href` first and the title one or more frames later, or the title alone. Expected: the mark always matches the card's current ID and title.
   - Pinned by Task 8: "href changes, then title changes in a later mutation" and "title changes, href unchanged".
2. **A write destroys bytes in the user's file (WR-5).** Inputs: mixed CRLF and LF, a BOM, no final newline, an empty file, a file holding only a heading. Expected: only the affected lines change, and mark followed by undo restores the original string.
   - Pinned by Task 6: 8 variants (EOL × BOM × final newline), plus a mixed-EOL test and an empty-file test.
3. **Quick clicks or two tabs lose a mark or duplicate a line (WR-6).** Expected: 10 concurrent marks give 10 lines, each ID once. The same video marked twice gives one line.
   - Pinned by Task 10's queue tests.
4. **Access expires during a session (FA-4, FA-6).** Expected: the cache keeps the last text, marks keep working, the state becomes `expired`, and nothing prompts in the background.
   - Pinned by Task 9: a fake handle returns `prompt`, and the test asserts that `requestPermission` is never called.
5. **Malformed Markdown throws, or a huge list freezes the page (MD-8, SP-4).** Expected: parsing never throws, and 100 decisions against a 5,000-line list take under 16 ms.
   - Pinned by Task 4's "never throws" set and Task 5's timing test.

---

## Shared types (`src/core/types.ts`, created in Task 4)

Later tasks use these names exactly.

```ts
export type Rule = 'checked' | 'any' | 'section';
export type Mode = 'dim' | 'badge' | 'hide';
export type Corner = 'tl' | 'tr' | 'bl' | 'br';
export type Place = 'home' | 'subscriptions' | 'channel' | 'members' | 'search' | 'recommended' | 'playlists' | 'shorts';
export type Source = 'file' | 'url' | 'text';
export type FileState = 'none' | 'ok' | 'expired' | 'missing' | 'locked' | 'unsupported' | 'error';

export interface Settings { /* exactly the interface in requirements.md §9.3 */ }

export interface ParsedLine {
  index: number;            // 0-based line number in the file
  raw: string;              // the line without its EOL
  section: string;          // trimmed text of the nearest heading above ('' before any)
  listItem: boolean;        // starts with a -, * or + marker
  checked: boolean | null;  // null: no checkbox
  id: string | null;        // MD-4, first video link on the line
  title: string;            // MD-5, unescaped
  onlyVideo: boolean;       // list item holding nothing but this one video (WR-4)
}
export type LineStatus = 'seen' | 'not-counted' | 'no-link';

export interface SeenIndex {
  ids: Map<string, boolean>;          // every ID in the file → counts as seen? (MD-7, DET-4)
  titles: Map<string, boolean>;       // normalized title of every linked line → counts as seen?
  overrides: Record<string, boolean>; // WR-8, by ID
}
export interface Verdict { seen: boolean; by: 'link' | 'title' | 'override' | null }

export interface Video { id: string | null; title: string }
export interface Ctx { rule: Rule; section: string }

export type Patch =
  | { op: 'replace'; at: number; from: string; to: string }
  | { op: 'delete'; at: number; line: string }
  | { op: 'insert'; at: number; line: string };
export type EditAction =
  | { kind: 'mark' | 'unmark'; video: Video; ctx: Ctx }
  | { kind: 'patches'; patches: Patch[] };
export type EditResult = { text: string; patches: Patch[] } | { error: 'other-text' | 'conflict' };

export interface Cache { text: string; name: string; readAt: number; state: FileState; error?: string }
```

Storage keys:
- `chrome.storage.local`: `settings` (`Settings`), `cache` (`Cache`) and `overrides` (`Record<string, boolean>`).
- `chrome.storage.session`: `counts` (`Record<number, { seen: number; total: number }>`).

---

## Phase 0: Prototype and scaffold (spec §12 step 1)

### Task 1: Spike for file access in an extension and live YouTube selectors (gate)

**Files:**
- Create the throwaway extension in `spike/` (plain JS, no build, never shipped): `manifest.json`, `options.html`, `options.js`, `popup.html`, `popup.js`, `sw.js`, `offscreen.html`, `offscreen.js`.
- Create `docs/spike-report.md`.
- Create `fixtures/youtube/{home,subscriptions,channel,members,search,watch,playlist,watch-playlist,shorts}.html`.
- Add `spike/` to `.gitignore`.

**Interfaces:**
- Produces `docs/spike-report.md`, with a PASS or FAIL and the exact error for each check below.
- Produces the confirmed selector values. Task 7 copies them into `selectors.ts`.
- Produces the HTML samples that Tasks 7, 8 and 11 test against.

- [ ] **Step 1: Write the spike extension.**
  - Options page:
    - **Pick** calls `showOpenFilePicker({ types: [{ description: 'Markdown', accept: { 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.txt'] } }] })`. It stores the handle in IndexedDB (`watchmark-spike`, store `handles`, key `file`), then calls `requestPermission({ mode: 'readwrite' })` in the same click.
    - **Create** calls `showSaveFilePicker({ suggestedName: 'seen-videos.md' })`.
  - Service worker: on a `read` message, it creates the offscreen document (`reasons: ['BLOBS']`) once, behind a shared promise. On `append`, it asks the offscreen document to append a line.
  - Offscreen document: loads the handle from IndexedDB, calls `queryPermission({ mode })`, then reads with `getFile().text()` or writes with `createWritable()`. It replies `{ perm, length }`.
  - Popup: shows `perm`. An **Allow access** button calls `requestPermission({ mode: 'readwrite' })`.
- [ ] **Step 2: Run each check in Chrome 122 or later and record it in the report.**
  1. FA-1: pick and create from the options page.
  2. FA-2: the handle is still in IndexedDB after a service-worker restart (`chrome://serviceworker-internals` → Stop) and after a browser restart.
  3. FA-3: the offscreen document can `queryPermission`, read and write. Also record whether `queryPermission` works in the service worker itself.
  4. FA-4: after a browser restart without "Allow on every visit", `queryPermission` returns `prompt` in the offscreen document, and no prompt appears.
  5. FA-5: `requestPermission` from a popup click. Does the prompt appear, does the popup close, and what value comes back?
  6. FA-6: with "Allow on every visit", `granted` after a restart.
  7. After `showOpenFilePicker`, does `requestPermission({ mode: 'readwrite' })` in the same click work, or does it need a second click? Task 13 depends on this.
  8. Does `chrome.tabs.query({ url: 'https://www.youtube.com/*' })` return tabs without the `tabs` permission? Task 9's alarm depends on this.
- [ ] **Step 3: Check the live selectors (YT-7).**
  - Do this logged in, with the YouTube UI in English and then in Portuguese, on: Home, Subscriptions, a channel's Videos tab, a channel with members-only videos, Search, Watch (sidebar), Watch with the playlist panel, a playlist page and a Shorts shelf.
  - On each page, run this and paste the table into the report:
    ```js
    const C = ['ytd-rich-item-renderer','ytd-video-renderer','ytd-grid-video-renderer','ytd-compact-video-renderer','ytd-playlist-video-renderer','ytd-playlist-panel-video-renderer','yt-lockup-view-model','ytm-shorts-lockup-view-model','ytm-shorts-lockup-view-model-v2'];
    console.table(C.map(s => ({ s, n: document.querySelectorAll(s).length, nested: [...document.querySelectorAll(s)].filter(e => e.parentElement?.closest(C.join(','))).length })));
    ```
  - For each card kind, record:
    - the title element;
    - the video link;
    - the thumbnail image element to dim, kept apart from YouTube's progress bar (PG-4);
    - the members-only signal by structure or class, not text (WH-2);
    - how ads, mixes and playlist or collection cards differ (DET-6);
    - where the three-dot menu sits, and whether there is room for a 44 px button (BT-4);
    - the attribute YouTube's dark theme sets on `<html>`.
- [ ] **Step 4: Save the HTML samples.**
  - On each page, run:
    ```js
    copy([...document.querySelectorAll(C.join(','))].filter(e => !e.parentElement?.closest(C.join(','))).slice(0, 4).map(e => e.outerHTML).join('\n'))
    ```
  - Paste the result into the matching `fixtures/youtube/*.html` file.
  - Make sure the set contains, across all files, at least one ad, one mix, one playlist card, one members-only card, one Shorts card and one newer card nested in an older container.
  - These samples are test data only and are never shipped (SA-6).
- [ ] **Step 5: Gate.**
  - If FA-1 to FA-6 do not behave as the spec says, **stop and report to the user**, as spec §9.1 requires. Do not choose another approach alone.
  - Otherwise, write the final selector list at the end of the report.
  - Add the spike's results to `requirements.md` §16: close the items it verified and keep the rest.
- [ ] **Step 6: Commit.**
  ```bash
  git add docs/spike-report.md fixtures/youtube .gitignore requirements.md changelog.md
  git commit -m "docs: file access and YouTube selector spike (FA-1–FA-6, YT-7)"
  ```

### Task 2: Scaffold with manifest, build, icon, fonts and locales

**Files:**
- Create the project files: `package.json`, `tsconfig.json`, `vite.config.ts`, `vite.content.config.ts`, `.gitignore` (`node_modules`, `dist`, `spike`).
- Create the public files: `public/manifest.json`, `public/_locales/en/messages.json`, `public/fonts/*`, and `public/icons/{16,32,48,128}.png`, drawn by the new `scripts/make-icons.mjs`.
- Create `src/shared/theme.css`.
- Create a stub for each entry: `src/background/index.ts`, `src/content/index.ts`, `src/offscreen/offscreen.html` with `offscreen.ts`, `src/popup/popup.html` with `popup.ts`, and `src/options/options.html` with `options.ts`.
- Test: `test/manifest.test.ts`.

**Interfaces:**
- Produces these npm scripts:
  - `build`: `vite build && vite build -c vite.content.config.ts`.
  - `test`: `vitest run`.
- Produces these build outputs:
  - `dist/background.js` (ES module service worker);
  - `dist/content.js` (IIFE);
  - `dist/src/popup/popup.html`, `dist/src/options/options.html` and `dist/src/offscreen/offscreen.html`.
- Produces CSS custom properties in `theme.css`, named after the spec §8.1 tokens: `--lime`, `--lime-soft`, `--ink`, `--surface`, `--line`, `--border`, `--text`, `--text-muted`, `--switch-off`, `--header-off`.
- Produces the font families `"Schibsted Grotesk"` and `"JetBrains Mono"`.

- [ ] **Step 1: Write the failing test `test/manifest.test.ts`.**
  ```ts
  const m = JSON.parse(readFileSync('public/manifest.json', 'utf8'));
  it('declares exactly the permissions of §9.2', () => {
    expect(m.manifest_version).toBe(3);
    expect(m.minimum_chrome_version).toBe('122');
    expect([...m.permissions].sort()).toEqual(['alarms', 'offscreen', 'storage']);
    expect(m.host_permissions).toEqual(['https://www.youtube.com/*']);
    expect(m.optional_host_permissions).toEqual(['https://*/*']);
    expect(m.content_scripts).toEqual([{ matches: ['https://www.youtube.com/*'], js: ['content.js'], run_at: 'document_idle' }]);
    expect(m.default_locale).toBe('en');
    expect(m.name).toBe('__MSG_extName__');
    expect(JSON.parse(readFileSync('public/_locales/en/messages.json', 'utf8')).extName.message).toBe('Watchmark'); // NM-1
  });
  it('declares the icon at 16/32/48/128 and each file is a PNG of that width', ...);  // as marknow's manifest test
  it('bundles fonts with their licenses and loads nothing remote', ...);              // 'wOF2' magic; OFL files exist;
  // no /(?:src|href)=["']https?:/ and no /url\(\s*["']?https?:/ in any src/**/*.html or *.css
  it('every message in _locales/en has a non-empty "message"', ...);
  ```
- [ ] **Step 2: Run the test and confirm it fails.** Run `npm test`. Expected: FAIL, because `public/manifest.json` does not exist.
- [ ] **Step 3: Create the scaffold.**
  - `package.json`: `"name": "watchmark"`, `"version": "0.1.0"`, `"type": "module"`, `"private": true`.
  - `tsconfig.json`: copy it from marknow.
  - `vite.config.ts`:
    - inputs: `background: 'src/background/index.ts'`, `popup: 'src/popup/popup.html'`, `options: 'src/options/options.html'`, `offscreen: 'src/offscreen/offscreen.html'`;
    - output: `entryFileNames: '[name].js'`, `emptyOutDir: true`.
  - `vite.content.config.ts`:
    - `build.lib = { entry: 'src/content/index.ts', formats: ['iife'], name: 'watchmark', fileName: () => 'content.js' }`;
    - `emptyOutDir: false`, `copyPublicDir: false`.
  - The manifest adds, to what the test checks:
    - `"version": "0.1.0"` and `"description": "__MSG_extDescription__"`;
    - `"background": { "service_worker": "background.js", "type": "module" }`;
    - `"action": { "default_popup": "src/popup/popup.html", "default_icon": {…} }`, plus `icons`;
    - `"options_page": "src/options/options.html"`, a full tab (§7);
    - `"web_accessible_resources": [{ "resources": ["fonts/*.woff2"], "matches": ["https://www.youtube.com/*"], "use_dynamic_url": true }]`, so the page badge can use the bundled font.
  - Messages: `extName` = `Watchmark`, `extDescription` = `Marks the YouTube videos you have already seen, from a Markdown list you own.`
  - `scripts/make-icons.mjs`:
    - start from marknow's dependency-free PNG writer;
    - draw a lime `#C8F04A` rounded rectangle with an ink `#15180E` check (§8.2);
    - run `node scripts/make-icons.mjs`.
  - Fonts:
    - in the scratchpad, run `npm pack @fontsource-variable/schibsted-grotesk @fontsource/jetbrains-mono` and extract both packages;
    - copy `schibsted-grotesk-latin-wght-normal.woff2`, `jetbrains-mono-latin-400-normal.woff2` and `jetbrains-mono-latin-500-normal.woff2` to `public/fonts/`;
    - copy each package's license as `OFL-SchibstedGrotesk.txt` and `OFL-JetBrainsMono.txt`.
  - `theme.css`:
    - the color tokens;
    - `@font-face` rules pointing to `/fonts/…`;
    - the focus ring: `:focus-visible { outline: 3px solid var(--text); outline-offset: 2px }`, and `var(--ink)` on lime surfaces;
    - `@media (prefers-reduced-motion: reduce)`, which turns transitions and animations off.
- [ ] **Step 4: Verify.**
  - Run `npm install`, `npm test`, `npx tsc --noEmit` and `npm run build`. Expected: PASS, and `dist/` holds every output listed above.
  - Load `dist/` unpacked in `chrome://extensions`. Expected: no errors on the card.
- [ ] **Step 5: Commit** `chore: scaffold Watchmark (MV3, Vite, vitest), icon, fonts and locales (§8.2, §9, SP-6)`.

---

## Phase 1: Core with tests (spec §12 step 2)

### Task 3: Video IDs from links (MD-4, AC-1)

**Files:**
- Create `src/core/ids.ts`.
- Test: `test/ids.test.ts`.

**Interfaces:**
- Produces `videoIdFromUrl(url: string, base = 'https://www.youtube.com'): string | null`. It accepts absolute links from the file and relative card `href`s such as `/watch?v=…`.
- Produces `findVideoLinks(line: string): { id: string; url: string; start: number; end: number }[]`, which finds every video URL in a line, in order.

- [ ] **Step 1: Write the failing tests.**
  ```ts
  const ID = 'dQw4w9WgXcQ';
  it.each([
    `https://www.youtube.com/watch?v=${ID}`, `http://youtube.com/watch?v=${ID}`, `https://m.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?feature=share&v=${ID}&t=42s`, `https://youtu.be/${ID}`, `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/shorts/${ID}`, `https://www.youtube.com/live/${ID}?feature=share`, `https://www.youtube.com/embed/${ID}`,
    `/watch?v=${ID}&list=PL123`,
  ])('AC-1: reads the ID from %s', u => expect(videoIdFromUrl(u)).toBe(ID));
  it.each([
    'https://www.youtube.com/watch?v=dQw4w9WgXc', 'https://www.youtube.com/watch?v=dQw4w9WgXcQQ', 'https://youtu.be/dQw4w9WgXcQQ',
    'https://www.youtube.com/playlist?list=PL123', 'https://www.youtube.com/@channel', 'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://example.com/watch?v=dQw4w9WgXcQ', 'ftp://youtu.be/dQw4w9WgXcQ', 'not a url', '',
  ])('AC-1: rejects %s', u => expect(videoIdFromUrl(u)).toBeNull());
  it('finds every link in a line', () =>
    expect(findVideoLinks(`- [A](https://youtu.be/${ID}) and https://www.youtube.com/shorts/sample_0021`).map(l => l.id)).toEqual([ID, 'sample_0021']));
  ```
- [ ] **Step 2: Run the tests and confirm they fail.** Run `npm test -- ids`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement both functions in `src/core/ids.ts`.**
  - Parse with `new URL(url, base)` inside `try`.
  - Allow only the hosts `youtube.com`, `www.youtube.com`, `m.youtube.com` and `youtu.be`, over `http:` or `https:`.
  - The ID must match `^[A-Za-z0-9_-]{11}$` exactly, so a 12th ID character rejects it.
  - `findVideoLinks` scans URL candidates with `/https?:\/\/[^\s<>()\]]+/g` and keeps the ones that give an ID.
- [ ] **Step 4: Run the tests and confirm they pass.** Run `npm test -- ids`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: video IDs from every YouTube link form (MD-4, AC-1)`.

### Task 4: Markdown parser and line status (MD-1 to MD-3, MD-5 to MD-8, §2.2, §2.3)

**Files:**
- Create `src/core/types.ts` (see Shared types), `src/core/parse.ts` and `fixtures/seen-videos.md`.
- Test: `test/parse.test.ts`.

**Interfaces:**
- Consumes `findVideoLinks` (Task 3).
- Produces `parseList(text: string): ParsedLine[]`, which returns every non-blank line that is not a heading and not inside a fenced block (§2.3).
- Produces `lineStatus(line: ParsedLine, rule: Rule, section: string): LineStatus`.

`fixtures/seen-videos.md` is the file shown in images 9 and 10, saved with LF line endings:

```markdown
# Seen videos

## Investing
- [x] [Qual livro vamos ler agora e Promoção da Ward](https://www.youtube.com/watch?v=sample_0002)
- [x] [Por que vender uma ação com lucro pode ser um erro](https://www.youtube.com/watch?v=sample_0005)
- [x] [Esse é o momento certo de comprar ações, segundo Philip Fisher](https://www.youtube.com/watch?v=sample_0006)
- [x] [Pare de escolher errado](https://www.youtube.com/watch?v=sample_0008)
- [ ] [Uma ação pode cair 50% e continuar cara. Entenda esse erro](https://www.youtube.com/watch?v=sample_0003)

## Other
- [x] [Resumo em um minuto](https://www.youtube.com/shorts/sample_0021)
- [x] [Aula ao vivo](https://www.youtube.com/live/sample_0022)
```

- [ ] **Step 1: Write the failing tests.**
  ```ts
  const md = readFileSync('fixtures/seen-videos.md', 'utf8');
  it('image 10: statuses with the section rule', () =>
    expect(parseList(md).map(l => lineStatus(l, 'section', 'Investing')))
      .toEqual(['seen', 'seen', 'seen', 'seen', 'seen', 'not-counted', 'not-counted']));
  it('image 9: statuses with the checked rule', () =>
    expect(parseList(md).map(l => lineStatus(l, 'checked', ''))).toEqual(['seen', 'seen', 'seen', 'seen', 'not-counted', 'seen', 'seen']));
  it('MD-1: CRLF and BOM give the same lines as LF', () =>
    expect(parseList('\uFEFF' + md.replace(/\n/g, '\r\n'))).toEqual(parseList(md)));
  it('MD-2: headings # to ######, closing hashes, sections end at any heading; fenced ``` and ~~~ blocks are ignored', ...);
  it('MD-3: markers - * +, any indentation, [X] counts as checked', ...);
  it('MD-5: titles', () => {
    expect(parseList('- [x] Great talk — https://youtu.be/sample_0001')[0].title).toBe('Great talk');
    expect(parseList('- [x] [A \\[b\\] [c]](https://youtu.be/sample_0001)')[0].title).toBe('A [b] [c]');
    expect(parseList('* https://youtu.be/sample_0001 | My title')[0].title).toBe('My title');
  });
  it('MD-6: a line without a valid link is no-link under every rule', ...);
  it('section names compare trimmed and case-insensitive', () =>
    expect(lineStatus(parseList(md)[0], 'section', '  investing ')).toBe('seen'));
  it('onlyVideo', () => {
    expect(parseList('- [x] [T](https://youtu.be/sample_0001)')[0].onlyVideo).toBe(true);
    expect(parseList('- [x] Title — https://youtu.be/sample_0001')[0].onlyVideo).toBe(true);
    expect(parseList('- [x] [T](https://youtu.be/sample_0001) great!')[0].onlyVideo).toBe(false);
    expect(parseList('- [T](https://youtu.be/sample_0001) [U](https://youtu.be/sample_0002)')[0].onlyVideo).toBe(false);
    expect(parseList('[T](https://youtu.be/sample_0001)')[0].onlyVideo).toBe(false); // not a list item
  });
  it('MD-8: never throws', () => {
    for (const t of ['[', '- [x] [a](', '](', '\r', '\u0000', '- [x] [' + '['.repeat(10000), '```\n- [x] https://youtu.be/sample_0001', '#'.repeat(7) + ' x'])
      expect(() => parseList(t)).not.toThrow();
  });
  ```
- [ ] **Step 2: Run the tests and confirm they fail.** Run `npm test -- parse`. Expected: FAIL.
- [ ] **Step 3: Implement `parseList` and `lineStatus` in `src/core/parse.ts`.**
  - Strip the BOM.
  - Split on `/\r?\n/`. A lone `\r` stays inside the line.
  - Headings match `^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$`.
  - Fences open and close on `^ {0,3}(```|~~~)`.
  - List items match `^(\s*)([-*+])\s+(?:\[( |x|X)\]\s+)?(.*)$`.
  - Read the Markdown link text with a small character scanner, not a regex. It handles `\[`, `\]`, `\\` and nested balanced brackets.
  - The rules for `lineStatus` are in §2.2.
- [ ] **Step 4: Run the tests and confirm they pass.** Run `npm test -- parse`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Markdown list parser and line status (MD-1–MD-8, §2.2, §2.3)`.

### Task 5: Matching, seen index and settings (DET-1 to DET-5, §9.3, AC-2, AC-3, AC-4, AC-7, SP-4)

**Files:**
- Create `src/core/match.ts` and `src/core/settings.ts`.
- Test: `test/match.test.ts` and `test/settings.test.ts`.

**Interfaces:**
- Consumes `parseList`, `lineStatus` and the Task 4 types.
- Produces `normalizeTitle(s: string): string`.
- Produces `buildIndex(lines: ParsedLine[], rule: Rule, section: string, overrides: Record<string, boolean> = {}): SeenIndex`.
- Produces `seenCount(index: SeenIndex): number`, the unique seen IDs with overrides applied. The popup and the settings page both use it.
- Produces `decide(index: SeenIndex, card: Video, opts: { matchLink: boolean; matchTitle: boolean }): Verdict`, the one matching function. The page and the Detection test both use it (SD-3).
- Produces `DEFAULTS: Settings`, with the §9.3 values exactly.
- Produces `withDefaults(stored: unknown): Settings`. It deep-merges `places`, drops unknown keys and sets `schemaVersion: 1`.
- Produces `setDetection(cur: { matchLink: boolean; matchTitle: boolean }, which: 'matchLink' | 'matchTitle', on: boolean): { matchLink: boolean; matchTitle: boolean }`.

`decide` checks these in order:
1. If `card.id` has an override, use it (`by: 'override'`).
2. If `matchLink` is on and the ID is in `ids`, the link decides (`by: 'link'`), even when it is `false` (DET-4).
3. If `matchTitle` is on, the normalized title is not empty and `titles.get` returns `true`, the card is seen (`by: 'title'`).
4. Otherwise the card is not seen (`by: null`).

- [ ] **Step 1: Write the failing tests.**
  ```ts
  it('AC-3', () => {
    expect(normalizeTitle('PARE de escolher errado!')).toBe(normalizeTitle('Pare de escolher errado'));
    expect(normalizeTitle('Pare de escolher')).not.toBe(normalizeTitle('Pare de escolher errado'));
  });
  it('DET-2: accents, case and punctuation runs', () => expect(normalizeTitle('  Ação — é ÓTIMA!!  ')).toBe('acao e otima'));
  it.each([['checked', '', 6], ['any', '', 7], ['section', 'Investing', 5]] as const)('AC-2: %s %s → %i', (r, s, n) =>
    expect(seenCount(buildIndex(parseList(md), r, s))).toBe(n));
  it('AC-4: an ID in the file as [ ] is not marked even when its title matches a seen video', () => {
    const idx = buildIndex(parseList('- [ ] [Same](https://youtu.be/sample_0001)\n- [x] [Same](https://youtu.be/sample_0002)'), 'checked', '');
    expect(decide(idx, { id: 'sample_0001', title: 'Same' }, both)).toEqual({ seen: false, by: 'link' });
  });
  it('DET-4: an ID not in the file falls back to the title', ...);         // { seen: true, by: 'title' }
  it('DET-1: link matching is case-sensitive', ...);                         // 'SAMPLE_0002' is not 'sample_0002'
  it('DET-2: an empty normalized title never matches', ...);                // card '!!!' vs a file title '???'
  it('DET-3: with matchLink off, the title decides even for an ID in the file', ...);
  it('WR-8: an override wins over the file', ...);
  it('SP-4: 100 decisions against a 5,000-line list take under 16 ms', () => {
    const text = Array.from({ length: 5000 }, (_, i) => `- [x] [Video ${i}](https://youtu.be/${String(i).padStart(11, 'x')})`).join('\n');
    const idx = buildIndex(parseList(text), 'checked', '');
    const t0 = performance.now();
    for (let i = 0; i < 100; i++) decide(idx, { id: String(i * 37).padStart(11, 'y'), title: `Video ${i * 41}` }, both);
    expect(performance.now() - t0).toBeLessThan(16);
  });
  // settings.test.ts
  it('DEFAULTS equal §9.3', ...);   // every field, places.shorts false, the rest true
  it('withDefaults fills missing keys and keeps the given ones', () => expect(withDefaults({ places: { shorts: true } }).places.home).toBe(true));
  it('AC-7: turning off the last active detection option turns the other on', () =>
    expect(setDetection({ matchLink: true, matchTitle: false }, 'matchLink', false)).toEqual({ matchLink: false, matchTitle: true }));
  ```
- [ ] **Step 2: Run the tests and confirm they fail.**
- [ ] **Step 3: Implement the functions.**
  - `normalizeTitle`: `s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()`.
  - `buildIndex` ORs each line's counted flag into `ids` and `titles` (MD-7). Only lines with a valid link enter `titles`.
- [ ] **Step 4: Run the tests and confirm they pass.**
- [ ] **Step 5: Commit** `feat: matching by link ID and title, seen index, settings defaults (DET-1–DET-5, AC-2–AC-4, AC-7)`.

### Task 6: Line edits that preserve bytes, and undo (WR-1 to WR-5, WR-7, AC-5, AC-6)

**Files:**
- Create `src/core/lines.ts` and `src/core/edit.ts`.
- Test: `test/edit.test.ts`.

**Interfaces:**
- Consumes `parseList`, `normalizeTitle`, `findVideoLinks` and the types.
- Produces `splitText(text: string): Doc`, `joinText(doc: Doc): string` and `dominantEol(doc: Doc): '\n' | '\r\n'`, where `Doc = { bom: string; lines: { text: string; eol: string }[] }`. Each line keeps its own EOL, and the last line has `eol: ''` when the file has no final newline.
- Produces `formatLine(v: { id: string; title: string }): string`. It returns `` `- [x] [${title}](https://www.youtube.com/watch?v=${id})` ``. The title has `\`, `[` and `]` escaped with a backslash, and each line break replaced by one space.
- Produces `planMark(text: string, v: Video & { id: string }, ctx: Ctx): Patch[]`.
- Produces `planUnmark(text: string, v: Video, ctx: Ctx): Patch[] | { error: 'other-text' }`.
- Produces `applyPatches(text: string, patches: Patch[]): string | null`.
- Produces `invert(patches: Patch[]): Patch[]`.
- Produces `editText(text: string, action: EditAction): EditResult`, the only entry point the offscreen document and the service worker call. It returns `{ error: 'conflict' }` when `applyPatches` gives `null`.

How patches behave (the signatures do not decide this):
- `at` is the line index in the text the patch applies to, after the patches before it.
- `replace` and `delete` target line `at` when its text equals `from` or `line`. Otherwise they target the nearest line with exactly that text. If there is none, `applyPatches` returns `null`.
- `insert` clamps `at` to `[0, lines.length]`. The new line gets `dominantEol`, which is the first EOL in the file, or `\n` when there is none.
- Inserting after a last line whose `eol` is `''` gives that line `dominantEol`, and the new line gets `''`. This keeps "no final newline".
- Deleting a line with `eol: ''` sets the new last line's `eol` to `''`.
- `invert` reverses the order of the patches. It swaps `replace` from and to, and swaps `delete` with `insert`.

What `planMark` does (WR-1 to WR-3):

| Rule | ID already in the file | Patch |
|---|---|---|
| `checked` | first checkbox item with the ID is `[ ]` | `replace` that `[ ]` with `[x]` (WR-3) |
| `checked` | already `[x]` | none |
| `any` | yes | none |
| `section` | yes, inside the section | none |
| any rule | no, or `section` with the ID outside the section | `insert` `formatLine` at the end of the file, or at the end of the section for `section` (WR-2) |
| `section` | the section heading is missing | `insert` `## {section}` at the end of the file, then the line after it |

What `planUnmark` does (WR-4):
- The target lines are the lines with `v.id`.
- If no line has the ID, the targets are the counted lines whose normalized title equals the card's title. This is the title-only case.
- With `checked`, each checked target is replaced with `[ ]`.
- With `any` or `section`, each counted target is deleted when `onlyVideo` is true. If any counted target is not `onlyVideo`, the result is `{ error: 'other-text' }` and nothing changes.

- [ ] **Step 1: Write the failing tests.**
  ```ts
  const base = ['# Seen videos', '', '- [x] [A](https://youtu.be/sample_0001)', '- [ ] [B](https://youtu.be/sample_0002)'];
  const variants = ['\n', '\r\n'].flatMap(eol => ['', '\uFEFF'].flatMap(bom => [true, false].map(fin => ({ eol, bom, fin }))));
  const make = ({ eol, bom, fin }) => bom + base.join(eol) + (fin ? eol : '');
  const ctx = { rule: 'checked', section: '' } as const;
  it.each(variants)('AC-5: mark then undo keeps every byte %o', v => {
    const t = make(v); const r = editText(t, { kind: 'mark', video: { id: 'sample_0099', title: 'Novo' }, ctx }) as any;
    expect(r.text).toBe(t.replace(/(\r?\n)?$/, m => (v.fin ? '' : v.eol)) + '- [x] [Novo](https://www.youtube.com/watch?v=sample_0099)' + (v.fin ? v.eol : ''));
    expect(applyPatches(r.text, invert(r.patches))).toBe(t);
  });
  it.each(variants)('AC-5: unmark then undo keeps every byte %o', ...);   // [x]→[ ] on sample_0001, then back
  it('mixed EOLs keep their own EOL per line', ...);
  it('an empty file gets one line and no added final newline', () => expect((editText('', markNew) as any).text).toBe('- [x] [Novo](https://www.youtube.com/watch?v=sample_0099)'));
  it('WR-3: an ID present as [ ] is flipped, no new line', ...);
  it('WR-2: the section rule inserts at the end of the section; a missing section is created at the end', ...);
  it('WR-4: any/section delete a list item holding only that video', ...);
  it('WR-4: a line with other text gives other-text and leaves the text unchanged', ...);
  it('WR-4: a title-only match edits the line whose title matched', ...);
  it('WR-7: undo after a later change elsewhere reverses only its own line', ...);
  it('undo whose line is gone → conflict', () => expect(editText('x', { kind: 'patches', patches: [{ op: 'delete', at: 0, line: 'gone' }] })).toEqual({ error: 'conflict' }));
  it.each(['a [b] c\\d', 'Ação 🎬', '日本語のタイトル', 'Line\nbreak'])('AC-6: %s survives write then read', title =>
    expect(parseList((editText('', { kind: 'mark', video: { id: 'sample_0001', title }, ctx }) as any).text)[0].title).toBe(title.replace(/\r?\n/g, ' ')));
  ```
- [ ] **Step 2: Run the tests and confirm they fail.**
- [ ] **Step 3: Implement `lines.ts` and `edit.ts`** with the signatures and tables above.
- [ ] **Step 4: Run the tests and confirm they pass.**
- [ ] **Step 5: Commit** `feat: byte-preserving line edits with undo patches (WR-1–WR-5, WR-7, AC-5, AC-6)`.

---

## Phase 2: Content script with pasted text as the source (spec §12 step 3)

### Task 7: Find and read YouTube cards, and decide where to mark (YT-4, YT-5, DET-6, §3.2, WH-1, WH-2, AC-8)

**Files:**
- Create `src/content/selectors.ts`, `src/content/cards.ts` and `src/core/place.ts`.
- Test: `test/cards.test.ts` (`// @vitest-environment happy-dom`) and `test/place.test.ts`.

**Interfaces:**
- Consumes `videoIdFromUrl` and the Task 1 report.
- Produces these constants in `selectors.ts`, with values from the report: `CARDS: readonly string[]`, `TITLE`, `LINK`, `THUMB_IMG`, `THUMB_BOX`, `MENU`, `MEMBERS`, `SHORTS`, `PANEL_ITEM`, `AD`, `COLLECTION`, `COMPACT`. `COMPACT` covers sidebar and Shorts cards, where the button goes over the thumbnail (BT-4).
- Produces `findCards(root: ParentNode): Element[]`, which returns only the outermost matches (YT-5).
- Produces `readCard(card: Element): CardInfo | null`, with:
  ```ts
  CardInfo = {
    id: string; title: string; shorts: boolean; members: boolean; panel: boolean; compact: boolean;
    titleEl: Element | null; thumb: Element | null;
  }
  ```
  - It returns `null` for ads, mixes (`list` starting with `RD`, or `start_radio=1`), collection or playlist cards, channels, and cards without a video link (DET-6).
  - The title is the trimmed `textContent` of `TITLE`.
- Produces `placeFor(pathname: string, card: { shorts: boolean; members: boolean; panel: boolean }): Place | null`. It checks in this order:
  1. a members-only card → `members`;
  2. a Shorts card → `shorts` (WH-1; D-13 decides members before Shorts);
  3. `/` → `home`;
  4. `/feed/subscriptions` → `subscriptions`;
  5. a path matching `^/(@[^/]+|channel/|c/|user/)` → `channel`;
  6. `/results` → `search`;
  7. `/playlist` → `playlists`;
  8. `/watch` → `playlists` for a panel item, otherwise `recommended`;
  9. any other path → `null`, never marked (D-12).

- [ ] **Step 1: Write the failing tests.**
  ```ts
  it.each([
    ['/', {}, 'home'], ['/feed/subscriptions', {}, 'subscriptions'], ['/@chan/videos', {}, 'channel'], ['/channel/UC1/live', {}, 'channel'],
    ['/c/x', {}, 'channel'], ['/user/x', {}, 'channel'], ['/results', {}, 'search'], ['/watch', {}, 'recommended'],
    ['/watch', { panel: true }, 'playlists'], ['/playlist', {}, 'playlists'], ['/@chan', { members: true }, 'members'],
    ['/', { shorts: true }, 'shorts'], ['/', { shorts: true, members: true }, 'members'], ['/feed/history', {}, null],
  ])('placeFor(%s, %o) = %s', (p, c, want) => expect(placeFor(p, { shorts: false, members: false, panel: false, ...c })).toBe(want));
  // cards.test.ts: for each fixtures/youtube/*.html → document.body.innerHTML = sample
  it('AC-8: finds older and newer cards; a newer card nested in an older one counts once', ...);  // counts from the spike report
  it('DET-6: ads, mixes, playlists and cards without a video link read as null', ...);
  it('WH-2: the members-only card has members true, found without its text', ...);              // also with the PT-language sample
  it('reads an 11-character id and a non-empty title for every regular card', ...);
  ```
- [ ] **Step 2: Run the tests and confirm they fail.**
- [ ] **Step 3: Implement `selectors.ts`, `cards.ts` and `place.ts`.**
  - `findCards` uses `root.querySelectorAll(CARDS.join(','))` and skips each element whose `parentElement?.closest(CARDS.join(','))` is set.
  - If the spike found no reliable members-only signal, `MEMBERS` is `''`, `members` is always `false`, and §16 says so (WH-2).
- [ ] **Step 4: Run the tests and confirm they pass.**
- [ ] **Step 5: Commit** `feat: YouTube card discovery and places (YT-4, YT-5, DET-6, §3.2, WH-1, WH-2, AC-8)`.

### Task 8: Marks on the page (§4.1, PG-1 to PG-6, YT-1 to YT-3, YT-6, SP-3, SP-5, AC-9, AC-10)

**Files:**
- Create the shared helpers: `src/shared/storage.ts` and `src/shared/i18n.ts`.
- Create the page code: `src/content/styles.ts`, `src/content/badge.ts`, `src/content/marks.ts`, and `src/content/index.ts` (replacing the stub).
- Test: `test/marks.test.ts` (happy-dom) and `test/build.test.ts`.

**Interfaces:**
- Consumes `findCards`, `readCard`, `placeFor`, `buildIndex`, `parseList`, `decide`, `withDefaults` and `DEFAULTS`.
- Produces these in `storage.ts`:
  - `loadState(): Promise<State>`, where `State = { settings: Settings; cache: Cache; overrides: Record<string, boolean> }`;
  - `saveSettings(patch: Partial<Settings>): Promise<void>`;
  - `onState(cb: (s: State) => void): () => void`, which listens to `storage.onChanged` and returns an unsubscribe function;
  - `listText(s: Settings, c: Cache): string`, which returns `s.text` when `source === 'text'` and `c.text` otherwise;
  - `EMPTY_CACHE: Cache`, which is `{ text: '', name: '', readAt: 0, state: 'none' }`.
- Produces these in `i18n.ts`:
  - `t(key: string, ...subs: (string | number)[]): string`, a thin wrapper over `chrome.i18n.getMessage`;
  - `localize(root: ParentNode): void`, which fills `[data-i18n]` (textContent), `[data-i18n-label]` (`aria-label`) and `[data-i18n-placeholder]`.
- Produces `pageCss(): string` in `styles.ts`. It uses only attribute selectors:
  - `html[data-wm-mode="dim"] [data-wm="seen"] :is(THUMB_IMG)` gets `filter: grayscale(1); opacity: var(--wm-dim)`. Only the image is dimmed: the badge is a sibling, and the progress bar is untouched (PG-1, PG-4).
  - `html[data-wm-mode="dim"] [data-wm="seen"] :is(TITLE)` gets `color: #5C6150`. With YouTube's dark theme it gets the same dimming (§11, [Proposed]).
  - `html[data-wm-mode="hide"] [data-wm="seen"]` gets `display: none !important` (PG-2).
  - Each badge-only rule is gated by `data-wm-mode`.
  - It also holds the `@font-face` rules for the bundled fonts, with URLs from `chrome.runtime.getURL`.
- Produces `renderBadge(host: HTMLElement, s: Settings, small: boolean): void` in `badge.ts`. It is used for the page and for the Appearance preview (Task 14).
  - It fills an open shadow root on `<watchmark-badge>` with a check icon and `s.badgeText`. When the text is empty, it shows only the icon, with the accessible name "Seen" (SA-3).
  - The background is `s.badgeColor` and the text is `#15180E`.
  - The badge sits `12px` from corner `s.badgeCorner`, at `16px/800`, with padding `7px 13px 7px 10px` and radius `9px`. `small` scales it to 75%.
  - The host has `pointer-events: none` (PG-3).
- Produces `createMarker(doc: Document): Marker` in `marks.ts`:
  - `Marker = { evaluate(card: Element, ctx: PageCtx): CardResult | null; clearAll(): void }`;
  - `PageCtx = { index: SeenIndex; settings: Settings; pathname: string; version: number }`;
  - `CardResult = { id: string; seen: boolean }`.
  - A `WeakMap<Element, string>` keeps `` `${version}\n${id}\n${title}` ``. When the key changes, `evaluate` clears the old mark first (YT-2).
  - A seen card gets `data-wm="seen"`, and one badge inside `info.thumb` unless the mode is `hide`. The badge is `small` when `info.compact` is true, as on the sidebar (§8.2).
  - A card in a disabled place, or with `readCard() === null`, is cleared and returns `null`.
- Produces `start(): void` in `index.ts`:
  - It calls `loadState`, sets `<html data-wm-mode>` and `style="--wm-dim:${1 - dimStrength / 100}"`, injects `<style id="watchmark-style">`, does a full pass, and sends `{ type: 'hello' }` (Task 9).
  - It uses one `MutationObserver` on `document.body` with `{ childList: true, subtree: true, attributes: true, attributeFilter: ['href'] }` (YT-1).
  - A second observer watches each evaluated title element with `{ characterData: true, childList: true, subtree: true }` (YT-2).
  - Dirty cards are collected with `closest(CARDS)` and evaluated in one `requestAnimationFrame`.
  - It runs a full pass on `yt-navigate-finish` (YT-3).
  - It ignores mutation records whose nodes are its own (`watchmark-*` tags or `#watchmark-style`, YT-6).
  - `onState` increments `version`, rebuilds the index and runs a full pass (PG-5). When `enabled` is false it calls `teardown()` (PG-6).
  - Every callback first checks `chrome.runtime?.id`. When it is missing, the script calls `teardown()`, disconnects both observers and makes no further chrome calls (SP-5).
  - After each pass it sends `{ type: 'count', seen, total }`, counting unique IDs among the evaluated cards, but only when the numbers changed.
  - Every `chrome.runtime.sendMessage` call from the content script ends with `.catch(() => {})`. The worker may not handle a message yet (`count` before Task 12), or may be restarting.
- Produces `teardown(): void`. It removes every `data-wm`, every `watchmark-*` element, the style element and the `<html>` attributes.

- [ ] **Step 1: Write the failing tests.** They use a fake `chrome` (`storage.local.get`, `onChanged`, `runtime.id`, `runtime.sendMessage`, `i18n.getMessage` reading `messages.json`) and the Task 1 samples.
  ```ts
  it('dim: a seen card gets data-wm=seen, one badge "Seen", html data-wm-mode=dim and --wm-dim 0.38', ...);
  it('badge mode: badge shown, html data-wm-mode=badge', ...);
  it('hide: data-wm-mode=hide; the card stays in the DOM (PG-2) and still counts', ...);
  it('PG-3/SP-3: the badge host has pointer-events none and its content is in a shadow root', ...);
  it('AC-9: href changes to another video → old mark gone, new video evaluated', ...);
  it('AC-9 (Review Focus 1): href changes, then the title changes in a later mutation → mark matches the final card', ...);
  it('YT-2: the title changes with the href unchanged → re-evaluated', ...);
  it('AC-10: enabled false restores the page: no data-wm, no watchmark-* nodes, no style, no html attributes', ...);
  it('YT-6: inserting our own badge schedules no extra pass', ...);  // spy evaluate count
  it('PG-5: a settings change in storage re-marks without reload', ...);
  it('SP-5: with runtime.id gone, the next mutation tears down and throws nothing', ...);
  it('places: a card on a disabled place is not marked', ...);
  // build.test.ts
  it('D-02: dist/content.js is a classic script', () => {  // beforeAll: execSync('npx vite build -c vite.content.config.ts --outDir <tmp>')
    expect(src).not.toMatch(/^\s*(import|export)\s/m);
  });
  ```
- [ ] **Step 2: Run the tests and confirm they fail.**
- [ ] **Step 3: Implement** the modules above.
- [ ] **Step 4: Run the tests, then check in Chrome.**
  - Run `npm test` and `npm run build`. Expected: PASS.
  - Manual check:
    - In the service worker console, run `chrome.storage.local.set({ settings: { ...defaults, source: 'text', text: '- [x] [T](https://www.youtube.com/watch?v=<a real ID on your Home>)' } })`.
    - Expected: that card is dimmed with "Seen", and Hide or Badge only switch live.
- [ ] **Step 5: Commit** `feat: mark seen videos on YouTube in three modes (§4.1, PG-1–PG-6, YT-1–YT-6, AC-9, AC-10)`.

---

## Phase 3: Local file (spec §12 step 4)

### Task 9: Reading the local file, permission states and automatic reread (FA-2 to FA-4, FA-6, FA-7, SF-5)

**Files:**
- Create the shared file helpers: `src/shared/handle.ts` and `src/shared/file-errors.ts`.
- Create the offscreen code: `src/offscreen/file.ts` and `src/offscreen/offscreen.ts` (replacing the stub).
- Create the worker code: `src/background/offscreen.ts` and `src/background/source.ts`, and modify `src/background/index.ts`.
- Modify `src/content/index.ts`, which sends `hello`.
- Test: `test/file.test.ts`, `test/offscreen.test.ts` and `test/source.test.ts`.

**Interfaces:**
- Consumes `editText`, the `storage.ts` helpers, `DEFAULTS` and `EMPTY_CACHE`.
- Produces these in `handle.ts`: `loadHandle(): Promise<FileSystemFileHandle | null>`, `storeHandle(h: FileSystemFileHandle): Promise<void>` and `forgetHandle(): Promise<void>`. They use IndexedDB `watchmark` v1, store `handles`, key `file` (FA-2).
- Produces `fileState(e: unknown): FileState` in `file-errors.ts`:
  - `NotFoundError` → `missing`;
  - `NotReadableError`, `NoModificationAllowedError` or `InvalidStateError` → `locked`;
  - `NotAllowedError` or `SecurityError` → `expired`;
  - anything else → `error`.
  - Callers handle `AbortError` from a cancelled picker: it changes nothing (FA-7).
- Produces these in `offscreen/file.ts`:
  - `readFile(h: FileSystemFileHandle, mode: 'read' | 'readwrite'): Promise<{ text: string; name: string } | { state: FileState }>`. It always calls `queryPermission({ mode })` first. A result other than `granted` gives `{ state: 'expired' }`, and it never calls `requestPermission` (FA-4).
  - `editFile(h: FileSystemFileHandle, action: EditAction): Promise<{ text: string; name: string; patches: Patch[] } | { state: FileState } | { error: 'other-text' | 'conflict' }>`. It runs `queryPermission('readwrite')`, reads fresh text right before writing (WR-5), calls `editText`, then writes with `createWritable()`, `write` and `close`.
- Produces the offscreen message protocol: `{ target: 'offscreen', type: 'read' | 'edit', action? }`, answered through `sendResponse` (the listener returns `true`).
- Produces `ensureOffscreen(): Promise<void>` in `background/offscreen.ts`:
  - it keeps one shared promise and resets it on failure;
  - it checks `chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })` first;
  - it creates the document with `{ url: 'src/offscreen/offscreen.html', reasons: ['BLOBS'], justification: 'Read and write the seen-videos Markdown file the user chose.' }` (FA-3).
- Produces `reread(): Promise<Cache>` in `background/source.ts`:
  - `file`: asks the offscreen document to read, then saves `{ text, name, readAt: Date.now(), state: 'ok' }` to `cache`.
  - On a `{ state }` answer, it keeps the old `text` and `name` and saves the new `state`, so marks keep working (FA-4, PO-7).
  - `url`: implemented in Task 16. Until then it returns the cache unchanged.
  - `text`: does nothing.
- Produces these handlers in `background/index.ts`:
  - `onInstalled` writes `DEFAULTS` when `settings` is missing (schema v1).
  - `hello`: when `autoReload` is on, calls `reread()` and creates the alarm `reread` with `periodInMinutes: 5`.
  - The `reread` message calls `reread()`.
  - `alarms.onAlarm('reread')`: if `chrome.tabs.query({ url: 'https://www.youtube.com/*' })` is empty or `autoReload` is off, it clears the alarm. Otherwise it calls `reread()` (SF-5).

- [ ] **Step 1: Write the failing tests.** They use fake handles, like marknow's `vault.test.ts`, and a fake `chrome`.
  ```ts
  it.each([['NotFoundError', 'missing'], ['NotReadableError', 'locked'], ['NoModificationAllowedError', 'locked'],
           ['NotAllowedError', 'expired'], ['SecurityError', 'expired'], ['TypeError', 'error']])('fileState(%s) = %s', ...);
  it('FA-4: permission "prompt" → { state: expired } and requestPermission is never called', ...);
  it('FA-7: getFile throwing NotFoundError → { state: missing }', ...);
  it('WR-5/AC-13: editFile reads the text again right before writing and keeps an outside change', ...);
  it('FA-3: two ensureOffscreen calls at once create the document once; an existing one is reused', ...);
  it('FA-4: reread with an expired file keeps the cached text and sets state expired', ...);
  it('SF-5: the alarm clears itself when no YouTube tab is open', ...);
  ```
- [ ] **Step 2: Run the tests and confirm they fail.**
- [ ] **Step 3: Implement** the modules above.
- [ ] **Step 4: Run the tests and confirm they pass.** Then check in Chrome: with a handle stored by the spike's options page, or by Task 13 later, opening YouTube reads the file.
- [ ] **Step 5: Commit** `feat: read the local MD file through an offscreen document, with access states and auto reread (FA-2–FA-4, FA-6, FA-7, SF-5)`.

---

## Phase 4: Mark button, writing, toast and undo (spec §12 step 5)

### Task 10: Writes through one queue, to a file, pasted text or local overrides, with undo (WR-1 to WR-9, TS-3, AC-12)

**Files:**
- Create `src/shared/messages.ts`, `src/background/queue.ts` and `src/background/mark.ts`.
- Modify `src/background/index.ts`.
- Test: `test/queue.test.ts` and `test/mark.test.ts`.

**Interfaces:**
- Consumes `editText`, `invert`, `loadState`, `ensureOffscreen` and the offscreen `edit` message.
- Produces these message types in `messages.ts`:
  ```ts
  type Msg =
    | { type: 'hello' }
    | { type: 'count'; seen: number; total: number }
    | { type: 'mark'; video: { id: string; title: string }; seen: boolean }
    | { type: 'undo'; undo: UndoToken }
    | { type: 'reread' };
  type UndoToken =
    | { where: 'file' | 'text'; patches: Patch[] }
    | { where: 'local'; id: string; before: boolean | null };
  type MarkResult =
    | { ok: true; message: string; subs: string[]; undo: UndoToken }  // message: a key from messages.json
    | { ok: false; message: string; subs: string[] };
  ```
- Produces `serial(): <T>(job: () => Promise<T>) => Promise<T>` in `queue.ts`. Jobs run one at a time, in call order, and a failed job does not block the next one.
- Produces these in `mark.ts`:
  - `handleMark(req: { video: { id: string; title: string }; seen: boolean }, deps: MarkDeps): Promise<MarkResult>`;
  - `handleUndo(token: UndoToken, deps: MarkDeps): Promise<MarkResult>`;
  - `MarkDeps = { load(): Promise<State>; editFile(a: EditAction): Promise<…as editFile…>; saveSettings(p: Partial<Settings>): Promise<void>; saveOverrides(o: Record<string, boolean>): Promise<void>; saveCache(c: Cache): Promise<void> }`.
  - In `index.ts`, every `mark` and `undo` goes through one `serial()` (WR-6).
- After a successful file write, the new text goes to `cache`, so every tab updates through `onChanged`.

Where a mark is written:

| Source | `writeOnMark` | File state | Writes to | Message keys |
|---|---|---|---|---|
| `file` | on | `ok` | file, via offscreen | `toastAdded` / `toastRemoved` ($FILE$ = cache.name) |
| `file` | on | not `ok` | nothing; the card is restored (TS-3) | `errExpired`, `errMissing`, `errLocked`, `errGeneric` |
| `file` | off | any | `overrides` (WR-8) | `toastLocalMarked` / `toastLocalUnmarked` |
| `url` | any | any | `overrides` (WR-8) | same as above |
| `text` | on | any | `settings.text` (WR-9) | `toastAdded` / `toastRemoved` ($FILE$ = `pastedTextName`) |
| `text` | off | any | `overrides` | `toastLocalMarked` / `toastLocalUnmarked` |

Any `other-text` result gives `toastOtherText`. An undo that gives `conflict` gives `errUndo`.

These messages go into `messages.json`:
- From the spec, verbatim:
  - `toastAdded`: "Added to $FILE$"
  - `toastRemoved`: "Removed from $FILE$"
  - `toastLocalMarked`: "Marked in Watchmark only"
  - `toastLocalUnmarked`: "Unmarked in Watchmark only"
  - `toastOtherText`: "This line has other text. Edit it in the file."
- New copy, listed in §16 for the owner to confirm:
  - `pastedTextName`: "your pasted list"
  - `errExpired`: "Chrome no longer allows access to $FILE$. Open Watchmark to allow it."
  - `errMissing`: "$FILE$ was moved or deleted."
  - `errLocked`: "$FILE$ is in use by another app. Try again."
  - `errGeneric`: "Couldn't write to $FILE$."
  - `errUndo`: "Couldn't undo: that line changed in the file."

- [ ] **Step 1: Write the failing tests.** They use an in-memory fake file behind `deps.editFile`.
  ```ts
  it('serial: one at a time, in order; a failure does not block the next', ...);
  it('AC-12 (Review Focus 3): 10 marks started at once → 10 lines, each ID once', ...);
  it('the same video marked twice at once → one line', ...);
  it.each(routingRows)('WR-8/WR-9 routing: %o', ...);  // the table above, row by row
  it('TS-3: an expired file → ok false with errExpired, file untouched', ...);
  it('WR-7: undo of a file mark applies the inverted patches', ...);
  it('undo of a local mark restores the previous override, or removes the key when there was none', ...);
  it('undo conflict → errUndo', ...);
  ```
- [ ] **Step 2: Run the tests and confirm they fail.**
- [ ] **Step 3: Implement** the modules above.
- [ ] **Step 4: Run the tests and confirm they pass.**
- [ ] **Step 5: Commit** `feat: queued writes to file, pasted text or local overrides, with undo (WR-1–WR-9, AC-12)`.

### Task 11: Mark button and toast on the page (BT-1 to BT-4, TS-1 to TS-3)

**Files:**
- Create `src/content/button.ts` and `src/content/toast.ts`.
- Modify `src/content/marks.ts` and `src/content/index.ts`.
- Test: `test/button.test.ts` and `test/toast.test.ts` (happy-dom).

**Interfaces:**
- Consumes `CardInfo`, `Marker`, the `mark` and `undo` messages, `MarkResult` and `t`.
- Produces `ensureButton(card: Element, info: CardInfo, pressed: boolean, onToggle: () => void): void` and `removeButton(card: Element): void`.
  - The host is `<watchmark-button>` with an open shadow root holding a real `<button type="button" aria-pressed>`.
  - Its `aria-label` comes from `btnMark` ("Mark as seen") or `btnUnmark` ("Remove from seen list") (BT-2).
  - Normal cards: a 44 × 44 button placed after the title block, never over `MENU` (BT-1, BT-4).
  - `info.compact` cards: a 32 px button over the thumbnail, visible on `:hover` and `:focus-within` of the card ([Proposed] BT-4).
  - Colors on YouTube's light theme: border `#D8DACF`, inactive check `#85896F`. Pressed uses `--lime-soft`. On YouTube's dark theme: border `#6E7657`, check `#F4F7EA`, transparent background ([Proposed], §11).
  - `click`, `mousedown`, `pointerdown` and `touchstart` call `preventDefault()` and `stopPropagation()` (BT-3).
- Produces `showToast(o: { text: string; undoLabel?: string; onUndo?: () => void }): void` and `hideToast(): void`.
  - There is one `<watchmark-toast>` on `document.body`, at the bottom left, with `role="status"` (TS-1).
  - A new toast replaces the old one.
  - It closes after 6000 ms. The timer pauses on `mouseenter` and `focusin` and resumes on leave ([Proposed] TS-2).
  - `undoLabel` comes from the key `toastUndo` ("Undo").
- The click flow in `index.ts`:
  1. Flip the card's mark at once with an in-memory pending override (TS-3).
  2. Send `{ type: 'mark' }`.
  3. If the result is `ok: false`, revert the card and show `t(message, ...subs)`.
  4. If the result is `ok: true`, show the toast with Undo. Undo sends `{ type: 'undo', undo }` and shows the result.

- [ ] **Step 1: Write the failing tests.**
  ```ts
  it('BT-2: a real button with aria-pressed and the right label, both states', ...);
  it('BT-3: a click on the button does not reach listeners on the card or the link', ...);
  it('BT-4: compact cards get the 32 px thumbnail button; normal cards keep MENU uncovered (button inserted before MENU)', ...);
  it('TS-1: role=status, text, Undo button', ...);
  it('TS-2: closes at 6000 ms; hover pauses; a new toast replaces the old one', ...);  // vi.useFakeTimers()
  it('TS-3: ok:false reverts the card and shows the error', ...);
  ```
- [ ] **Step 2: Run the tests and confirm they fail.**
- [ ] **Step 3: Implement** the modules above.
- [ ] **Step 4: Run the tests, then check in Chrome.** Run `npm test` and `npm run build`. Manual check: mark and unmark a card on Home and in the sidebar, then click Undo. Expected: the file and the card stay in sync.
- [ ] **Step 5: Commit** `feat: mark button and toast with undo (BT-1–BT-4, TS-1–TS-3)`.

---

## Phase 5: Popup, then settings (spec §12 step 6)

### Task 12: Popup and toolbar badge (PO-1 to PO-9, FA-5)

**Files:**
- Create `src/popup/view.ts` and `src/background/badge.ts`.
- Replace the stubs `src/popup/popup.html` and `src/popup/popup.ts`.
- Modify `src/background/index.ts`.
- Test: `test/popup.test.ts`.

**Interfaces:**
- Consumes `loadState`, `onState`, `saveSettings`, `loadHandle`, `seenCount`, `t`, `localize` and the `count` and `reread` messages.
- Produces `popupView(i: { settings: Settings; cache: Cache; hasHandle: boolean; onYouTube: boolean }): 'first-use' | 'off' | 'expired' | 'not-youtube' | 'connected'`. It checks in this order:
  1. `first-use`: source `file` without a handle, or source `url` with an empty `url`;
  2. `off`: `!enabled`;
  3. `expired`: source `file` and `cache.state === 'expired'`;
  4. `not-youtube` (PO-8);
  5. `connected`.
- Produces `countText(view, count?: { seen: number; total: number }): { big: string; rest: string } | null`. It returns `null` unless the view is `connected` (PO-5). It uses the key `popupCount` with $TOTAL$: "of $TOTAL$ videos on this page already seen".
- Produces `readAgo(readAt: number, now: number): string`. The key is chosen by elapsed time:
  - under 60 s: `readJustNow` ("read just now");
  - under 60 min: `readMinAgo` ("read $N$ min ago");
  - under 24 h: `readHoursAgo` ("read $N$ h ago");
  - otherwise: `readDaysAgo` ("read $N$ d ago").
- Produces `onCount(tabId: number, seen: number, total: number, enabled: boolean): Promise<void>` in `background/badge.ts`.
  - It sets the badge text to `String(seen)`, or `''` when `seen === 0` or marking is off (PO-9).
  - Badge background `#C8F04A`, text color `#15180E`.
  - It stores `counts[tabId]` in `chrome.storage.session` and deletes it on `tabs.onRemoved`.
- Popup wiring:
  - The active tab comes from `chrome.tabs.query({ active: true, currentWindow: true })`. `onYouTube` is `tab.url?.startsWith('https://www.youtube.com/')`. The `url` field is visible thanks to the host permission.
  - The count comes from `storage.session` `counts[tab.id]`, and it updates live through `storage.session.onChanged` (PO-1).
  - The switch saves `enabled` (PO-2), and the mode control saves `mode` (PO-3).
  - The reread button sends `reread` (PO-4). The file row shows `cache.name`, `seenCount` and `readAgo`.
  - **Open settings** calls `chrome.runtime.openOptionsPage()`.
  - **Choose MD file** and **Use another file** open `chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html#file') })`.
  - **Create a new file** opens `…options.html?create=1#file` (PO-6).
  - **Allow access** calls `loadHandle()`, then `requestPermission({ mode: writeOnMark ? 'readwrite' : 'read' })` inside the click.
    - If granted, it sends `reread`.
    - Otherwise, or when the call throws, it opens `…options.html?allow=1#file` (FA-5, PO-7).
- Layout: 360 px wide. Use the fonts and sizes of §8.2 (count 76/800, state title 34/800, body 15) and the copy from screens 05 to 08, verbatim.
- Accessibility: the switch is `role="switch"` with `aria-checked`. The mode control is a radio group with labels.

- [ ] **Step 1: Write the failing tests.**
  ```ts
  it.each(viewRows)('popupView %o → %s', ...);   // every state plus the order: first-use before off, off before expired
  it('PO-5: no count when off', () => expect(countText('off', { seen: 4, total: 9 })).toBeNull());
  it('PO-1: "4" and "of 9 videos on this page already seen"', ...);
  it.each([[30e3, 'read just now'], [120e3, 'read 2 min ago'], [3 * 3600e3, 'read 3 h ago'], [2 * 86400e3, 'read 2 d ago']])('readAgo %i', ...);
  it('PO-9: badge text "" for 0 or when off, "4" for 4', ...);
  it('popup.html: role=switch with aria-checked, labelled mode radios, every data-i18n key exists', ...);
  ```
- [ ] **Step 2: Run the tests and confirm they fail.**
- [ ] **Step 3: Implement** the modules above.
- [ ] **Step 4: Run the tests, then check in Chrome.** Compare the four states with screens 05 to 08. Remember: screen 06 shows a "0", but the off state must show no number (§11).
- [ ] **Step 5: Commit** `feat: popup with four states and toolbar badge (PO-1–PO-9)`.

### Task 13: Settings page shell and MD file tab (§7, SF-1, SF-3 to SF-10, FA-1, FA-2, FA-5, FA-7, FA-8, PO-6, §7.4)

**Files:**
- Replace the stubs `src/options/options.html` and `src/options/options.ts`.
- Create `src/options/file-tab.ts` and `src/options/rows.ts`.
- Test: `test/options.test.ts` (happy-dom) and `test/rows.test.ts`.

**Interfaces:**
- Consumes `loadState`, `onState`, `saveSettings`, `storeHandle`, `loadHandle`, `fileState`, `parseList`, `lineStatus`, `buildIndex`, `seenCount`, `listText` and the `reread` message.
- Produces `tabFromHash(hash: string): 'file' | 'appearance' | 'detection'`. It returns `file` by default. The page uses `#file`, `#appearance` and `#detection` (§7).
- Produces `visibleRange(scrollTop: number, viewport: number, rowHeight: number, count: number, overscan = 10): [start: number, end: number]` (SF-9). Rows are a fixed `45px`, and only visible rows are rendered.
- Produces `fileTabView(s: Settings, c: Cache, hasPicker: boolean): { sources: Source[]; writeDisabled: boolean; contentEditable: boolean; showSection: boolean; showAllow: boolean }`:
  - `sources` leaves out `file` when `!hasPicker` (FA-8);
  - `writeDisabled` is true for `url` (SF-6);
  - `contentEditable` is true only for `text` (SF-8);
  - `showSection` is true only for the `section` rule (SF-4);
  - `showAllow` is true when the state is `expired`.
- Behaviors:
  - **Change file** calls `showOpenFilePicker` with `.md`, `.markdown` and `.txt`, then `storeHandle`, then `requestPermission` with the mode chosen by `writeOnMark`. It does this in the same click, or with a second **Allow access** click if the spike showed that is needed. Then it saves `source: 'file'` and sends `reread` (SF-1, FA-1, FA-5).
  - **Create a new file**, shown when `?create=1`, calls `showSaveFilePicker({ suggestedName: 'seen-videos.md' })` and writes `# Seen videos\n` (PO-6).
  - Picker errors: `AbortError` is silent. `fileState(e)` gives a clear message for the rest (FA-7).
  - The pasted-text textarea saves `text` 300 ms after the last keystroke (SF-3).
  - The count (SF-7) and the line table (SF-9: status pill, title with ellipsis, ID in mono) update from the current text and rule.
  - Switching the source changes only `source` (SF-10).
- Layout:
  - Two columns at 860 px and wider. Below that, one column with wrapping navigation (§7.4, screen 16).
  - Sizes from §8.2: title 40/800, section 20/800, label 16/600, help 14.
  - Copy from screens 09, 10 and 16, verbatim.
  - No Save button: every change saves at once.

- [ ] **Step 1: Write the failing tests.**
  ```ts
  it.each([['', 'file'], ['#appearance', 'appearance'], ['#detection', 'detection'], ['#nope', 'file']])('tabFromHash(%s)', ...);
  it.each([[0, 450, 45, 5000, [0, 20]], [45000, 450, 45, 5000, [990, 1020]], [999999, 450, 45, 5000, [4980, 5000]], [0, 450, 45, 0, [0, 0]]])('visibleRange', ...);
  it('SF-6/SF-8/SF-4/FA-8: fileTabView rows', ...);
  it('options.html: 3 tabs with working hashes, switches are role=switch + aria-checked, every input has a label', ...);
  it('SF-9: 5,000 lines render at most ~30 rows in the DOM', ...);
  ```
- [ ] **Step 2: Run the tests and confirm they fail.**
- [ ] **Step 3: Implement** the modules above.
- [ ] **Step 4: Run the tests, then check in Chrome.** Pick a file, create a file, use pasted text, switch rules, and resize to 420 px. Compare with screens 09 and 16.
- [ ] **Step 5: Commit** `feat: settings page and MD file tab (§7.1, SF-1, SF-3–SF-10, FA-1, FA-5, FA-7, FA-8, PO-6)`.

### Task 14: Appearance tab (SA-1 to SA-6)

**Files:**
- Create `src/options/appearance-tab.ts`.
- Modify `src/options/options.html`.
- Test: `test/appearance.test.ts`.

**Interfaces:**
- Consumes `renderBadge` (Task 8) and `saveSettings`.
- Produces `appearanceView(s: Settings): { showStrength: boolean; showBadge: boolean }`:
  - `dim` → both shown;
  - `badge` → only badge options;
  - `hide` → neither (screen 12).
- Controls:
  - mode (SA-1);
  - strength `<input type="range" min="20" max="90" step="1">`, default 62 (SA-2);
  - badge text `maxlength="18"` (SA-3);
  - 4 color radios with visible names (Lime `#C8F04A`, Orange `#FF9A3D`, Pink `#FF6FB5`, White `#FFFFFF`), because color is never the only signal (SA-4);
  - 4 corner radios (SA-5).
- Preview (SA-6): two neutral sample thumbnails drawn with CSS gradients and shapes. Never use the thumbnails from the screens. The preview uses the same `renderBadge` and the same dim rule as the page, and updates live.

- [ ] **Step 1: Write the failing tests.** Cover `appearanceView` for the three modes, the markup (range bounds, `maxlength`, labelled radios), and the preview containing no `<img src="http…">`.
- [ ] **Step 2: Run the tests and confirm they fail.**
- [ ] **Step 3: Implement** the tab.
- [ ] **Step 4: Run the tests, then check in Chrome** against screens 11 and 12.
- [ ] **Step 5: Commit** `feat: appearance settings with live preview (SA-1–SA-6)`.

### Task 15: Detection tab (SD-1 to SD-4)

**Files:**
- Create `src/core/testvideo.ts` and `src/options/detection-tab.ts`.
- Modify `src/options/options.html`.
- Test: `test/testvideo.test.ts`.

**Interfaces:**
- Consumes `decide`, `videoIdFromUrl`, `setDetection`, `buildIndex` and `parseList`.
- Produces `testVideo(input: string, index: SeenIndex, opts: { matchLink: boolean; matchTitle: boolean }): TestKind`, with:
  ```ts
  TestKind = 'empty' | 'seen-link' | 'seen-title' | 'not-seen-id' | 'not-seen-title' | 'no-id' | 'link-off' | 'title-off'
  ```
  - An input that starts with `http://` or `https://`, or contains `youtube.com/` or `youtu.be/`, is a link. Anything else is a title.
  - A link without an ID gives `no-id`.
  - A link while `matchLink` is off gives `link-off`.
  - A title while `matchTitle` is off gives `title-off`.
  - Matching goes through `decide` with the other option forced off, so a link tests only the link and a title tests only the title (SD-3).
- Produces `TEST_TEXT: Record<TestKind, [titleKey: string, messageKey: string]>`. Its messages are the §7.3 table, verbatim, with `{file}` as `$FILE$`.
- Produces `samples(lines: ParsedLine[]): string[]`, with 3 entries: the URL of the first seen line, the title of the second seen line, and a fixed not-on-list example. When the list has no entries, use the samples shown in screens 13 to 15 ([Proposed] SD-4).
- Switches for Link ID and Video title go through `setDetection` (SD-1, DET-3). The 8 "Where to mark" checkboxes use the §3.2 labels (SD-2). The result updates on `input` (SD-3).

- [ ] **Step 1: Write the failing tests.** One test per row of the §7.3 table, plus the "Option turned off" row for both options. Also check that every `TEST_TEXT` key exists in `messages.json` with the exact English text.
- [ ] **Step 2: Run the tests and confirm they fail.**
- [ ] **Step 3: Implement** the module and the tab.
- [ ] **Step 4: Run the tests, then check in Chrome** against screens 13, 14 and 15.
- [ ] **Step 5: Commit** `feat: detection settings and test-a-video (SD-1–SD-4)`.

---

## Phase 6: Web source, accessibility and acceptance (spec §12 step 7)

### Task 16: Web source (SF-2, §9.2 optional host, SP-1)

**Files:**
- Create `src/core/url.ts`.
- Modify `src/options/file-tab.ts` and `src/background/source.ts`.
- Test: `test/url.test.ts` and `test/source.test.ts` (extend it).

**Interfaces:**
- Produces `toRawUrl(input: string): string | null`:
  - it accepts `https:` only;
  - it turns `https://github.com/{owner}/{repo}/blob/{ref}/{path}` into `https://raw.githubusercontent.com/{owner}/{repo}/{ref}/{path}`;
  - it keeps any other `https` URL as is;
  - it returns `null` for `http:`, for invalid input and for an empty string.
- Confirming the address, in the click: call `chrome.permissions.request({ origins: [new URL(raw).origin + '/*'] })`. If granted, save `{ source: 'url', url: raw }` and send `reread`.
- `reread` for `url`:
  - fetch with `fetch(url, { cache: 'no-store', credentials: 'omit' })`;
  - a response that is not `ok`, or a network error, gives `state: 'error'` with `error` set to the status or message, and keeps the old text;
  - `name` is the last path segment, decoded.
- The write switch is disabled for this source (Task 13), and marks go to overrides (Task 10).

- [ ] **Step 1: Write the failing tests.**
  ```ts
  it.each([
    ['https://github.com/a/b/blob/main/list.md', 'https://raw.githubusercontent.com/a/b/main/list.md'],
    ['https://example.com/seen-videos.md', 'https://example.com/seen-videos.md'],
    ['http://example.com/x.md', null], ['nope', null], ['', null],
  ])('toRawUrl(%s)', ...);
  it('reread url: ok → cache text, name "list.md"; 404 → error state keeps old text; network error → same', ...);  // fake fetch
  ```
- [ ] **Step 2: Run the tests and confirm they fail.**
- [ ] **Step 3: Implement** the changes above.
- [ ] **Step 4: Run the tests, then check in Chrome** against screen 10, remembering that the write switch must be disabled (§11).
- [ ] **Step 5: Commit** `feat: read the list from an HTTPS address (SF-2)`.

### Task 17: Accessibility pass, acceptance checks and release 0.1.0

**Files:**
- Create `test/contrast.test.ts`.
- Modify `requirements.md`, `changelog.md`, `README.md` and `CLAUDE.md`.

- [ ] **Step 1: Write a contrast test.** Write a WCAG relative-luminance function of about 10 lines. Assert at least 4.5:1 for each text pair the UI uses:
  - `text` / `ink`, `text-muted` / `ink`, `text` / `surface`, `text-muted` / `surface`;
  - `ink` / `lime`, `ink` / `lime-soft`;
  - `#15180E` on each of the 4 badge colors;
  - `#5C6150` on `#FFFFFF`.

  If a pair fails, report it to the user. Do not change the colors without asking.
- [ ] **Step 2: Keyboard and screen-reader pass.**
  - Tab through the popup, all three settings tabs and a YouTube card's button.
  - Each control must be reachable, with a visible 3 px focus ring (`#F4F7EA` on dark, `#15180E` on lime).
  - Switches announce on or off. `prefers-reduced-motion` turns off the toast animation.
  - Fix what fails, then add a test for each fix that is testable.
- [ ] **Step 3: Run the manual acceptance checks AC-11 to AC-16 in Chrome.** Record PASS or FAIL and any note per check in `requirements.md` §15 and §16.
- [ ] **Step 4: Release.**
  - Move the `[Unreleased]` entries to `## [0.1.0] - <date>`.
  - Confirm `version` is `0.1.0` in `package.json` and `public/manifest.json`.
  - Make the README's "Status" line match what was verified.
- [ ] **Step 5: Write the final summary for the user.** It lists:
  - every **[Proposed]** item and every decision made in this plan (D-01 to D-16);
  - every difference from the spec;
  - every check that was not run.
- [ ] **Step 6: Commit** `docs: accessibility pass, acceptance results, release 0.1.0`.

## Task 18: Pending marks, written to the file when access returns (WR-10, PO-10, D-24)

Added after the owner's Chrome check on 2026-12-22. For an extension, Chrome's prompt offers only "Allow", and the grant ends when no extension page is open. So D-15 (a file mark fails without access) would fail almost every click. D-24 supersedes it: a mark the file cannot take is kept as a pending mark, shown at once, and written when a reread gives `ok`.

- Behavior and acceptance: `requirements.md` WR-10 and PO-10, decision D-24, coverage in §15 and the Chrome checks in §16.
- Code: `src/background/mark.ts` (the pending branch and its undo token), `src/background/pending.ts` (`flushPending`), `src/background/index.ts` (the flush in the queued reread job), `src/shared/storage.ts` (`pending` in `State`), `src/popup/` (the pending line).
- Tests: `test/mark.test.ts`, `test/pending.test.ts`, `test/worker.test.ts`, `test/popup.test.ts`, `test/popup-page.test.ts`, `test/storage.test.ts`.
- Commit: `feat: pending marks are written to the file when access returns (WR-10, PO-10, D-24)`.
