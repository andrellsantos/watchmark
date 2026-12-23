# Watchmark v2 (light interface, two languages) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the brief's version 2 on top of 0.1.0. The popup and the settings page become white, smaller and simpler, and the interface comes in Brazilian Portuguese and US English, switchable in the settings. Marks on YouTube do not change.

**Architecture:**
- The interface text moves from `chrome.i18n` to two typed dictionaries in the core (`src/core/strings/en.ts`, `pt.ts`). `t(lang, key, vars)` is a pure function (D-30).
- `settings.language` holds the language. Every context already follows `chrome.storage.onChanged` (D-04), so a change reaches the popup, the settings page and every YouTube tab with no new message (LG-3, D-37).
- The two pages get the §8.4 tokens and shared components in `src/shared/theme.css`. Then each screen is rebuilt to its image: popup, settings shell, MD file, Appearance and Detection.
- The worker changes in one place: pasted text always takes marks (WR-12).

**Tech Stack:** as 0.1.0: TypeScript, Vite (two builds), vitest with happy-dom, Chrome MV3. `Intl` for numbers and dates. No new dependency.

**Spec:** `requirements.md`, updated on 2026-12-23 with every new and superseded item (§0 has the list and the map from the brief's renumbered IDs). The inputs are `design/initial-requirements.md` (version 2), `design/screens/` (images 1 to 19) and `design/strings.json`. Executors read the plan, the spec and the images of their task.

## Global Constraints

- **Platform and build:** Chrome ≥ 122, MV3, Node ≥ 22. No runtime dependencies (D-01). `dist/content.js` stays one classic script with no `import` or `export` (D-02). Permissions do not change (§9.2).
- **Commands:** run from `D:/Workspace/Projetos/watchmark` (uppercase `D:`): `npx tsc --noEmit`, `npm test`, `npm run build`. Report their real output.
- **Name:** "Watchmark", only the W in upper case, in both languages (NM-1). `strings.json` writes "WatchMark"; never copy that spelling.
- **Languages:** the type is `'pt-BR' | 'en-US'`. The control's options read "Português" and "English" in both languages, each with its own `lang` (LG-1).
- **Text:** no interface text in TypeScript or HTML (LG-4). Code calls `t(lang, key, vars)`. HTML uses `data-i18n`, `data-i18n-label` and `data-i18n-placeholder` (`localize`). Placeholders are `{name}`. Copy from `design/strings.json` is used verbatim, with "Watchmark". Portuguese for strings the screens do not show is written by the implementer and is [Proposed] (D-36): list each one in the report.
- **`_locales`:** only `extName` ("Watchmark") and `extDescription` ("Mark seen videos" / "Marcar vídeos já vistos"), in `en` and `pt_BR`. `default_locale` stays `en`.
- **Settings:** `schemaVersion` stays 1. `language: 'pt-BR' | 'en-US'`, `badgeText: string | null` (null means the language's default; D-31, SA-8).
- **Colors (§8.4), exact:** white `#FFFFFF`, ink `#15180E`, muted `#5C6150`, lime `#C8F04A`, lime-soft `#DDF58F`, surface `#F4F5EF`, language-track `#E9ECE0`, line `#E1E4D8`, border `#C3C7B6`, field-border `#85896F`. Lime is never text or a thin icon on white.
- **Sizes (§8.5):**
  - settings: page title 28/700, section title 17/700, option label 15/600, help text 14, status label 13/600;
  - popup: name 16/700, main text 15, help text 14;
  - radii: buttons and fields 10, segmented controls 11, preview cards 14;
  - switch: 44 × 26 track, 18 knob, 44 px touch area;
  - the language control's selected option is white with `0 1px 3px rgba(21,24,14,.18)`.
- **Layout:** the popup is 280 px wide (PO-14). The settings page is one centered column up to 760 px (SG-1). At 400 px the header wraps and nothing scrolls sideways (SG-2).
- **Accessibility (§8.6):** focus ring 3 px `#15180E`, `outline-offset: 2px`. Text contrast ≥ 4.5:1. Real buttons, inputs and labels. Switches are `role="switch"` with `aria-checked`. `prefers-reduced-motion` is respected. A short visible label has its full name as accessible text.
- **Unchanged and binding:** the YouTube marks, badge, button placement (BT-5, D-25), toast behavior, the file and write rules (WR-1 to WR-11, FA-1 to FA-9), and SP-1 to SP-5.
  - Untrusted text only through `textContent` (SP-2).
  - Selectors only in `src/content/selectors.ts` (YT-4).
  - No thumbnails from the images (SA-9).
- **Docs in the same commit:**
  - `requirements.md`: the task's §15 row status, coverage and manual column, and §16 for new [Proposed] text and Chrome checks;
  - `changelog.md` under `[Unreleased]`, citing IDs;
  - the `CLAUDE.md` code map when a file's role changes;
  - `README.md` when features or limits change.

## Review Focus

1. **Upgrade from 0.1.0.** The stored settings have no `language` and `badgeText: "Seen"`. After the update, the language follows Chrome's, the badge text follows the language, and a custom text such as "Assistido" stays. Tests: Task 1, Step 1 (`onInstalled` cases).
2. **Language switch with pages open (LG-3, AC-18).** Without a reload:
   - the settings page, the popup, the button labels and the default badge text on YouTube change;
   - a custom badge text stays;
   - an open toast keeps its text (D-37).

   Tests: Task 2, Step 1.
3. **Pasted text with "Save when I mark" stored off (WR-12).** 0.1.0 users with `writeOnMark: false` and a text source must now get marks in the text, not local overrides. Test: Task 6, Step 1 (`mark.test.ts`).
4. **Web address confirmation without its button (SF-13, D-33).** For Enter and for the read-again button:
   - `permissions.request` is called before any other await;
   - an unchanged saved address rereads with no prompt;
   - an invalid address requests nothing.

   Tests: Task 6, Step 1.
5. **Plurals and numbers at 0, 1 and 2 in both languages (LG-7, D-30).** "0 vídeos vistos na lista", not "0 vídeo visto", and `1.234` in Portuguese. Tests: Task 1, Step 1, and Task 6, Step 1.

---

### Task 1: Dictionaries, `t(lang, …)`, the language setting and the update from 0.1.0

LG-2, LG-4, LG-5, LG-7, SP-6 (superseded), AC-17, D-30, D-31, D-32, D-36.

**Files:**
- Create:
  - `src/core/strings/en.ts`, `src/core/strings/pt.ts` and `src/core/i18n.ts`;
  - `public/_locales/pt_BR/messages.json`;
  - `test/i18n.test.ts`.
- Modify:
  - `src/core/types.ts`, `src/core/settings.ts` and `src/shared/i18n.ts`;
  - `src/shared/messages.ts`: `MarkResult` carries `vars: Record<string, string>` in place of `subs`;
  - `src/background/index.ts` (`onInstalled`) and `src/background/mark.ts`;
  - the callers of `t`: `src/content/{badge,button,index}.ts`, `src/options/{detection-tab,file-tab,options,rows}.ts`, `src/popup/{popup,view}.ts`, `src/core/testvideo.ts` (`TEST_TEXT` keys);
  - `public/_locales/en/messages.json`, which keeps only `extName` and `extDescription`;
  - `package.json` (`build`);
  - `test/settings.test.ts`, `test/manifest.test.ts`, `test/build.test.ts`, and every test that imports `test/fake-i18n.ts`.
- Delete: `test/fake-i18n.ts`.

**Interfaces:**
- Produces, in `src/core/i18n.ts`:
  - `type Language = 'pt-BR' | 'en-US'`;
  - `type Key = keyof typeof en`;
  - `t(lang: Language, key: Key, vars?: Record<string, string | number>): string`. A number in `vars` goes through `formatNumber`.
  - `plural(lang: Language, n: number, one: Key, many: Key, vars?): string`, with `n === 1` choosing `one` (D-30);
  - `defaultLanguage(uiLanguage: string): Language`;
  - `formatNumber(lang: Language, n: number): string`;
  - `readAgo(lang: Language, readAt: number, now: number): string` and `readWhen(lang: Language, readAt: number, now: number): string`. Both move here from `src/popup/view.ts` and keep their 0.1.0 cut-offs.
  - `badgeLabel(s: Pick<Settings, 'badgeText' | 'language'>): { text: string; name: string }`;
  - `newFile(lang: Language): { name: string; text: string }`;
  - `parts(lang: Language, key: Key, vars: Record<string, string | number>): (string | { value: string })[]`. It splits a template so the caller can make the placeholders bold with `textContent` (PO-11).
- Produces, in `src/core/strings/`: `en` (`as const`) and `pt: Record<Key, string>`.
- Produces, in `src/shared/i18n.ts`: `localize(root: ParentNode, lang: Language): void`. It has the same three attributes as 0.1.0. `t` is no longer exported from here.

**Port rules:**
- **Keys:** every 0.1.0 key except `extName` and `extDescription` moves into `en` with the same name.
- **Placeholders:** `$1` style becomes `{name}`. Name each one after its 0.1.0 `placeholders` entry (`{file}`, `{when}`, `{count}`, `{total}` and so on).
- **English text:** where a `strings.json` entry means the same thing *and keeps the same placeholders*, the English text becomes that entry (with "Watchmark") and the Portuguese text is its `pt`. Keys whose shape changes (`popupCount`, `listCountOne`, `listCountMany`, `expiredBody`) keep their 0.1.0 shape here. The task that rebuilds their screen changes them.
- **Report:** the report lists every key with its source: `strings.json`, `0.1.0 text`, or `[Proposed] pt`.

- [ ] **Step 1: Write the failing tests**

`test/i18n.test.ts`:

```ts
import { en } from '../src/core/strings/en';
import { pt } from '../src/core/strings/pt';
import { t, plural, defaultLanguage, formatNumber, readAgo, readWhen, badgeLabel, newFile, parts, type Key } from '../src/core/i18n';

const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const sp = (s: string) => s.replace(/[\u202f\u00a0]/g, ' '); // ICU puts a narrow space before AM/PM

it('AC-17: the same keys and placeholders, nothing empty, never "WatchMark"', () => {
  expect(Object.keys(pt).sort()).toEqual(Object.keys(en).sort());
  for (const k of Object.keys(en) as Key[]) {
    expect(holes(pt[k]), k).toEqual(holes(en[k]));
    expect(en[k].trim(), k).not.toBe('');
    expect(pt[k].trim(), k).not.toBe('');
    expect(en[k] + pt[k], k).not.toContain('WatchMark');
  }
});
it('AC-17, LG-2: defaultLanguage', () => {
  for (const ui of ['pt-BR', 'pt-PT', 'pt', 'PT-br']) expect(defaultLanguage(ui)).toBe('pt-BR');
  for (const ui of ['en-GB', 'en-US', 'es', 'fr-CA', '']) expect(defaultLanguage(ui)).toBe('en-US');
});
it('t fills placeholders, strings.json copy, NM-1', () => {
  expect(t('en-US', 'localMarked')).toBe('Marked in Watchmark only');   // use the 0.1.0 key names
  expect(t('pt-BR', 'localMarked')).toBe('Marcado só no Watchmark');
  expect(t('pt-BR', 'toastAdded', { file: 'a.md' })).toBe('Adicionado a a.md');
});
it('D-30: singular only for 1, in both languages', () => {
  // keys added here for the test; Task 6 uses them for the list title
  expect(plural('en-US', 0, 'listTitleOne', 'listTitleMany', { count: 0 })).toBe('0 seen videos in the list');
  expect(plural('pt-BR', 0, 'listTitleOne', 'listTitleMany', { count: 0 })).toBe('0 vídeos vistos na lista');
  expect(plural('pt-BR', 1, 'listTitleOne', 'listTitleMany', { count: 1 })).toBe('1 vídeo visto na lista');
  expect(plural('en-US', 1234, 'listTitleOne', 'listTitleMany', { count: 1234 })).toBe('1,234 seen videos in the list');
  expect(plural('pt-BR', 1234, 'listTitleOne', 'listTitleMany', { count: 1234 })).toBe('1.234 vídeos vistos na lista');
});
it('LG-7: numbers and times through Intl', () => {
  expect(formatNumber('en-US', 1234)).toBe('1,234');
  expect(formatNumber('pt-BR', 1234)).toBe('1.234');
  const now = new Date(2026, 11, 23, 10, 0).getTime();
  expect(readAgo('en-US', now - 120_000, now)).toBe('read 2 min ago');   // the 0.1.0 keys; Task 6 adds the "Connected, …" forms
  const yesterday = new Date(2026, 11, 22, 21, 14).getTime();
  expect(sp(readWhen('en-US', yesterday, now))).toBe('yesterday at 9:14 PM');
  expect(readWhen('pt-BR', yesterday, now)).toBe('ontem às 21:14');
});
it('SA-8, LG-6: badgeLabel', () => {
  expect(badgeLabel({ badgeText: null, language: 'en-US' })).toEqual({ text: 'Seen', name: 'Seen' });
  expect(badgeLabel({ badgeText: null, language: 'pt-BR' })).toEqual({ text: 'Já vi', name: 'Já vi' });
  expect(badgeLabel({ badgeText: 'Assistido', language: 'en-US' })).toEqual({ text: 'Assistido', name: 'Assistido' });
  expect(badgeLabel({ badgeText: '', language: 'pt-BR' })).toEqual({ text: '', name: 'Já vi' });
});
it('LG-9: newFile', () => {
  expect(newFile('en-US')).toEqual({ name: 'seen-videos.md', text: '# Seen videos\n' });
  expect(newFile('pt-BR')).toEqual({ name: 'videos-vistos.md', text: '# Vídeos vistos\n' });
});
it('parts: placeholders apart for bold numbers', () => {
  expect(parts('en-US', 'popupCountV2', { seen: 4, total: 9 })).toEqual([{ value: '4' }, ' of ', { value: '9' }, ' seen here']);
});
```

Key names in this test that 0.1.0 does not have (`listTitleOne`, `listTitleMany`, `popupCountV2`) are added in this task, with the `strings.json` text. Use the real 0.1.0 names for `localMarked` and `toastAdded`, whatever they are, and adjust the test to match.

`test/settings.test.ts`, added:
- `DEFAULTS.language` is `'en-US'` and `DEFAULTS.badgeText` is `null`;
- `withDefaults({})` gives `language: 'en-US'` and `badgeText: null`;
- `withDefaults({ language: 'xx' })` gives `'en-US'`, and `withDefaults({ badgeText: 7 })` gives `null`.

`onInstalled` tests (where 0.1.0 tests it), with `chrome.i18n.getUILanguage` stubbed:
- install with `'pt-BR'` stores `DEFAULTS` with `language: 'pt-BR'`;
- update with stored 0.1.0 settings (no `language`, `badgeText: 'Seen'`) and `'pt-PT'` gives `language: 'pt-BR'`, `badgeText: null`, and every other field kept;
- update with `badgeText: 'Assistido'` keeps it;
- update with `language: 'en-US'` already set leaves it.

`test/manifest.test.ts`:
- `_locales/en` and `_locales/pt_BR` each hold exactly `extName` and `extDescription`;
- `extName` is "Watchmark" in both;
- `extDescription` is "Mark seen videos" and "Marcar vídeos já vistos".

`test/build.test.ts`: `package.json` `scripts.build` starts with `tsc --noEmit && ` (D-32).

- [ ] **Step 2: Run them and see them fail**

Run: `npm test -- test/i18n.test.ts test/settings.test.ts test/manifest.test.ts test/build.test.ts`.
Expected: FAIL. The module is not found, and the defaults and locales are missing.

- [ ] **Step 3: Implement**

- **Dictionaries:** write the two dictionaries and `src/core/i18n.ts` to the interfaces above.
  - `readWhen` uses `Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit' })` for the time, and `dateStyle: 'medium'` for dates older than yesterday. The today, yesterday and date sentences stay keys (`whenToday`, `whenYesterday`, `whenDate`).
  - `defaultLanguage` is `/^pt\b/i`.
- **Callers:** port every `t(key, ...subs)` call to `t(lang, key, vars)`. `lang` is `settings.language` from the state each context already holds.
  - The worker's `pastedTextName` uses `st.settings.language`.
  - The content script builds the toast text from `MarkResult.vars`.
- **Settings and install:** update `Settings`, `DEFAULTS`, `withDefaults` and `onInstalled` (D-31).
- **Build:** make the `build` script `tsc --noEmit && vite build && vite build -c vite.content.config.ts`.
- **Tests:** replace `fake-i18n` in the tests with the real dictionaries. Update the asserted English text where `strings.json` changed it.

- [ ] **Step 4: Run everything**

Run: `npx tsc --noEmit`, then `npm test`, then `npm run build`.
Expected: tsc 0 errors, all tests pass, and the build succeeds. Then delete one key from `pt.ts` and run `npm run build`: it must fail with a type error. Put the key back.

- [ ] **Step 5: Docs**

- `requirements.md` §15: the LG row becomes "Implemented – unverified" for LG-2, LG-4, LG-5, LG-7, AC-17, D-30 to D-32 and D-36, with their tests named.
- `requirements.md` §16: the full list of [Proposed] Portuguese strings (D-36).
- `changelog.md` and the `CLAUDE.md` code map: `src/core/strings/`, `src/core/i18n.ts`, `src/shared/i18n.ts`, and the removed `fake-i18n.ts`.

- [ ] **Step 6: Commit**

```bash
git add src/core/strings src/core/i18n.ts src/core/types.ts src/core/settings.ts src/core/testvideo.ts src/shared src/background src/content src/options src/popup public/_locales package.json test requirements.md changelog.md CLAUDE.md
git commit -m "feat: own typed dictionaries in English and Portuguese, language setting (LG-2, LG-4, LG-5, LG-7, AC-17)"
```

---

### Task 2: The language applies at once everywhere

LG-3, LG-6, LG-8, LG-9, D-37.

**Files:**
- Modify:
  - `src/shared/i18n.ts`;
  - `src/popup/popup.ts` and `src/options/options.ts`;
  - `src/content/{badge,button,toast,marks,index}.ts`;
  - `src/options/file-tab.ts` (Create a new file);
  - `test/marks.test.ts`, `test/button.test.ts`, `test/toast.test.ts`, `test/popup-page.test.ts` and `test/options.test.ts`.

**Interfaces:**
- Consumes: Task 1's `t`, `badgeLabel`, `newFile` and `localize(root, lang)`.
- Produces: `applyLanguage(doc: Document, lang: Language): void` in `src/shared/i18n.ts`. It sets `<html lang>` and runs `localize(doc, lang)`.

- [ ] **Step 1: Write the failing tests**

- `popup-page.test.ts`:
  - `<html lang>` is `en-US`;
  - after a storage change to `language: 'pt-BR'`, it becomes `pt-BR`, and a `data-i18n` element shows its Portuguese text without a reload.
- `options.test.ts`:
  - the same for the settings page;
  - the open tab's own rendered text (for example the MD file count line) also changes.
- `marks.test.ts` and `button.test.ts`, on a fixture page with seen cards and `badgeText: null`:
  - storing `language: 'pt-BR'` makes every button's `aria-label` "Marcar como visto" or "Tirar da lista de vistos", and the badge text "Já vi";
  - every `watchmark-badge`, `watchmark-button` and `watchmark-toast` host has `lang="pt-BR"`;
  - with `badgeText: 'Assistido'` the badge stays "Assistido" after the switch (LG-6).
- `toast.test.ts`: a toast open before the switch keeps its English text, and the next toast is Portuguese (D-37).
- `options.test.ts`: with `language: 'pt-BR'`, `?create=1`'s save picker gets `suggestedName: 'videos-vistos.md'` and the file is written with `# Vídeos vistos\n` (LG-9). The English case gives `seen-videos.md` and `# Seen videos\n`.

- [ ] **Step 2: Run and see them fail**

Run: `npm test -- test/popup-page.test.ts test/options.test.ts test/marks.test.ts test/button.test.ts test/toast.test.ts`.
Expected: FAIL.

- [ ] **Step 3: Implement**

- **Pages:** the popup and the settings page call `applyLanguage` at start and on every state whose `settings.language` changed, then render as now.
- **Content script:** it re-labels the buttons and the badges on a language change. Use the existing path for a settings change (PG-5) and make sure the language takes part in what makes a card re-render. Each host gets `lang` when it is created and when the language changes. `showToast` keeps the text it was given.
- **Create a new file:** it uses `newFile(settings.language)`.

- [ ] **Step 4: Run everything**

Run: `npx tsc --noEmit`, `npm test`, `npm run build`. Expected: all pass, and `dist/content.js` has no `import` or `export`.

- [ ] **Step 5: Docs**

- `requirements.md` §15: LG-3, LG-6, LG-8, LG-9 and D-37 become "Implemented – unverified". The manual column is AC-18.
- `requirements.md` §16: AC-18 is listed as a Chrome check.
- `changelog.md`.

- [ ] **Step 6: Commit**

```bash
git add src test requirements.md changelog.md
git commit -m "feat: a language change applies at once in the popup, settings and on YouTube (LG-3, LG-6, LG-8, LG-9)"
```

---

### Task 3: Light theme tokens and shared components

§8.4 to §8.6. D-28 is superseded.

**Files:**
- Modify:
  - `src/shared/theme.css`, `src/popup/popup.css` and `src/options/options.css`;
  - the shadow CSS of extension pages only. The content script's CSS for YouTube is unchanged.
  - `test/contrast.test.ts` and `test/a11y.test.ts`.

**Interfaces:**
- Produces, in `theme.css`:
  - the ten §8.4 tokens as custom properties named after their tokens (`--white`, `--ink`, `--muted`, `--lime`, `--lime-soft`, `--surface`, `--language-track`, `--line`, `--border`, `--field-border`);
  - these component classes, used by Tasks 4 to 8:
    - `.switch`: 44 × 26 track, 18 knob, 44 px touch area. The track is `--field-border` when off and `--ink` when on. The knob is white when off and `--lime` when on.
    - `.seg`: a segmented radio group. The track is `--surface`, with radius 11, and the selected option is `--lime`.
    - `.seg.lang`: the language control. The track is `--language-track`, and the selected option is white with the §8.5 shadow.
    - `.btn.primary` (lime) and `.btn.secondary` (white with `--border`), radius 10. `.btn.icon` is a square secondary button for the read-again icon.
    - `.field`: radius 10, `--field-border`. `.mono` is JetBrains Mono.
    - `.pill`: lime for Seen, `--surface` for the others, 13/600.
  - The focus ring: `outline: 3px solid var(--ink); outline-offset: 2px`.
- Every old token (`--text`, `--text-muted`, `--switch-off`, `--header-off`, the dark `--surface`, `--line` and `--border` values) is gone from the extension pages. Both pages render dark text on white before their own layout tasks.

- [ ] **Step 1: Write the failing tests**

`contrast.test.ts` reads the tokens from `theme.css` and checks these pairs:
- text at ≥ 4.5:1: ink on white, surface, language-track, lime and lime-soft; muted on white and on surface;
- non-text at ≥ 3:1: field-border on white;
- the four badge colors keep their 0.1.0 checks;
- the pinned placeholder failure is removed: placeholders are `--muted` on white;
- no rule in `popup.css`, `options.css` or `theme.css` sets `color: var(--lime)` (§8.4).

`a11y.test.ts`:
- every focus ring is 3 px `var(--ink)` with `outline-offset: 2px`;
- the D-28 assertions go;
- the 0.1.0 checks stay: no positive `tabindex`, the switch roles, one reduced-motion rule, and no animation in the content-script CSS.

- [ ] **Step 2: Run and see them fail**

Run: `npm test -- test/contrast.test.ts test/a11y.test.ts`. Expected: FAIL, because the old tokens are still in use.

- [ ] **Step 3: Implement**

- Replace the tokens. Write the components in `theme.css`.
- In the two page stylesheets, map each old token use to its new token and remove the page-level duplicates of the components. Keep each page's layout as it is: Tasks 4 to 8 rebuild the layouts.

- [ ] **Step 4: Run everything**

Run: `npx tsc --noEmit`, `npm test`, `npm run build`. Expected: all pass.

- [ ] **Step 5: Docs**

- `requirements.md` §15: the §8.4 to §8.6 row becomes "Implemented – unverified". The 0.1.0 §8 row says it is superseded.
- `requirements.md` §16: the placeholder contrast item is closed with its new ratio, and the D-28 Chrome check is removed.
- `changelog.md`.

- [ ] **Step 6: Commit**

```bash
git add src/shared/theme.css src/popup/popup.css src/options/options.css test/contrast.test.ts test/a11y.test.ts requirements.md changelog.md
git commit -m "feat: light theme tokens and shared components (§8.4 to §8.6)"
```

---

### Task 4: Popup version 2

PO-11 to PO-15. PO-2 and PO-7 to PO-9 are kept.

**Files:**
- Modify:
  - `src/popup/popup.html`, `popup.css`, `popup.ts` and `view.ts`;
  - `src/core/strings/{en,pt}.ts`;
  - `test/popup.test.ts` and `test/popup-page.test.ts`.

**Interfaces:**
- Consumes: Task 1's `t`, `parts` and `readWhen`, and Task 3's components.
- Produces:
  - `popupView` keeps its names and order;
  - `pendingNote(s, n, name, lang)` keeps its rules (PO-10) and is shown only in the `expired` view (PO-15);
  - `expiredBody(lang, file, readAt, now)` returns "For now, the last read is used, from {date}." with `readWhen`, or `expiredBodyNoRead` when `readAt` is 0;
  - `countText` is replaced by `parts(lang, 'popupCountV2', …)`. Rename the key `popupCount` once the old one is gone.

**Views, from images 5 to 8:**
- **Rows:** the first row has the icon (24 px lime check), "Watchmark" (16/700) and the switch. The first-use view has no switch.
- **On:** "{seen} of {total} seen here", with the numbers in `<strong>`, and an icon button named "Open settings" that opens the options page.
- **Off:** "Marking is off" in `--muted`, and the same settings button.
- **Not on YouTube:** "Open YouTube to see your marks" in place of the count (PO-8).
- **First use:**
  - "Choose your MD file" (17/700) and "It holds the link and title of the videos you have seen." (14, muted);
  - the primary button "Choose file" opens `options.html#file`;
  - the underlined link "Create a new file" opens `options.html?create=1#file`.
- **Access expired:**
  - "Allow the file again" and the body, then PO-10's pending line when it applies;
  - the primary button "Allow access", with the 0.1.0 click behavior (FA-5, D-18);
  - the link "Use another file", which opens `options.html#file`.
- **Removed:** the mode control, the file row and the reread button (PO-14).

- [ ] **Step 1: Write the failing tests**

`popup-page.test.ts`:
- **On:** the count line's text is "4 of 9 seen here", and its two `<strong>` elements hold "4" and "9". In Portuguese it is "4 de 9 já vistos aqui".
- **Off:** "Marking is off" or "Marcação desligada", with no digit in the row.
- **Not on YouTube:** the PO-8 text.
- **First use:** no `[role=switch]`, and the button and the link open the two URLs.
- **Access expired:**
  - the title, the body with the formatted date, the buttons, and Allow access calling `requestPermission` synchronously, as in 0.1.0;
  - the pending line "2 marks waiting to be written to a.md" shows only in this view, and only with a file source, writing on and pending entries;
  - with `pending` set while the view is On, the On view shows no pending line.
- **Removed controls:** none of the mode radios, a file row or a reread button exists in any view.
- **Settings button:** it has the accessible name "Open settings" and opens the options page.
- **Width:** `popup.css` sets `width: 280px` on the body or root.

`popup.test.ts`: `expiredBody` in both languages, including `readAt` 0, and `pendingNote` unchanged.

- [ ] **Step 2: Run and see them fail**

Run: `npm test -- test/popup.test.ts test/popup-page.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement**

- Rebuild `popup.html` to the views above, with `data-views` as in 0.1.0.
- Add the new keys (from `strings.json`) to both dictionaries and remove the keys of the removed controls.

- [ ] **Step 4: Run everything**

Run: `npx tsc --noEmit`, `npm test`, `npm run build`. Expected: all pass.

- [ ] **Step 5: Docs**

- `requirements.md` §15: the PO-11 to PO-15 row becomes "Implemented – unverified". Update the coverage text of the old PO row.
- `requirements.md` §16: the popup checks for images 5 to 8.
- `changelog.md`, and the `CLAUDE.md` code map line for `src/popup/`.

- [ ] **Step 6: Commit**

```bash
git add src/popup src/core/strings test/popup.test.ts test/popup-page.test.ts requirements.md changelog.md CLAUDE.md
git commit -m "feat: small white popup with only the essentials (PO-11 to PO-15)"
```

---

### Task 5: Settings shell

SG-1, SG-2, LG-1.

**Files:**
- Modify:
  - `src/options/options.html`, `options.css` and `options.ts`;
  - `src/core/strings/{en,pt}.ts`;
  - `test/options.test.ts`.

**Interfaces:**
- Consumes: Task 2's `applyLanguage` and Task 3's `.seg.lang`.
- Produces: the shell that Tasks 6 to 8 fill. Each tab panel starts with its page title (28/700).

**Layout, from images 9 and 19:**
- **Header:** a white bar with a `--line` bottom border. In it:
  - the icon and "Watchmark";
  - the three tab links ("MD file", "Appearance", "Detection"). The active link is `--ink` with a 3 px lime underline and has `aria-current="page"`; the others are `--muted`.
  - the language control at the right: a radio group with an accessible name ("Language"). Its two options are "Português" with `lang="pt-BR"` and "English" with `lang="en-US"`, in this order and never translated.
- **Main:** one centered column, `max-width: 760px`.
- **Narrow:** the header uses `flex-wrap: wrap`. The two-column layout from 860 px is removed.

- [ ] **Step 1: Write the failing tests**

`options.test.ts`:
- the three tab links keep their hashes and `aria-current`;
- the language group is a `fieldset` or `role=radiogroup` named "Language" (in Portuguese, "Idioma");
- its option labels are "Português" and "English" in both languages, with their `lang` attributes;
- the checked option follows the stored language;
- choosing "English" saves `language: 'en-US'`, and the page re-renders through storage (Task 2);
- `options.css` has `max-width: 760px` on the main column and `flex-wrap: wrap` on the header, and no `@media (min-width: 860px)` two-column rule.

- [ ] **Step 2: Run and see them fail**

Run: `npm test -- test/options.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** the header and the column. The tab bodies stay as they are until their tasks.

- [ ] **Step 4: Run everything**

Run: `npx tsc --noEmit`, `npm test`, `npm run build`. Expected: all pass.

- [ ] **Step 5: Docs**

- `requirements.md` §15: SG-1, SG-2 and LG-1 become "Implemented – unverified".
- `requirements.md` §16: check the 400 px layout in Chrome in both languages.
- `changelog.md`.

- [ ] **Step 6: Commit**

```bash
git add src/options src/core/strings test/options.test.ts requirements.md changelog.md
git commit -m "feat: settings shell with tabs and language control in one column (SG-1, SG-2, LG-1)"
```

---

### Task 6: MD file tab version 2, and pasted text always takes marks

SF-11, SF-12, SF-13, PO-15 (tab side), WR-12, D-33.

**Files:**
- Modify:
  - `src/options/file-tab.ts`, `options.html`, `options.css`, `rows.ts` and `view.ts`;
  - `src/background/mark.ts`;
  - `src/core/strings/{en,pt}.ts`;
  - `test/options.test.ts`, `test/rows.test.ts` and `test/mark.test.ts`.

**Interfaces:**
- Consumes:
  - Task 1's `readAgo`, `plural`, `newFile` and `t`, and Task 3's `.seg`, `.switch`, `.btn.icon`, `.field`, `.mono` and `.pill`;
  - the 0.1.0 Change file, Create and Allow access handlers (D-18), and `toRawUrl`.
- Produces:
  - `fileTabView(s, c, hasPicker)` gains the SF-11 booleans: `showFileRow`, `showAddress`, `showTextBox`, `showReadAgain`, `showChangeFile`, `showAutoReload`, `showSave`;
  - `statusLine(lang, cache, now)`. It gives "Connected, read just now" or "Connected, read {n} min ago" (from `strings.json`), the h and d forms ([Proposed]), or the 0.1.0 state messages for `expired`, `missing`, `locked`, `error` and `none`. After Task 4 the popup no longer shows a read time, so `readAgo` switches to these "Connected, …" keys and `statusLine` uses it; remove the 0.1.0 `read …` keys.

**Layout, from images 9 to 11:**
- **Source:** the three-option `.seg`.
- **On this computer:**
  - the file name in mono, and the status line under it;
  - then the PO-10 pending line (PO-15), and **Allow access** when access has expired;
  - at the right, a `.btn.icon` named "Read the file again" (it sends `{ type: 'reread' }`) and "Change file".
- **On the web:**
  - the label "Address of the .md file" ([Proposed] key), and the mono field with a `.btn.icon` "Read the file again" beside it;
  - the help text "Read only. Marked videos are kept in the extension.";
  - a read error under the field (0.1.0 `errRead`).
- **Paste text:** the label "Video list" and the editable mono textarea, saved 300 ms after the last keystroke (SF-3).
- **Switches:**
  - "Reread automatically" with "When YouTube opens and every 5 minutes" (file and web);
  - "Save when I mark a video" with "Adds title and link to the list" (file only).
- **Counts as seen:** the three radios, and the section field, which shows only with `section`.
- **Video list:** the title is `plural(…, 'listTitleOne', 'listTitleMany', { count })`. Each row is a pill, the title and a mono ID. Pills (the three `LineStatus` values): Seen in lime; Not counted and No link in surface. A line with no title shows "No title" (muted) in the title column; it is not a status.
- **Removed:**
  - the read-only content box for file and web (SF-8);
  - the disabled write switch for the web (SF-6);
  - the **Use this address** button and its key.

**SF-13 and D-33:**
- Enter in the address field, and a click on its read-again button when the field differs from the saved `settings.url`, do these steps in order:
  1. Run `toRawUrl`. If it gives null, show the 0.1.0 invalid-address message and request nothing.
  2. Call `chrome.permissions.request({ origins: [origin + '/*'] })` as the **first** await.
  3. If granted, save `{ source: 'url', url }` and send `{ type: 'reread', fresh: true }`. If denied or it throws, show the 0.1.0 message and change nothing.
- A click with the field equal to the saved address sends `{ type: 'reread' }` and requests nothing.

**WR-12:** in `mark.ts`, the override path is taken for `source === 'url'`, or for `source === 'file' && !writeOnMark`. Pasted text always edits `settings.text`.

- [ ] **Step 1: Write the failing tests**

`options.test.ts`:
- a `test.each` over the SF-11 table: for each source, each control is present or hidden as the table says, the textarea exists only for pasted text, and file and web show no content box;
- the pending line on the tab: under the status line with a file source, writing on and two entries; hidden for a web source, with writing off, or with no entries;
- the read-again button with a file source sends `{ type: 'reread' }`;
- the address:
  - Enter with a new valid address calls `permissions.request` synchronously, before any microtask;
  - granted saves and sends `{ type: 'reread', fresh: true }`;
  - denied saves nothing;
  - the read-again button with a changed address does the same;
  - with an unchanged address it sends `{ type: 'reread' }` and never calls `permissions.request`;
  - `http://x/a.md` requests nothing and shows the message;
- the list title: "6 seen videos in the list", "1 seen video in the list" and "0 seen videos in the list", and in Portuguese "6 vídeos vistos na lista", "1 vídeo visto na lista" and "0 vídeos vistos na lista";
- the status line: "Connected, read 2 min ago" and "Conectado, lido há 2 min".

`rows.test.ts`: the pill texts in both languages: Seen/Visto, Not counted/Não conta, No link/Sem link. A bare link line shows "No title" or "Sem título" in its title column, as text.

`mark.test.ts`:
- with `source: 'text'` and `writeOnMark: false`, a mark adds the line to `settings.text`, sets no override and returns the text toast (WR-12), and its Undo removes the line;
- a file source with writing off still takes the override path (WR-8).

- [ ] **Step 2: Run and see them fail**

Run: `npm test -- test/options.test.ts test/rows.test.ts test/mark.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** to the layout and rules above.

- [ ] **Step 4: Run everything**

Run: `npx tsc --noEmit`, `npm test`, `npm run build`. Expected: all pass.

- [ ] **Step 5: Docs**

- `requirements.md` §15: SG and SF-11 to SF-13, WR-12, D-33 and PO-15 (tab) become "Implemented – unverified".
- `requirements.md` §16: the [Proposed] keys ("Address of the .md file", the h and d status forms) and the Chrome checks for images 9 to 11 and the prompt from Enter and from the button.
- `README.md`, which describes the three sources.
- `changelog.md`, and `CLAUDE.md` for `file-tab.ts`.

- [ ] **Step 6: Commit**

```bash
git add src/options src/background/mark.ts src/core/strings test requirements.md README.md changelog.md CLAUDE.md
git commit -m "feat: MD file tab shows only what each source needs; pasted text always takes marks (SF-11 to SF-13, WR-12)"
```

---

### Task 7: Appearance tab version 2

SA-7, SA-8, SA-9, LG-6 (field), D-34. SA-2, SA-4 and SA-5 are restyled.

**Files:**
- Modify:
  - `src/options/appearance-tab.ts`, `options.html`, `options.css` and `view.ts` (`appearanceView`);
  - `src/core/strings/{en,pt}.ts`;
  - `test/appearance.test.ts`.

**Interfaces:**
- Consumes: Task 1's `badgeLabel`, and the 0.1.0 `renderBadge`, `dimOpacity` and D-26 save timing.
- Produces: none for later tasks.

**Layout, from images 12 to 14 and 18:**
- **Thumbnail effect:** one radio group, a `fieldset` whose legend "Thumbnail effect" is visually hidden. It holds three card labels, each wrapping a visually hidden radio:
  - **Dim:** the CSS sample thumbnail, dimmed by `dimOpacity(strength)`, with the badge;
  - **Badge only:** the same sample with the badge;
  - **Hide:** an empty dashed frame.

  The name sits under each card. The checked card is lime and the others surface, with radius 14.
- **Sample thumbnail:** draw it once with CSS (no `<img>`, no `src`, no remote URL; SA-9) and reuse it in both cards.
- **Rows** (the label at left, the control at right, `--line` between them):
  - "Dim strength": the range and its value, "62%", in Dim only. `aria-valuetext` stays.
  - "Badge text": the field.
  - "Badge color": four round radio swatches, whose accessible names are their translated names.
  - "Badge corner": a `.seg`.

  With Hide, none of these rows shows, and "The card leaves the page and the next ones take its place." shows under the cards.
- **Corners:** the visible labels come from `strings.json` ("Alto esq." and so on in Portuguese). Each option has its full name as accessible text: in English the same as the visible label; in Portuguese "Alto à esquerda", "Alto à direita", "Baixo à esquerda" and "Baixo à direita" ([Proposed], §11).
- **Badge text field (D-34):**
  - while `badgeText` is `null`, the field's value is `badgeLabel(settings).text`, and it changes with the language;
  - an edit saves the typed string, 300 ms after the last key; an empty field saves `''`;
  - `maxlength` is 18;
  - a storage echo never overwrites the field while it has focus (0.1.0).

- [ ] **Step 1: Write the failing tests**

`appearance.test.ts`:
- **Cards:**
  - one radio group with three radios named Dim, Badge only and Hide (Esmaecer, Só selo and Ocultar in Portuguese);
  - choosing a card saves `mode`, and the checked card has the selected class;
  - the Dim card's sample has opacity `dimOpacity(62)`, which is 0.38, and follows the range on `input` before the save;
  - the badge in the Dim and Badge only cards follows the text, color and corner, and the Hide card has no badge.
- **Rows:**
  - the strength row shows only with Dim;
  - the badge rows show with Dim and Badge only, and are hidden with Hide;
  - the Hide note shows only with Hide.
- **Badge text:**
  - the field shows "Seen" with `null` in English and "Já vi" in Portuguese, and switches when the language is stored;
  - typing "Assistido" saves "Assistido", and after a language switch the field and the badge stay "Assistido";
  - clearing the field saves `''`, the badge shows the icon only, and its accessible name is the default text.
- **Corners:** in Portuguese the visible label is "Alto esq." and the accessible name is "Alto à esquerda".
- **Colors:** each swatch radio is named Lime, Orange, Pink or White (Limão, Laranja, Rosa or Branco).
- **No images:** the tab has no `<img>`, no `[src]` and no `url(http`.

- [ ] **Step 2: Run and see them fail**

Run: `npm test -- test/appearance.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** to the layout above.

- [ ] **Step 4: Run everything**

Run: `npx tsc --noEmit`, `npm test`, `npm run build`. Expected: all pass.

- [ ] **Step 5: Docs**

- `requirements.md` §15: SA-7 to SA-9 and D-34 become "Implemented – unverified".
- `requirements.md` §16: the corner names and the checks for images 12 to 14 and 18.
- `changelog.md`.

- [ ] **Step 6: Commit**

```bash
git add src/options src/core/strings test/appearance.test.ts requirements.md changelog.md
git commit -m "feat: Appearance with preview cards as the control, badge text per language (SA-7 to SA-9)"
```

---

### Task 8: Detection tab version 2

SD-5. SD-1 to SD-4 are restyled.

**Files:**
- Modify:
  - `src/options/detection-tab.ts`, `options.html` and `options.css`;
  - `src/core/strings/{en,pt}.ts`;
  - `test/options.test.ts` and `test/testvideo.test.ts`.

**Layout, from images 15 to 17:**
- **Switch rows:** "Link ID" with its help text, and "Video title" with its help text, with `--line` between them.
- **Where to mark:** eight checkboxes in four columns, which wrap on a narrow window, in the §3.2 order.
- **Test a video:** the mono field, with the placeholder "Paste a link or a title".
- **Examples:** "Examples" (muted), then three secondary buttons: "Link", "Title" and "Not on the list".
- **Result panel:** radius 14. It is lime for "Already seen" and surface for every other row of the §7.3 table. In it:
  - the title (17/700) and the ID (mono);
  - the title from the file;
  - the message.

  It keeps its 0.1.0 live region.

- [ ] **Step 1: Write the failing tests**

`options.test.ts`:
- the example buttons are named Link, Title and Not on the list (Link, Título and Fora da lista in Portuguese), after the text "Examples" or "Exemplos";
- each button fills the field as SD-4 says;
- the panel has the seen class for seen by link and seen by title, and the neutral class for the other rows;
- the result text follows a language switch.

`testvideo.test.ts`: the §7.3 texts in Portuguese: "Já visto" / "Reconhecido pelo ID do link.", "Fora da lista" / "Este ID não está como visto em {file}.", and "Opção desligada" / "Ligue “ID do link” para testar um link.". English keeps the curly quotes.

- [ ] **Step 2: Run and see them fail**

Run: `npm test -- test/options.test.ts test/testvideo.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** to the layout above.

- [ ] **Step 4: Run everything**

Run: `npx tsc --noEmit`, `npm test`, `npm run build`. Expected: all pass.

- [ ] **Step 5: Docs**

- `requirements.md` §15: SD-5 becomes "Implemented – unverified".
- `requirements.md` §16: the checks for images 15 to 17.
- `changelog.md`.

- [ ] **Step 6: Commit**

```bash
git add src/options src/core/strings test requirements.md changelog.md
git commit -m "feat: Detection tab with labelled examples and result panel (SD-5)"
```

---

### Task 9: Release 0.2.0

**Files:**
- Modify:
  - `package.json` and `public/manifest.json`, to version `0.2.0`;
  - `changelog.md`, moving `[Unreleased]` under `## [0.2.0] - <date>`;
  - `README.md` (languages, the light interface, what was checked in Chrome);
  - `requirements.md` (the status lines, §15 and §16);
  - `CLAUDE.md` (the code map is current).

- [ ] **Step 1: Check the release**

- Every group added on 2026-12-23 is "Implemented – unverified" or better in §15, and nothing is left `Planned`.
- §16 lists AC-11 to AC-16 (still not run), AC-18, and every [Proposed] item of the brief's version 2.
- `dist/content.js` has no `import` or `export`.
- No file in `src/` contains interface text outside `src/core/strings/`. Search for capitalized English words in string literals and `.html` text nodes, and report what you find.

- [ ] **Step 2: Run everything**

Run: `npx tsc --noEmit`, `npm test`, `npm run build`. Expected: all pass. Report the numbers.

- [ ] **Step 3: Commit**

```bash
git add package.json public/manifest.json changelog.md README.md requirements.md CLAUDE.md
git commit -m "docs: release 0.2.0 (light interface, Portuguese and English)"
```
