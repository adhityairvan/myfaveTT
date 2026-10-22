# Browsing saved videos

Browsing saved videos happens in a local page, `Archive.html`, inside the folder the user picked. The TikTok sidebar only downloads and writes that folder. It does not show the library.

## How the user gets there

After a folder is chosen, the extension writes the viewer into it. The hosted sidebar fetches `dev-spa/ui/assets/app.c8d684ce.js` and sends the file contents over the message bus (`static_assets_to_be_put_in_archive_folder`). `s.js` then saves them as:

- `Archive.html` at the folder root
- `data/.appdata/app.js` (the viewer itself)

The user opens `Archive.html` in any browser (Chrome, Edge, Firefox, Safari). It is a `file://` page. After a Following download finishes, the sidebar says to look in `Archive.html` in that folder.

`Archive.html` is a thin shell. It mounts React into `<div id="archive">` by loading `data/.appdata/app.js`. If that script never runs, a fallback appears after one second and explains the usual causes: the folder is on a flash drive or a cloud-synced location, a browser is blocking the local script, or `app.js` was removed (Windows Defender has done this).

## What is on disk

```
<chosen folder>/
  Archive.html
  instruction.txt
  data/
    Likes/
      videos/<tiktokId>.mp4
      covers/<tiktokId>.jpg
      photos/<tiktokId>/<n>.<ext>   (photo posts only)
      audio/<tiktokId>.mp3          (photo posts, when the music downloaded)
    Favorites/
      videos/<tiktokId>.mp4
      covers/<tiktokId>.jpg
      photos/<tiktokId>/<n>.<ext>
      audio/<tiktokId>.mp3
    Following/
      Avatars/small_<authorId>.jpg
      Avatars/large_<authorId>.jpg
      <authorId>/
        videos/<tiktokId>.mp4
        covers/<tiktokId>.jpg
        photos/<tiktokId>/<n>.<ext>
        audio/<tiktokId>.mp3
    .appdata/
      app.js
      db_likes.js
      db_authors.js
      db_videos.js
      db_texts.js
      db_following.js
      db_bookmarked.js
      facts.json
      How db works.txt
      backups/<YYYY-MM-DD>/   (rolling, last 10 days)
```

Media files are named with the TikTok id, not the caption. Captions can be empty, too long, or contain characters that are illegal in a filename, and people rename themselves, so the viewer builds a video path as `data/<category>/videos/<id>.mp4`. A photo post instead uses `photos/<id>/1.jpg`, `photos/<id>/2.jpg`, and so on, plus `audio/<id>.mp3` when the background music downloaded. The filename column shows `N photos` for those rows.

The catalog is those six `db_*.js` files, not IndexedDB. IndexedDB (`myfaveTT`) is only the extension’s download cache while TikTok is open. The viewer never reads it.

Each table is one of two formats, chosen by the sidebar setting `usePlainTextDb`:

- Plain: `` window.db=String.raw`{...json...}`; ``
- Compact: `window.db_base64="<gzip + base64>";`

`Set`s (downloaded ids, followed authors, and so on) are stored as arrays and turned back into `Set`s on load. `facts.json` is a plain JSON copy of the same catalog, with the account uid removed, so the data can be reused outside the viewer. The Explain tab points at that file.

| File | Global | Contents |
|---|---|---|
| `db_likes.js` | `window.db` | schema version, account, Likes lists |
| `db_authors.js` | `window.dba` | author id → names, follower counts |
| `db_videos.js` | `window.dbv` | id → author, date, likes, plays, mute, file size |
| `db_texts.js` | `window.dbvd` | id → caption |
| `db_following.js` | `window.dbf` | followed accounts and which of their videos are saved |
| `db_bookmarked.js` | `window.dbb` | Favorites lists |

A video record keeps `authorId`, `createTime`, `diggCount`, `playCount`, `itemMute`, `audioId`, and `size`. An author record keeps the current nickname and `@username` plus older ones, because both change.

### Record shapes

```js
videos[id] = {
  authorId, createTime,   // unix seconds
  diggCount, playCount,
  itemMute, audioId,
  size,                    // written after the files land; for a photo post this is the slides plus the audio
  isPhoto,                 // true for a photo post
  photoCount,              // number of slides
  photoExts,               // ["jpg", "webp", ...] one per slide, in order
  hasAudio                 // true when audio/<id>.mp3 was saved
}

authors[id] = {
  uniqueIds: [],           // current @username first, then older ones
  nicknames: [],
  followerCount, heartCount, videoCount
}

likes / bookmarked = {
  officialList: [],        // TikTok's current order
  downloaded: Set,         // ids that have an MP4
  total, numDisappeared,
  lastRun: { start, finish }
}

following = {
  officialAuthorList: Set,
  started: Set,
  notInterested: Set,
  authorItems: {
    [authorId]: { inFolder: Set, disappeared: Set }
  },
  lastRun: {
    [authorId]: { start, finish, bottom, firstAdded }
  }
}
```

## How the page loads the library

On startup the viewer injects each `db_*.js` as a `<script>`. If the new name is missing it tries the old short name (`db.js`, `dba.js`, `dbv.js`, `dbvd.js`, `dbf.js`, `dbb.js`). Plain text is `JSON.parse`d. Base64 is gunzipped with `DecompressionStream`, then parsed. The six tables are merged into one in-memory object (`E` in the bundle). Redux holds only UI state (tab, search, sort, player). The catalog itself stays in that object.

Lists are built once at load:

- **Normal** — TikTok’s official order, keeping only ids that were actually downloaded.
- **Disappeared** — downloaded, but no longer on TikTok’s list. These rows are marked so they read as local-only.
- **Muted** — still on TikTok, but `itemMute` is set. The local MP4 still has sound.

The first tab is Likes if any likes exist, otherwise Favorites, otherwise Following.

## The browse UI

The header is a logo, four tabs, and a search box.

### Likes and Favorites

These share one virtualized table (`react-window`, 90px rows, a few rows drawn past the viewport). Each row shows:

- cover thumbnail and a play button
- caption
- like count
- play count
- post date
- `<id>.mp4`
- author nickname
- `@username`
- follower count

The filename column hides below 1537px wide. Covers load from the matching `covers/<id>.jpg` path, and hovering a row enlarges the thumbnail.

A banner above the table gives counts: downloaded, disappeared, and muted. Those last two are clickable and switch the list. Disappeared rows are styled as removed. The banner also shows the last run time.

### Following

This opens an account list first, sorted by when that account was added, then accounts you unfollowed, accounts not downloaded yet, and accounts marked not interested. Avatars come from `data/Following/Avatars/large_<authorId>.jpg`, falling back to `small_<authorId>.jpg`.

Clicking an account shows that account’s videos, newest post first. If downloading never started, the list falls back to videos by that author that are already in Likes. A private account, an unfollowed account, and a “not interested” account each get a short note. Inside an account, the author columns drop out and a **Liked?** column appears.

Summary counts on this tab: total following, downloaded, not yet downloaded, not interested, and downloaded-but-no-longer-following.

### Explain

Offline FAQ. It covers that the folder works without internet, why files are numeric, that large videos can be skipped from the sidebar settings, and that backups live in `data/.appdata/backups`.

### Search

The box splits on spaces and keeps a video only if every term appears in the caption, nickname (including older nicknames), `@username`, video id, or post date. Matching text is highlighted. Clicking an author name in a row fills the search with that name. Ctrl/Cmd+F focuses the box. Escape clears search, then closes the player.

While a search is active, Likes and Favorites list every downloaded id (newest download first) instead of TikTok’s official order, then apply the filter.

### Sort

Each column has a pair of arrows. One click sorts ascending, the next descending, the third returns to the default order. Sortable fields are likes, plays, post date, filename, author, `@username`, followers, and, on a Following account, whether you liked it. Changing tabs clears the sort.

## Playing a video

Clicking a row opens a full-screen overlay:

- Center: a `<video>` with controls, autoplay, and loop. Its `src` is the relative MP4 path, for example `data/Likes/videos/123.mp4`. A photo post shows the current slide instead, with previous and next buttons and an `n / N` counter. When `hasAudio` is set, a looping `<audio>` plays `audio/<id>.mp3` at the same starting volume.
- Right side: file size, a link to the file on disk, like and play counts, caption, post date, the TikTok URL `https://www.tiktok.com/@<user>/video/<id>`, author names, and follower count. A photo post links to `https://www.tiktok.com/@<user>/photo/<id>`, and the file link points at the first slide. If TikTok muted the video, the panel says the link may not open.
- Up and down arrow keys, and the mouse wheel, move to the previous or next row and keep the list scrolled to that row. Left and right arrow keys skip 3 seconds backward or forward in the open video. On a photo post those keys change slides. Escape closes the player. Leaving the browser tab pauses playback.

Volume starts at 50% and stays in memory for that page load. It is not written back to the folder.

Nothing in this screen talks to TikTok or to the extension. Playback is the browser reading the MP4 next to `Archive.html`.
