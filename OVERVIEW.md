# myfaveTT — Architecture & Process Overview

`myfaveTT` is a Manifest V3 Chrome extension that lets a signed-in TikTok user
export their **Likes**, **Favorites/Bookmarks**, and (via a companion
"supplement" extension) videos from **accounts they follow** to a local
folder as MP4 + JPEG cover files, using the browser's File System Access API.

The repository itself is small — it is the *thin client* half of the
product. The actual settings/progress UI lives on two remote hosted
single‑page apps (`https://ui.myfavett.com` and `https://resync.myfavett.com`)
that are loaded into iframes at runtime; this repo only ships the extension
shell, the TikTok-page bridge script, and the local storage/download engine.

All the JavaScript here is a **minified production bundle** (single-letter
identifiers, private-field emulation helpers, an inlined `idb` clone and a
hand-rolled `lodash.debounce`). There is no build config, `package.json`, or
source map in the repo — what you see is what ships.

---

## 1. File map

| File | Runs in | Role |
|---|---|---|
| `manifest.json` | — | MV3 manifest: declares the background worker, the TikTok content script, and web-accessible resources. |
| `b.js` | Background service worker | Fires the on-install welcome tab, opens `tiktok.com` on toolbar click, and sniffs outgoing request headers to TikTok's own "liked videos" API for diagnostics. |
| `c.js` | Content script (isolated world, `tiktok.com/`, `/explore`, `/foryou`) | Bootstraps the extension on TikTok's own pages: injects `s.js` into the page's *main world* and mounts a sidebar `<iframe>` (`rl.html`). |
| `s.js` | Page **main world** on tiktok.com (injected `<script type=module>`) | The engine: talks to TikTok's private REST APIs with the page's own cookies, keeps a local IndexedDB cache, reads/writes the user's chosen folder via the File System Access API, and relays everything to/from the sidebar UI. |
| `rl.html` + `r.js` | Sandboxed extension iframe (`myfaveTT` sidebar) | Hosts two nested iframes — the real UI at `ui.myfavett.com` and a helper at `resync.myfavett.com` — and pumps `postMessage` traffic between the TikTok page, `s.js`, and those two remote origins. |
| `style.css` | tiktok.com | Reserves a 390px strip on the left of the TikTok page for the sidebar and pins the sidebar frame. |
| `icon-256.png`, `_metadata/verified_contents.json` | — | Toolbar icon; Chrome Web Store signing metadata (auto-generated, not authored). |

---

## 2. How the pieces connect

```
tiktok.com page
 ├─ c.js (content script, isolated world)
 │    ├─ injects ───────────────► s.js (runs in the PAGE's own JS context)
 │    └─ mounts <aside id="myfaveTT-container"><iframe rl.html></aside>
 │
 rl.html (extension-origin iframe, loaded by c.js)
 └─ r.js
      ├─ <iframe id="ui">     → https://ui.myfavett.com       (the real UI)
      └─ <iframe id="resync"> → https://resync.myfavett.com   (hidden helper)

background service worker (b.js)
 └─ chrome.webRequest.onSendHeaders on https://*.tiktok.com/api/post/item_list/*
      → BroadcastChannel("myfaveTT")  → picked up by s.js
```

Because `s.js` is injected as a `<script type="module">` directly into the
TikTok page (not the isolated content-script world), it runs **with the
page's own `window`, cookies, and session** — so its `fetch()` calls to
TikTok's private JSON APIs are indistinguishable from the site's own requests
and don't need a separate login step.

### The message bus

Every actor talks over `window.postMessage`/`BroadcastChannel`, tagged with a
numeric `direction`:

- `0` — background worker → page (`b.js` broadcasting captured request headers)
- `2` — sidebar (`rl.html`) → `ui.myfavett.com`
- `3` — `ui.myfavett.com` → sidebar → TikTok page (`s.js`)
- `6` / `7` — sidebar ↔ `resync.myfavett.com`
- `12` — TikTok page ↔ sidebar handshake (e.g. "already open in another tab")

`r.js` (inside `rl.html`) is essentially a **message router**: it forwards
`direction: 2` payloads to the `ui` iframe, `direction: 6` to the `resync`
iframe, and relabels anything coming back from either of those (`3` / `7`)
before bouncing it up to the parent TikTok page, where `s.js`'s central
dispatcher `no(type, payload)` acts on it (pick folder, start a Likes run,
save a preference, navigate, etc.).

---

## 3. `s.js`: the engine, in more detail

### 3.1 Local storage: two layers

1. **IndexedDB** (`openDB`-style wrapper reimplemented inline, DB name
   `myfaveTT`, versioned 0→3) — small/fast state: `likesCache`,
   `followingCache`, `following`, and a `misc` key/value store (used e.g. to
   remember the last-used archive folder handle across sessions).
2. **The user's chosen folder**, granted once via
   `showDirectoryPicker({ mode: "readwrite" })` and persisted as a
   `FileSystemDirectoryHandle` in IndexedDB so permission can be re-requested
   on later visits without re-picking. Inside it:
   - `data/Likes/{videos,covers}/<id>.{mp4,jpg}`
   - `data/Favorites/{videos,covers}/<id>.{mp4,jpg}`
   - `data/Following/<authorId>/{videos,covers}/<id>.{mp4,jpg}`
   - photo posts, in the same category folder: `photos/<id>/<n>.<ext>` and `audio/<id>.mp3`
   - `data/.appdata/db_*.js` — the actual database, serialized as JS files
     (see below), plus rotating daily backups (pruned to the last 10, unless
     it detects it's running as the developer's own account) and
     auto-generated readmes/`Archive.html`/`app.js` pushed down from the
     remote UI.

### 3.2 The "database" is a JS file, not JSON

State (`likes`, `bookmarked`, `following`, `authors`, `videos`,
`videoDescriptions`, plus a `schemaVersion`) is split across six logical
tables and flushed to disk as separate files (`db_likes.js`,
`db_authors.js`, `db_following.js`, `db_videos.js`, `db_texts.js`,
`db_bookmarked.js`). Each is written either as:
- human-readable: `` window.db=String.raw`{...json...}`; `` (a
  `usePlainTextDb` preference), or
- compact: `window.db_base64="<gzip+base64>";`

`Set`s are round-tripped through arrays, and a couple of "poison" substrings
(`` ` `` and `${`) are escaped so the raw-string form never breaks. A
`schemaVersion` migration ladder (`Yt`, versions 1→7) upgrades old on-disk
databases in place the first time they're loaded (e.g. splitting video
descriptions out of the video table, introducing the Bookmarked/Favorites
table). Writes are heavily **debounced** per table (5s for the user's own
account for snappier local testing, 35–60s otherwise) so a fast scroll/like
session doesn't hammer disk I/O; a `.crswap` temp-file sweep runs on startup
to clean up any writes interrupted by a crash.

### 3.3 Talking to TikTok

A small URL-builder class wraps TikTok's own private endpoints, filling in
the same query parameters TikTok's own web client sends (`aid`,
`device_platform`, `app_language`, `browser_*`, `verifyFp` pulled from the
`s_v_web_id` cookie, A/B-test bucket string, etc.), pulled from
`window.SIGI_STATE` / `window.__UNIVERSAL_DATA_FOR_REHYDRATION__` / a
`/node-webapp/api/common-app-context` fallback fetch:

- `favorite/item_list/` — Likes
- `user/collect/item_list/` — Favorites/Bookmarks
- `user/list/` — accounts the user follows
- `post/item_list/` — a given author's own posts (used for the Following export)
- `user/detail/` — resolve a profile

Paging is cursor-based; results are merged into the IndexedDB/folder-backed
tables incrementally so a run can be interrupted and resumed.

### 3.4 Downloading a single video

For every item queued, an internal object (`class un`) does two fetches in
parallel:
1. `fetch(cover)` → must be `image/*`, written straight to `.../covers/<id>.jpg`.
2. `fetch(bestQuality.url, { credentials: "include" })` (15s connect timeout,
   100s hard abort) → must be `video/mp4` with a known `Content-Length`
   (a `206 Partial Content` or missing length is treated as "too large,
   skip"). A `403` is treated as a rate-limit/auth signal: it's counted, and
   after 7 consecutive rejections outside of a Following run the extension
   raises an error to pause itself rather than hammering TikTok.

The downloaded video bytes are **not** written to disk directly from the
page context — they're handed off (`please_resync_this_video`) through the
sidebar to the hidden `resync.myfavett.com` iframe, which posts back a
`resynced` message with the same bytes; only then are they actually written
into the folder and the in-memory DB updated (download counters, "in
folder" sets, progress pings back to the UI every 50 items). This extra hop
through a same-origin-with-itself remote iframe is presumably there for
crash/consistency bookkeeping done by the hosted app rather than for the
extension code itself.

A photo post (an item with `imagePost`, such as
`tiktok.com/@user/photo/<id>`) used to be dropped by the list filters. It is
now kept in Likes, Favorites, and Following runs. The same downloader fetches
the cover, then each slide (trying every URL on that slide until one returns
`image/*`), then `music.playUrl` when it is present. A failed music fetch
does not fail the post. The slide and audio bytes skip the resync hop and are
written as `photos/<id>/<n>.<ext>` and, when the music arrived,
`audio/<id>.mp3`. The video record gains `isPhoto`, `photoCount`,
`photoExts`, and `hasAudio`. `size` is the total of those files. An id already
in `downloaded` or `inFolder` is not fetched again. The offline viewer shows
the slides as a carousel with the music, and links to the `/photo/` URL.

### 3.5 Captcha & backoff

A small state object tracks TikTok surfacing a captcha challenge
mid-scrape; the UI is told to pause, and a `captcha_solved` message from the
user (routed back through the same bus) resumes the run. Repeated `403`s (see
above) trigger the same kind of soft-pause independent of an explicit
captcha signal.

---

## 4. The background worker (`b.js`)

Deliberately minimal:
- `onInstalled` → opens the onboarding page on the hosted UI.
- toolbar icon click → opens `tiktok.com`.
- `webRequest.onSendHeaders` on `.../api/post/item_list/*` GET requests
  (skipping the extension's own requests and anything asking for CSV) →
  broadcasts the captured request headers/URL over
  `BroadcastChannel("myfaveTT")`. This is read by `s.js` purely to detect
  when the *live* API origin TikTok's own client is using has drifted from
  what the extension assumed (e.g. `www` vs `us` vs `m.tiktok.com`), for
  diagnostics/telemetry (`captured_url` events) rather than to steal
  cookies — the extension already runs with page-native `fetch` credentials.

`host_permissions` is scoped to exactly that one endpoint, and the only
extension `permissions` requested is `webRequest` — there's no
`downloads`, `cookies`, or broad host access; all disk I/O goes through the
File System Access handle the user explicitly grants, not the
`chrome.downloads` API.

---

## 5. Summary of the end-to-end flow

1. User installs, lands on `ui.myfavett.com?route=on-install` for onboarding.
2. User opens `tiktok.com` and signs in; `c.js` fires, injecting `s.js` into
   the page and mounting the sidebar.
3. The sidebar's remote UI asks the page (via the postMessage bus) for login
   status; `s.js` resolves the current profile from TikTok's own hydrated
   state.
4. User picks (or the extension re-requests permission on) a local folder
   via `showDirectoryPicker`; `s.js` loads/migrates any existing on-disk
   database from that folder.
5. User starts a Likes / Favorites / Following export from the remote UI;
   `s.js` pages through the matching TikTok API, queues each video, fetches
   cover + best-quality MP4 with the page's own session, and (via the
   `resync` iframe hop) writes both files under `data/<Category>/...`,
   updating its on-disk JS "database" and pinging the UI with live counts.
6. 403s/captchas pause the run and surface a prompt; the user can resume.
7. Everything is periodically snapshotted to disk (debounced) and rotated
   into dated backups so an interrupted run never loses prior progress.
