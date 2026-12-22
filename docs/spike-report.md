# Spike report: file access and YouTube selectors (Task 1, D-16)

Status: **file access checks run on 2026-12-22 (section 2). YouTube selectors, trimmed fixtures and the final selector list filled in on 2026-12-22 from nine captures (sections 3, 4 and 6). Still not checked in Chrome: the English UI, the dark-theme attribute, the size of the room for a 44 px button, and an ad card.** The gate rule is at the end.

Covers FA-1 to FA-6 and YT-7 of `requirements.md`. Everything here is throwaway data. The spike extension in `spike/` is local, ignored by git and never shipped.

Run date: 2026-12-22  Chrome version (`chrome://version`): not recorded  OS: Windows 11

## 1. Load the spike

1. Open `chrome://extensions` in Chrome 122 or later and turn on Developer mode.
2. Choose Load unpacked and select `D:/Workspace/Projetos/watchmark/spike`.
3. Open the extension's options page (Details > Extension options). Every button there writes a result line into the `<pre>` log, in the form `[check] call -> outcome or exact error`. Copy those lines into the Notes column.
4. The popup (toolbar icon) shows the permission state and the **Allow access** button. Its log is kept in `chrome.storage.local`, so it survives the popup closing.
5. To stop the service worker, open `chrome://serviceworker-internals`, find the spike's worker and choose Stop.
6. Use a `.md` file in an ordinary folder (Chrome refuses some system folders such as Downloads or the Desktop root for pickers; note any such refusal).

## 2. File access checks (FA-1 to FA-6)

| # | Check | How to run it | Expected per spec | Result (PASS/FAIL) | Notes / exact error |
|---|---|---|---|---|---|
| 1 | FA-1: pick and create work from the options page | Options: **Pick (1, 7)**, then in a fresh run **Create (1)**. | Both pickers open, return a handle, and the handle is stored in IndexedDB (`watchmark-spike` / `handles` / `file`). | PASS | Pick works from the options page. Create was not run. |
| 2 | FA-2: the handle survives a service-worker restart and a browser restart | After check 1, click **Read handle from IndexedDB (2)**. Stop the SW in `chrome://serviceworker-internals`, then click **queryPermission in service worker (3)**: it loads the handle inside the restarted SW, so `{perm:...}` (not `no handle in IndexedDB`) proves the handle survived. Then quit Chrome completely, reopen it and click **Read handle from IndexedDB (2)** again. | `found, kind=file, name=...` after the browser restart, and a `perm` value (no error) from the SW after the SW stop. | PASS | The handle was found after a full browser restart. The SW-stop variant was not run. |
| 3 | FA-3: the offscreen document can `queryPermission`, read and write. Record also whether `queryPermission` works in the service worker | Options: **Read via SW + offscreen (3, 4, 6)**, **Append via SW + offscreen (3)**, then **queryPermission in service worker (3)**. Open the file to confirm the appended line. | Offscreen replies `{perm:"granted", length}` for read and for append, and the line is in the file. Note separately what the SW call returns (value or exact error). | PASS | Offscreen append gave `{"perm":"granted","length":992}`. `queryPermission` in the SW returns `{"perm":"granted"}`. The options page also returns `granted`. |
| 4 | FA-4: after a browser restart, without "Allow on every visit", `queryPermission` returns `prompt` in the offscreen document and no prompt appears | Pick the file and grant once (choose "Allow this time", not "Allow on every visit"). Quit Chrome completely, reopen it, click **Read via SW + offscreen**. | `{perm:"prompt", length:null}`, and no permission prompt is shown. | PASS | After a restart: `{"perm":"prompt","length":null}`, and no prompt appeared. |
| 5 | FA-5: `requestPermission` from a popup click | Popup: **Allow access (5)** while the permission is `prompt` (the popup log shows `queryPermission` at open). The popup log is kept in storage, so if the popup closes during the prompt, reopen it and read the new `on open: queryPermission` line. | Record: does the prompt appear, does the popup close, and which value comes back (`granted`, `denied` or `prompt`)? The expected value is `granted` after the user allows. | PASS | In the popup, `requestPermission` returned `granted` and the popup stayed open. A first run found a later offscreen read, after the popup closed, returning `prompt`. Follow-up run (2026-12-22, with the offscreen document holding its handle): offscreen append gave `prompt`; the user clicked **Allow access** in the popup; then 6 offscreen reads and 9 appends all gave `granted` with the popup closed. Held while an extension page was open; how long the grant lasts with none open is not checked (see `requirements.md` §16). The option texts of Chrome's prompt were not recorded. Note: the Append button wrote test lines (`- [ ] spike append ...`) into the user's real file, so future spike runs should use Read. |
| 6 | FA-6: with "Allow on every visit", `granted` after a restart | Pick the file and grant with "Allow on every visit". Quit Chrome completely, reopen it, click **Read via SW + offscreen**. | `{perm:"granted", length:<n>}` with no prompt. | NOT CONFIRMED | `prompt` after a restart. "Allow on every visit" was either not offered or not chosen (unconfirmed). Expiry is the normal path (FA-6), and Allow access is proven by check 5. |
| 7 | After `showOpenFilePicker`, does `requestPermission({mode:'readwrite'})` in the same click work, or does it need a second click? (Task 13 depends on this) | Options: **Pick (1, 7)** with a fresh file, or after removing the existing grant (a file that already holds a grant can return `granted` with no prompt, a false PASS). The log shows `queryPermission` first, then `requestPermission` (called right after the picker, before anything else is awaited). Read the `[7]` lines. If `requestPermission` shows an error or `prompt`, click **Allow access** in the popup and note that a second click was needed. | Record the value or the exact error, and whether a prompt appeared. No spec value: this is an unknown. | PASS | `queryPermission` gave `prompt`, then `requestPermission` gave `granted` in the same click right after the picker, so one click suffices. |
| 8 | Does `chrome.tabs.query({ url: 'https://www.youtube.com/*' })` return tabs without the `tabs` permission? (Task 9's alarm depends on this) | Open a YouTube tab, then options: **Query YouTube tabs in SW (8)**. Also try with no YouTube tab open. | `count` equals the number of open YouTube tabs and `hasUrl` is `["string", ...]`. The manifest has host permission for `https://www.youtube.com/*` and no `tabs` permission. | PASS | 42 YouTube tabs came back with `url` strings, and the manifest has no `tabs` permission. |

## 3. YouTube selectors (YT-7)

Do this logged in, with the YouTube UI in English and then in Portuguese. **Done once, in Portuguese, light theme; the English UI is still to do.** Pages: Home, Subscriptions, a channel's Videos tab, a channel with members-only videos, Search, Watch (sidebar), Watch with the playlist panel, a playlist page and a Shorts shelf.

### 3.1 Count snippet

Run on each page in DevTools and paste the table below:

```js
const C = ['ytd-rich-item-renderer','ytd-video-renderer','ytd-grid-video-renderer','ytd-compact-video-renderer','ytd-playlist-video-renderer','ytd-playlist-panel-video-renderer','yt-lockup-view-model','ytm-shorts-lockup-view-model','ytm-shorts-lockup-view-model-v2'];
console.table(C.map(s => ({ s, n: document.querySelectorAll(s).length, nested: [...document.querySelectorAll(s)].filter(e => e.parentElement?.closest(C.join(','))).length })));
```

### 3.2 Counts per page

Cells are `n / nested`, copied from line 1 of each capture (`fixtures/youtube/raw/<page>.html`, one capture per column; the trimmed fixtures keep the same line 1).

Notes on the numbers:

- **UI language: not recorded.** The text in the captures is Portuguese ("Mais ações", "Só para membros", "AO VIVO"), so everything below was observed with a Portuguese UI only. The English UI was not captured.
- **Light theme only** (`dark=false` in every header).
- **The counts include leftovers from earlier pages** (see "SPA leftovers" below), so they are *not* the number of cards a page owns. For example, the Search column has 155 `ytd-rich-item-renderer` that belong to the Subscriptions feed, and the Playlist column has 200 `ytd-playlist-panel-video-renderer` that belong to the earlier Watch + playlist page.
- `nested` is how many of those elements sit inside another element of the same selector list. A `yt-lockup-view-model` is nested in 100% of the cases where it sits in a `ytd-rich-item-renderer` (Home 46 / 46). The bare lockups in the Watch sidebar are the only un-nested ones (172 - 152 = 20).

| Selector | Home | Subscriptions | Channel Videos | Channel members-only | Search | Watch sidebar | Watch + playlist panel | Playlist page | Shorts shelf |
|---|---|---|---|---|---|---|---|---|---|
| `ytd-rich-item-renderer` | 52 / 0 | 155 / 0 | 82 / 0 | 82 / 0 | 155 / 0 | 155 / 0 | 185 / 0 | 185 / 0 | 224 / 0 |
| `ytd-video-renderer` | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 19 / 0 | 19 / 0 | 19 / 0 | 19 / 0 | 19 / 0 |
| `ytd-grid-video-renderer` | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 6 / 0 | 6 / 0 | 6 / 0 | 6 / 0 | 6 / 0 |
| `ytd-compact-video-renderer` | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| `ytd-playlist-video-renderer` | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 15 / 0 | 15 / 0 |
| `ytd-playlist-panel-video-renderer` | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 200 / 0 | 200 / 0 | 200 / 0 |
| `yt-lockup-view-model` | 46 / 46 | 152 / 152 | 76 / 76 | 76 / 76 | 152 / 152 | 172 / 152 | 198 / 178 | 198 / 178 | 223 / 203 |
| `ytm-shorts-lockup-view-model` | 6 / 6 | 3 / 3 | 6 / 6 | 6 / 6 | 20 / 20 | 20 / 20 | 24 / 24 | 24 / 24 | 38 / 38 |
| `ytm-shorts-lockup-view-model-v2` | 6 / 6 | 3 / 3 | 6 / 6 | 6 / 6 | 20 / 3 | 20 / 3 | 24 / 7 | 24 / 7 | 38 / 21 |

What each page owns (inferred from the URL, the card kind, the video IDs shared between captures and the `pp=` search token in the links; the captures carry no ancestors, so this is evidence, not proof):

| Capture | Own cards | Leftovers in the same capture |
|---|---|---|
| `home` | 52 `ytd-rich-item-renderer` (46 video lockups incl. 3 mixes, 6 Shorts) | none |
| `subscriptions` | 155 `ytd-rich-item-renderer` (152 video lockups, 3 Shorts) | none found |
| `channel` | 30 `ytd-rich-item-renderer` (indexes 52 to 81, 3 of them members-only) | the first 52 cards are the Home feed |
| `members` | 30 `ytd-rich-item-renderer` (indexes 52 to 81, all 30 members-only) | the first 52 cards are the Home feed |
| `search` | 19 `ytd-video-renderer`, 6 `ytd-grid-video-renderer`, 17 bare `ytm-shorts-lockup-view-model-v2` | 155 `ytd-rich-item-renderer` (the Subscriptions feed) |
| `watch` | 20 bare compact `yt-lockup-view-model` (the sidebar) | 155 rich items (Subscriptions), 19 + 6 + 17 Search cards |
| `watch-playlist` | 200 `ytd-playlist-panel-video-renderer` and 20 bare compact `yt-lockup-view-model` (its sidebar) | 155 rich items (Subscriptions), 19 + 6 + 17 Search cards, 23 compact playlist rich items (see below) |
| `playlist` | 15 `ytd-playlist-video-renderer` | everything from the Watch + playlist capture |
| `shorts` | none: the URL is the Shorts player (`/shorts/ZgDCwx7L43U`), which is not a card | everything from the Playlist capture, plus what looks like a second Home feed that has a Shorts shelf (rich items 20 to 26 and 42 to 48) |

**SPA leftovers (finding).** YouTube is a single-page app and keeps the cards of pages you visited earlier in the DOM. Each capture is therefore a stack of pages, not one page. Consequences for Watchmark:

1. `document.querySelectorAll` on a Watch page matches 155 stale Subscriptions cards, 19 Search cards and so on. Any **per-tab count** (SP-5, the toolbar badge) that counts every matched card is inflated. Count only cards of the current page.
2. The place (§3.2, `placeFor`) must come from the page the card lives in, not from `location` alone. A leftover Home card on a Watch URL would otherwise follow the "Recommended" option. Whether leftovers sit in a hidden page container could not be checked (the captures have no ancestors): to confirm in Chrome (for example with `el.checkVisibility()` or by scoping to the visible page element).
3. The same video can be present in several leftover pages at once (for example `Fb3n5yRDu8U` is on Home, on Subscriptions and in the members list). Marking is per card, so each instance is marked on its own.
4. The 23 compact rich items that hold playlist and mix lockups (`watch-playlist`, `playlist`, `shorts`) belong to a page that was not recorded. By the links (`/playlist?list=WL`, `LL`, `PL…`, `FL…`) it was most likely `/feed/playlists`. They are the only playlist lockups in the nine files.

### 3.3 Per card kind

These values go into `src/content/selectors.ts` (YT-4) in Task 7. Every claim below was checked with a script on all matching cards in the nine raw captures (counts in parentheses; a card that appears in several captures is counted once per capture, so 1,293 lockups means instances, not distinct cards) unless it says "not found in captures". All values are for the Portuguese UI. **Class names are YouTube's generated ones and change; they are marked "(class)". Everything else is a tag, an id or an attribute.**

| Card kind (tag) | Title element (selector) | Video link (selector, how the ID is read) | Thumbnail image to dim, apart from YouTube's progress bar (PG-4) | Members-only signal, by structure or class, not text (WH-2) | Ads, mixes, playlist or collection cards: how they differ (DET-6) | Three-dot menu position, and room for a 44 px button (BT-4) |
|---|---|---|---|---|---|---|
| **Video lockup**, `yt-lockup-view-model`, wrapped in `ytd-rich-item-renderer` (Home, Subscriptions, Channel, members, Search leftovers) or bare (Watch sidebar, compact variant) | `yt-lockup-metadata-view-model h3`. Read its `title` attribute; the inner `a > span` has the same text as `textContent` (1,293 of 1,293). The attribute is the safer source. Only one `h3` per lockup (1,293 of 1,293) | First `a[href^="/watch?"]` in the card. The thumbnail `a` and the title `a` always have the same `href` (1,293 of 1,293). ID: `new URL(href, location.origin).searchParams.get('v')`. Extra params (`t`, `pp`, `list`, `start_radio`) do not change `v`. Alternative, by class: host `div` has `content-id-<id>`, equal to `v` for videos | **Dim:** `yt-thumbnail-view-model img` (exactly 1 per lockup, 1,293 of 1,293), or its wrapper `.ytThumbnailViewModelImage` (class). **Progress bar:** `yt-thumbnail-overlay-progress-bar-view-model`, inside `yt-thumbnail-bottom-overlay-view-model`, a sibling of the image wrapper, never inside it (present in 289 lockups). Dimming the `img` leaves it alone. Off-screen cards can have an `img` without `src` | `yt-badge-view-model badge-shape.ytBadgeShapeCommerce` (class), in the metadata block (`.ytContentMetadataViewModelBadge`), not in the thumbnail. The tag `yt-badge-view-model` alone is not enough: it is also used for "Dublagem automática" (`ytBadgeShapeDefault`). No class-free signal found. 268 of 1,293 lockups carry it, always with the text "Só para membros" | **Ads:** none in any capture, so no signal ("not found in captures"). A wrapper `ytd-rich-item-renderer` with no `yt-lockup-view-model` or Shorts inside is not a video card (none seen). **Mix:** `yt-collection-thumbnail-view-model` instead of a plain thumbnail (80 of 80 collections, 0 of 1,213 videos), host class `ytLockupViewModelCollectionStack2` (class), `content-id-RD…` (class), and `list=RD…&start_radio=1` in the link. **Careful:** 14 of the 52 Home cards (and many more elsewhere) are plain video lockups that also carry `list=RD<sameId>&start_radio=1` (music videos with a "start radio" link); they have a normal thumbnail and `content-id` = `v`, so they are videos. `list=RD` alone must not mean "mix". **Playlist, Liked, Watch later:** same `yt-collection-thumbnail-view-model`, `content-id-PL…/FL…/LL/WL` (class), a badge text such as "N vídeos", and often an `a[href^="/playlist?list="]` (66 of 80). **Their `href` is `/watch?v=<first video>&list=…`, so reading `v` would mark the playlist as a video:** check for `yt-collection-thumbnail-view-model` first. Live and upcoming are plain video lockups with a text badge ("AO VIVO", "Em breve") | In the metadata row, last child: `yt-lockup-metadata-view-model > div:last-child button-view-model button` (1 per lockup, 1,217 of 1,217), or `.ytLockupMetadataViewModelMenuButton button` (class). Do **not** use `button[aria-label]` or "the first button": the thumbnail hover overlay (`yt-thumbnail-hover-overlay-toggle-actions-view-model`) adds "Assistir mais tarde" and "Adicionar à fila" buttons, and the labels are translated. Wide grid card: the wrapper sits right of the title column; a 44 px button next to it is plausible, **to confirm in Chrome (sizes are not in the HTML)**. Compact sidebar card: host class `ytLockupViewModelCompact` and metadata class `ytLockupMetadataViewModelMoveLockupOverflowMenuToBottomRight` (both class): the menu is at the bottom right of the text, so assume no room and use the 32 px thumbnail button (BT-4) |
| **Shorts lockup**, `ytm-shorts-lockup-view-model-v2` containing `ytm-shorts-lockup-view-model`; wrapped in `ytd-rich-item-renderer` (Home, Subscriptions) or bare (Search shelf) | `h3 a[title]`; same text in the inner `span` (147 of 147). Read the `title` attribute | `a[href^="/shorts/"]`; all anchors in the card share one `href` (147 of 147). ID: the path segment after `/shorts/` (`new URL(href, location.origin).pathname.split('/')[2]`). Shorts are not `/watch?v=` links | **Dim:** `yt-thumbnail-view-model img`. **Progress bar:** none in any Shorts card | Not found in captures (0 of 147) | Ads: not found in captures. Mix and playlist: none seen. The old tag `ytm-shorts-lockup-view-model` is always inside `-v2` (147 of 147), so it is never the outermost card. A "Novo" text badge shows on some | `ytm-shorts-lockup-view-model > div:last-child > div:last-child button` (1 button per card, checked on the 29 Shorts of Home, Subscriptions and Search); its parent has the class `shortsLockupViewModelHostOutsideMetadataMenu` (class). Under the thumbnail, right of the title. Room for 44 px: **to confirm in Chrome**; BT-4 already says to use the 32 px thumbnail button for Shorts |
| **`ytd-rich-item-renderer`** (wrapper only) | not a card kind: use the inner lockup | not a card kind | not a card kind | not a card kind | Every rich item in the nine captures holds exactly one `yt-lockup-view-model` or one Shorts lockup (0 without, 0 with two). It is the outermost card, which is why YT-5 resolves a lockup up to its rich item. A rich item with neither inside should be ignored (this is where an ad would show up) | Menu is the inner lockup's |
| **`ytd-video-renderer`** (Search results) | `a#video-title`. Read the `title` attribute (19 of 19); the `textContent` has leading and trailing whitespace, so it must be trimmed | `a#video-title` (same `href` as `a#thumbnail`): `/watch?v=ID&pp=…`; ID from `v` | **Dim:** `a#thumbnail yt-image img` (inside `ytd-thumbnail`). **Progress bar:** `ytw-thumbnail-overlay-resume-playback-renderer` inside `#overlays`, a sibling of `yt-image`; 12 of 19 have it | Not found in captures (0 of 19). The same badge host exists (`ytd-badge-supported-renderer`) | No ads, mixes or playlist results in the Search capture (it has no playlist result). Playlist results use a different tag that was not in the capture list | `#menu ytd-menu-renderer` (inside `#title-wrapper`, right of the `h3`); button `yt-icon-button#button`. Room: to confirm in Chrome |
| **`ytd-grid-video-renderer`** (6 cards in a group on Search) | `a#video-title`; `title` attribute (6 of 6), `textContent` is clean | `a#video-title`; `v` param | `a#thumbnail yt-image img`; progress `ytw-thumbnail-overlay-resume-playback-renderer` (6 of 6) | Not found in captures | As `ytd-video-renderer` | `#details #menu ytd-menu-renderer` (below the thumbnail, right of the title). Room: to confirm in Chrome |
| **`ytd-playlist-video-renderer`** (Playlist page `/playlist?list=WL`) | `a#video-title`; `title` attribute (15 of 15); trim `textContent` | `a#video-title`: `/watch?v=ID&list=WL&index=N&pp=…`; ID from `v` (the playlist is `list`, not the video) | `a#thumbnail yt-image img`; progress `ytw-thumbnail-overlay-resume-playback-renderer` (12 of 15) | `ytd-badge-supported-renderer#badges badge-shape.ytBadgeShapeMembership` (class), 6 of 15. **A different class from the new lockup's `ytBadgeShapeCommerce`**, so the members check needs both | Not applicable: every row is a video of the playlist. No ads | `#menu ytd-menu-renderer`, last in the row. Room: to confirm in Chrome |
| **`ytd-playlist-panel-video-renderer`** (panel on Watch + playlist) | `span#video-title` (a `span`, not an `a`); `title` attribute (200 of 200); trim `textContent`. Titles in the data can contain double spaces: compare after whitespace normalisation | `a#wc-endpoint` (the row link): `/watch?v=ID&list=LL&index=N&pp=…`; ID from `v`. `a#thumbnail` has the same `href` | `a#thumbnail yt-image img`; **in this row `a#thumbnail` is a child of `#thumbnail-container` and `ytd-thumbnail` is empty**. Progress `ytw-thumbnail-overlay-resume-playback-renderer` in `#overlays` (58 of 200). The current row has the attribute `selected` | Not found in captures. Four rows have "MEMBROS" in the title text, but there is no badge: a text match would be a false signal | Not applicable (a row of the open playlist). No ads | `#menu ytd-menu-renderer`, right edge of the row; the panel is narrow, so assume no room and use the 32 px thumbnail button |

Checklist, per card kind (tick when recorded):

- [x] title element (all five kinds above)
- [x] video link (all five kinds above)
- [x] thumbnail image element to dim, kept apart from YouTube's progress bar (all five kinds above; Shorts have no progress bar)
- [x] members-only signal by structure or class, not text: found for the video lockup (`ytBadgeShapeCommerce`) and `ytd-playlist-video-renderer` (`ytBadgeShapeMembership`); **not found** for Shorts, `ytd-video-renderer`, `ytd-grid-video-renderer` and the panel row. Both signals depend on a class name
- [x] how ads differ: **not found in captures.** No ad card exists in any of the nine files (no ad tag, no "Patrocinado" or "Anúncio" text). The structural rule "a rich item without a video or Shorts lockup inside is not a video" would skip one
- [x] how mixes differ: `yt-collection-thumbnail-view-model` and `content-id-RD…`. A video link that merely carries `list=RD…&start_radio=1` is a video
- [x] how playlist or collection cards differ: `yt-collection-thumbnail-view-model`, `content-id-PL…/FL…/LL/WL`, `a[href^="/playlist?list="]`; their `/watch?v=` link is the first video, not the playlist
- [x] where the three-dot menu sits (selector given per kind). Whether a 44 px button fits: **not decidable from HTML**, to confirm in Chrome. Assumed: yes in the wide grid card, no in the compact sidebar card, the panel row and Shorts
- [ ] the attribute YouTube's dark theme sets on `<html>`: **not captured**, see below

Dark theme attribute on `<html>` (name and value, light and dark): not captured (light theme only; every header says `dark=false`, and the capture script read only a flag, not the attribute name). YouTube is known to set `dark` on `<html>`; to confirm in Chrome.

Other things seen that Task 7 should know:

- **A video can appear as a progress-bar card.** 289 lockups and many legacy rows carry a progress bar (the user's own watch progress). It is unrelated to Watchmark and must not be touched (PG-4).
- **The `ytd-compact-video-renderer` tag is absent from all nine captures** (0 everywhere). The Watch sidebar uses bare compact `yt-lockup-view-model` now. Keeping the selector costs nothing, but it was never observed.
- **Titles in the new lockup are in `h3[title]`, in the legacy cards in `#video-title[title]`.** The attribute holds the exact title; legacy `textContent` has surrounding whitespace.
- **No `ytd-rich-item-renderer` is nested in another one** (0 in every column), and a `yt-lockup-view-model` inside a rich item is its direct child. The outermost-card rule of YT-5 is therefore "rich item if there is one, else the bare lockup".

## 4. HTML samples (fixtures)

The nine originals were captured with a script that took every top-level card on the page (cards not nested in another card of the list) and wrote them one after another, after a first line `<!-- URL | dark=… | [[selector, count, nested], …] -->`. They are 0.4 to 4.5 MB each (about 18 MB), so they live in `fixtures/youtube/raw/`, which is ignored by git (`.gitignore`) and kept on disk. They are test data only and are never shipped (SA-6). Tasks 7, 8 and 11 test against the trimmed files below, which keep the card markup exactly as captured (cut out of the originals by text position, not re-serialised) and keep line 1 unchanged.

Rules used for trimming: the page's own cards only, 3 to 6 per file, plus a few extra where a required variety was needed. The exceptions, all marked below, are the playlist lockups (no page of the nine owns one) and the Shorts shelf (the Shorts capture owns no cards).

| File | Page | Cards kept (trimmed) | Size |
|---|---|---|---|
| `fixtures/youtube/home.html` | Home | 6 `ytd-rich-item-renderer`: a plain video lockup; a video with a progress bar and `list=RD…&start_radio=1` (not a mix); a **Mix** (`yt-collection-thumbnail-view-model`); a live video ("AO VIVO"); a **Shorts** (v2 in a rich item); a **members-only** video | 47 KB |
| `fixtures/youtube/subscriptions.html` | Subscriptions | 5 `ytd-rich-item-renderer`: a plain video; a video with `list=RD…`; a live video; a members-only video with a progress bar; a Shorts | 36 KB |
| `fixtures/youtube/channel.html` | A channel's Videos tab | 4 `ytd-rich-item-renderer`, all own: three with a progress bar, one without; one of them members-only | 25 KB |
| `fixtures/youtube/members.html` | Same URL as `channel.html` (the members-only list; the URL does not change, so it was most likely the channel's "Só para membros" filter) | 4 `ytd-rich-item-renderer`, all **members-only** (3 with a progress bar, 1 without) | 26 KB |
| `fixtures/youtube/search.html` | Search results | 2 `ytd-video-renderer` (one with a progress bar), 1 `ytd-grid-video-renderer`, 2 bare `ytm-shorts-lockup-view-model-v2` (one with a "Novo" badge). No playlist result exists in the capture. About 20 KB per `ytd-video-renderer`, the largest card kind | 60 KB |
| `fixtures/youtube/watch.html` | Watch page sidebar | 4 bare compact `yt-lockup-view-model` (two members-only, with and without a progress bar). No mix in the sidebar | 31 KB |
| `fixtures/youtube/watch-playlist.html` | Watch page with the playlist panel | 3 `ytd-playlist-panel-video-renderer` (the `selected` row, a watched row, a "LIVE PARA MEMBROS" row without a badge) and 2 bare compact `yt-lockup-view-model` from its sidebar (one plain, one members-only). Each panel row is about 10 to 16 KB | 52 KB |
| `fixtures/youtube/playlist.html` | A playlist page (`?list=WL`) | 3 `ytd-playlist-video-renderer` (members-only with a progress bar, a progress bar, plain), then **3 leftover compact `ytd-rich-item-renderer`: a Liked-videos collection, a playlist, a Mix** (the only playlist and compact-mix lockups in the nine files; their page was not recorded) | 66 KB |
| `fixtures/youtube/shorts.html` | A Shorts shelf (capture URL is the Shorts player) | 3 `ytd-rich-item-renderer` Shorts, all leftovers from what looks like a second Home feed (the URL's own Short `ZgDCwx7L43U` is one of them; one has a "Novo" badge). The Shorts player page owns no cards | 13 KB |

Across all nine files together, the set must contain at least:

- [ ] one ad: **missing.** None of the nine captures contains an ad (searched for ad tags, "Patrocinado", "Anúncio", "Sponsored"). Nothing to add without a new capture of a page that shows one
- [x] one mix: present in `home.html` (the third card, "Mix de Música country", `yt-collection-thumbnail-view-model`) and, compact, in `playlist.html`
- [x] one playlist card: present only as a **leftover** in `playlist.html` (a Liked-videos collection and a `PL…` playlist). No page of the nine owns a playlist lockup, and the Search capture has no playlist result
- [x] one members-only card: present in `members.html` (all four), and in `home.html`, `subscriptions.html`, `channel.html`, `watch.html`, `watch-playlist.html` and, with the other class, `playlist.html`
- [x] one Shorts card: present in `home.html`, `subscriptions.html`, `search.html` (bare) and `shorts.html`
- [x] one newer card nested in an older container: present in every `ytd-rich-item-renderer` fixture (`yt-lockup-view-model` inside `ytd-rich-item-renderer`; `ytm-shorts-lockup-view-model` inside `-v2` inside a rich item)

## 5. Gate

- If FA-1 to FA-6 do not behave as spec §9.1 says, **stop and report to the user**. Do not choose another approach alone.
- Otherwise, write the final selector list at the end of this report, then add the spike's results to `requirements.md` §16: close the items it verified and keep the rest.

Gate outcome: File access gate passed on 2026-12-22, including check 5 (PASS after the follow-up run). YouTube selectors, fixtures and the selector list recorded on 2026-12-22 (Portuguese UI, light theme); an ad sample and the live checks listed in the status line are still open.

## 6. Final selector list

For `src/content/selectors.ts` (YT-4). Observed on the Portuguese UI, light theme, 2026-12-22 (YT-7: confirm on the live site in English and in dark theme before shipping). Tags, ids and attributes come first; **every selector marked "CLASS" depends on a YouTube-generated class name** and is the first thing to break. Where a tag-based alternative exists it is listed and preferred.

Cards (the outermost element is the card, YT-5):

| Selector | Card kind | Why / notes |
|---|---|---|
| `ytd-rich-item-renderer` | Wrapper of a video lockup or a Shorts lockup (Home, Subscriptions, Channel, Search leftovers) | Outermost card; never nested in itself. Use it only if it contains a lockup or a Shorts lockup, otherwise ignore it (this is where an ad would be) |
| `yt-lockup-view-model` | Video, Mix, Playlist, Liked/Watch later (all share the tag) | The only tag for the new cards. Outermost only when **not** inside `ytd-rich-item-renderer` (Watch sidebar, compact) |
| `ytm-shorts-lockup-view-model-v2` | Shorts | Outermost Shorts element when bare (Search shelf). The inner `ytm-shorts-lockup-view-model` is always nested in it, so do not select it as a card |
| `ytd-video-renderer` | Search result | Legacy, id-based inside |
| `ytd-grid-video-renderer` | Group on Search | Legacy |
| `ytd-playlist-video-renderer` | Row of a playlist page | Legacy |
| `ytd-playlist-panel-video-renderer` | Row of the Watch playlist panel | Legacy |
| `ytd-compact-video-renderer` | Old sidebar card | Never seen in the captures; harmless to keep |

Inside a card:

| Selector | Used for | Why / notes |
|---|---|---|
| `yt-lockup-metadata-view-model h3` (read `title` attribute) | Title, video lockup | Tag-based. `h3[title]` equals the visible text in every lockup |
| `h3 a[title]` inside `ytm-shorts-lockup-view-model-v2` (read `title`) | Title, Shorts | Tag and attribute only |
| `#video-title` (read `title`; trim `textContent`) | Title, all four legacy kinds (`a` in three, `span` in the panel row) | Id-based; stable for years |
| `a[href^="/watch?"]`, then `searchParams.get('v')` | Video ID, lockups and legacy cards | Thumbnail and title anchors always have the same `href`. Use `a#wc-endpoint` for the panel row (or the same generic selector) |
| `a[href^="/shorts/"]`, ID = path segment 2 | Video ID, Shorts | Different shape from `/watch?v=` |
| `yt-collection-thumbnail-view-model` | **Not a video**: Mix, playlist, Liked, Watch later | Tag-based and exact (80 of 80 collections, 0 of 1,213 videos). Check it before reading `v`. Do **not** use `list=RD…` in the href: plain videos carry it too |
| `yt-thumbnail-view-model img` | Image to dim, video lockup and Shorts | One per card; the progress bar is outside it. Tag-based |
| `.ytThumbnailViewModelImage` (CLASS) | Same, as the image wrapper | Only if dimming the `img` is not enough |
| `a#thumbnail yt-image img` | Image to dim, legacy cards | Id and tags. In the panel row `a#thumbnail` is a child of `#thumbnail-container` |
| `yt-thumbnail-overlay-progress-bar-view-model` | YouTube's progress bar (leave alone, PG-4), lockups | Tag-based |
| `ytw-thumbnail-overlay-resume-playback-renderer` | YouTube's progress bar (leave alone, PG-4), legacy cards | Tag-based |
| `yt-badge-view-model badge-shape.ytBadgeShapeCommerce` (CLASS) | **Members-only**, video lockup | The only signal found; the tag `yt-badge-view-model` alone also marks "Dublagem automática". If it stops matching, treat the card as a regular one (WH-2) |
| `ytd-badge-supported-renderer#badges badge-shape.ytBadgeShapeMembership` (CLASS) | **Members-only**, `ytd-playlist-video-renderer` | Different class from the one above; seen only in that tag |
| `yt-lockup-metadata-view-model > div:last-child button-view-model button` | Three-dot menu, video lockup | Tag-based, exactly one per lockup. Never `button[aria-label]`: translated, and the hover overlay adds two more buttons |
| `.ytLockupMetadataViewModelMenuButton` (CLASS) | Same, as the menu wrapper | Convenient as an insertion point (put the Watchmark button before it) |
| `ytm-shorts-lockup-view-model > div:last-child > div:last-child button` | Three-dot menu, Shorts | Tag-based. Its parent has class `shortsLockupViewModelHostOutsideMetadataMenu` (CLASS) |
| `#menu ytd-menu-renderer` | Three-dot menu, legacy cards | Id and tag |
| `[selected]` on `ytd-playlist-panel-video-renderer` | The row that is playing | Attribute; useful for tests, not required |

Not available from the captures: an ad signal (none captured), a members-only signal for Shorts, `ytd-video-renderer`, `ytd-grid-video-renderer` and the panel row, the `<html>` dark-theme attribute (known to be `dark`; to confirm), button sizes (44 px room, to confirm in Chrome), and the English UI.

Open question for Task 7 and the owner (DET-6): video lockups with a `list=RD<sameId>&start_radio=1` link (music videos with a "start radio" link, 14 of the 52 Home cards) look like ordinary videos (normal thumbnail and title, `content-id` = `v`). Recommended: treat them as videos and read `v`. Only cards with `yt-collection-thumbnail-view-model` are mixes.
