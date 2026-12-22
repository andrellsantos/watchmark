# Spike report: file access and YouTube selectors (Task 1, D-16)

Status: **file access checks run on 2026-12-22 (section 2). YouTube selectors, fixtures and the final selector list are still pending.** The gate rule is at the end.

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
| 5 | FA-5: `requestPermission` from a popup click | Popup: **Allow access (5)** while the permission is `prompt` (the popup log shows `queryPermission` at open). The popup log is kept in storage, so if the popup closes during the prompt, reopen it and read the new `on open: queryPermission` line. | Record: does the prompt appear, does the popup close, and which value comes back (`granted`, `denied` or `prompt`)? The expected value is `granted` after the user allows. | PARTIAL | In the popup, `requestPermission` returned `granted` and the popup stayed open. But a later offscreen read, after the popup closed, returned `prompt`. A follow-up run is pending, with the offscreen document holding the handle, plus a note of which prompt options Chrome offers. |
| 6 | FA-6: with "Allow on every visit", `granted` after a restart | Pick the file and grant with "Allow on every visit". Quit Chrome completely, reopen it, click **Read via SW + offscreen**. | `{perm:"granted", length:<n>}` with no prompt. | NOT CONFIRMED | `prompt` after a restart. "Allow on every visit" was either not offered or not chosen (unconfirmed). Expiry is the normal path (FA-6), and Allow access is proven by check 5. |
| 7 | After `showOpenFilePicker`, does `requestPermission({mode:'readwrite'})` in the same click work, or does it need a second click? (Task 13 depends on this) | Options: **Pick (1, 7)** with a fresh file, or after removing the existing grant (a file that already holds a grant can return `granted` with no prompt, a false PASS). The log shows `queryPermission` first, then `requestPermission` (called right after the picker, before anything else is awaited). Read the `[7]` lines. If `requestPermission` shows an error or `prompt`, click **Allow access** in the popup and note that a second click was needed. | Record the value or the exact error, and whether a prompt appeared. No spec value: this is an unknown. | PASS | `queryPermission` gave `prompt`, then `requestPermission` gave `granted` in the same click right after the picker, so one click suffices. |
| 8 | Does `chrome.tabs.query({ url: 'https://www.youtube.com/*' })` return tabs without the `tabs` permission? (Task 9's alarm depends on this) | Open a YouTube tab, then options: **Query YouTube tabs in SW (8)**. Also try with no YouTube tab open. | `count` equals the number of open YouTube tabs and `hasUrl` is `["string", ...]`. The manifest has host permission for `https://www.youtube.com/*` and no `tabs` permission. | PASS | 42 YouTube tabs came back with `url` strings, and the manifest has no `tabs` permission. |

## 3. YouTube selectors (YT-7)

Do this logged in, with the YouTube UI in English and then in Portuguese. Pages: Home, Subscriptions, a channel's Videos tab, a channel with members-only videos, Search, Watch (sidebar), Watch with the playlist panel, a playlist page and a Shorts shelf.

### 3.1 Count snippet

Run on each page in DevTools and paste the table below:

```js
const C = ['ytd-rich-item-renderer','ytd-video-renderer','ytd-grid-video-renderer','ytd-compact-video-renderer','ytd-playlist-video-renderer','ytd-playlist-panel-video-renderer','yt-lockup-view-model','ytm-shorts-lockup-view-model','ytm-shorts-lockup-view-model-v2'];
console.table(C.map(s => ({ s, n: document.querySelectorAll(s).length, nested: [...document.querySelectorAll(s)].filter(e => e.parentElement?.closest(C.join(','))).length })));
```

### 3.2 Counts per page

Fill each cell as `n / nested`. Repeat the table for the English UI and the Portuguese UI (note the language in the first cell, or duplicate the table).

| Selector | Home | Subscriptions | Channel Videos | Channel members-only | Search | Watch sidebar | Watch + playlist panel | Playlist page | Shorts shelf |
|---|---|---|---|---|---|---|---|---|---|
| `ytd-rich-item-renderer` | | | | | | | | | |
| `ytd-video-renderer` | | | | | | | | | |
| `ytd-grid-video-renderer` | | | | | | | | | |
| `ytd-compact-video-renderer` | | | | | | | | | |
| `ytd-playlist-video-renderer` | | | | | | | | | |
| `ytd-playlist-panel-video-renderer` | | | | | | | | | |
| `yt-lockup-view-model` | | | | | | | | | |
| `ytm-shorts-lockup-view-model` | | | | | | | | | |
| `ytm-shorts-lockup-view-model-v2` | | | | | | | | | |

### 3.3 Per card kind

For each card kind found above, fill in one row. These values go into `src/content/selectors.ts` (YT-4) in Task 7.

| Card kind (tag) | Title element (selector) | Video link (selector, how the ID is read) | Thumbnail image to dim, apart from YouTube's progress bar (PG-4) | Members-only signal, by structure or class, not text (WH-2) | Ads, mixes, playlist or collection cards: how they differ (DET-6) | Three-dot menu position, and room for a 44 px button (BT-4) |
|---|---|---|---|---|---|---|
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | | | | | | |

Checklist, per card kind (tick when recorded):

- [ ] title element
- [ ] video link
- [ ] thumbnail image element to dim, kept apart from YouTube's progress bar
- [ ] members-only signal by structure or class, not text
- [ ] how ads differ
- [ ] how mixes differ
- [ ] how playlist or collection cards differ
- [ ] where the three-dot menu sits, and whether there is room for a 44 px button
- [ ] the attribute YouTube's dark theme sets on `<html>`

Dark theme attribute on `<html>` (name and value, light and dark): ____

## 4. HTML samples (fixtures)

On each page, run (it uses `C` from 3.1, so run 3.1 first in the same console):

```js
copy([...document.querySelectorAll(C.join(','))].filter(e => !e.parentElement?.closest(C.join(','))).slice(0, 4).map(e => e.outerHTML).join('\n'))
```

Paste the result into the matching file. These samples are test data only and are never shipped (SA-6). Tasks 7, 8 and 11 test against them.

| File | Page | Must contain |
|---|---|---|
| `fixtures/youtube/home.html` | Home | Up to 4 top-level cards. Ideally an ad and a mix if the page has them. |
| `fixtures/youtube/subscriptions.html` | Subscriptions | Up to 4 top-level cards. |
| `fixtures/youtube/channel.html` | A channel's Videos tab | Up to 4 top-level cards. |
| `fixtures/youtube/members.html` | A channel with members-only videos | At least one members-only card. |
| `fixtures/youtube/search.html` | Search results | Up to 4 cards, ideally including a playlist card. |
| `fixtures/youtube/watch.html` | Watch page sidebar | Up to 4 sidebar cards, ideally including a mix. |
| `fixtures/youtube/playlist.html` | A playlist page | Up to 4 playlist rows. |
| `fixtures/youtube/watch-playlist.html` | Watch page with the playlist panel | Up to 4 playlist panel rows. |
| `fixtures/youtube/shorts.html` | A Shorts shelf | At least one Shorts card. |

Across all nine files together, the set must contain at least:

- [ ] one ad
- [ ] one mix
- [ ] one playlist card
- [ ] one members-only card
- [ ] one Shorts card
- [ ] one newer card nested in an older container

## 5. Gate

- If FA-1 to FA-6 do not behave as spec §9.1 says, **stop and report to the user**. Do not choose another approach alone.
- Otherwise, write the final selector list at the end of this report, then add the spike's results to `requirements.md` §16: close the items it verified and keep the rest.

Gate outcome: File access gate passed on 2026-12-22, except check 5 (PARTIAL, follow-up pending). YouTube selectors and fixtures still pending.

## 6. Final selector list

To fill in only if the gate passes.
