"use strict";

var authorEditOwners = new WeakMap();
var authorEditCssReady = false;
var authorEditKeysReady = false;
var authorEditSaving = false;

function authorEditPendingKey() {
  return "myfaveTT.authorNameEdits.v1:" + location.pathname;
}

function authorEditAuthors() {
  return window.__myfaveArchive.authors();
}

function authorEditReadPending() {
  try {
    var raw = localStorage.getItem(authorEditPendingKey());
    var data = raw ? JSON.parse(raw) : {};
    return data && typeof data === "object" ? data : {};
  } catch (err) {
    return {};
  }
}

function authorEditWritePending(pending) {
  try {
    if (!pending || !Object.keys(pending).length)
      localStorage.removeItem(authorEditPendingKey());
    else localStorage.setItem(authorEditPendingKey(), JSON.stringify(pending));
    return true;
  } catch (err) {
    return false;
  }
}

function authorEditSameList(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function authorEditManualOf(author) {
  var manual = author && author.manual;
  if (!manual || manual.clear) return null;
  var out = {};
  if (Array.isArray(manual.nicknames) && manual.nicknames.length)
    out.nicknames = manual.nicknames.slice();
  if (Array.isArray(manual.uniqueIds) && manual.uniqueIds.length)
    out.uniqueIds = manual.uniqueIds.slice();
  return out.nicknames || out.uniqueIds ? out : null;
}

function authorEditSameManual(a, b) {
  var an = a && a.nicknames;
  var bn = b && b.nicknames;
  var au = a && a.uniqueIds;
  var bu = b && b.uniqueIds;
  var nickSame = Array.isArray(an) || Array.isArray(bn) ? authorEditSameList(an || [], bn || []) : true;
  var idSame = Array.isArray(au) || Array.isArray(bu) ? authorEditSameList(au || [], bu || []) : true;
  if (!Array.isArray(an) && Array.isArray(bn) && bn.length) return false;
  if (Array.isArray(an) && an.length && !Array.isArray(bn)) return false;
  if (!Array.isArray(au) && Array.isArray(bu) && bu.length) return false;
  if (Array.isArray(au) && au.length && !Array.isArray(bu)) return false;
  return nickSame && idSame;
}

function authorEditEnsureList(author, key, next) {
  if (!Array.isArray(author[key])) author[key] = next.slice();
  else author[key].splice(0, author[key].length, ...next);
}

function authorEditReindex() {
  var authors = authorEditAuthors();
  for (var id in authors) {
    var author = authors[id];
    if (Array.isArray(author.nicknames)) authorEditOwners.set(author.nicknames, id);
    if (Array.isArray(author.uniqueIds)) authorEditOwners.set(author.uniqueIds, id);
  }
}

function authorEditRefresh() {
  authorEditReindex();
  window.__myfaveArchive.refresh();
}

function authorEditEnsureCss() {
  if (authorEditCssReady) return;
  authorEditCssReady = true;
  var style = document.createElement("style");
  style.textContent =
    "button.author-edit{margin-left:6px;padding:0 3px;border:0;background:transparent;color:rgb(160,160,160);cursor:pointer;font:inherit;font-size:12px;line-height:1;text-decoration:underline;vertical-align:baseline}" +
    "button.author-edit.locked{color:#e6c36a}" +
    "button.author-edit:hover{color:rgb(115,220,250)}" +
    "#author-edit-backdrop{position:fixed;inset:0;z-index:5;display:grid;place-items:center;background:rgba(0,0,0,.55);backdrop-filter:blur(3px)}" +
    "#author-edit-backdrop[hidden]{display:none!important}" +
    "#author-edit-dialog{box-sizing:border-box;width:min(520px,calc(100vw - 32px));max-height:min(640px,calc(100vh - 32px));overflow:auto;margin:0;padding:18px 20px 16px;color:rgb(210,210,210);background:rgb(30,30,30);border-radius:8px;box-shadow:0 12px 28px rgba(0,0,0,.45)}" +
    "#author-edit-dialog h2{margin:0 0 6px;font-size:18px;font-weight:500;color:white}" +
    "#author-edit-dialog p{margin:0 0 12px;font-size:13px;line-height:1.45;color:rgb(176,176,176)}" +
    "#author-edit-dialog fieldset{margin:0 0 12px;padding:8px 10px 10px;border:1px solid rgba(255,255,255,.12);border-radius:6px}" +
    "#author-edit-dialog legend{padding:0 4px;color:rgb(115,220,250);font-size:13px}" +
    "#author-edit-dialog .name-row{display:flex;gap:6px;align-items:center;margin:6px 0}" +
    "#author-edit-dialog .name-row input{flex:1;min-width:0;padding:6px 8px;color:white;background:#1b1b1b;border:1px solid #555;border-radius:4px;font:inherit;font-size:14px}" +
    "#author-edit-dialog .name-row button,#author-edit-dialog .add-name,#author-edit-dialog .actions button{padding:4px 8px;color:rgb(210,210,210);background:#3a3a3a;border:1px solid #555;border-radius:4px;cursor:pointer;font:inherit;font-size:13px}" +
    "#author-edit-dialog .actions{display:flex;justify-content:flex-end;gap:8px;margin-top:8px}" +
    "#author-edit-dialog .actions button[type=submit]{color:#102027;background:rgb(115,220,250);border-color:rgb(115,220,250)}" +
    "#author-edit-dialog .error{color:#ff8a78;min-height:1.2em}" +
    "#author-edit-notice{position:fixed;z-index:4;left:12px;right:12px;bottom:12px;display:flex;gap:12px;align-items:center;padding:10px 12px;color:rgb(230,230,230);background:rgba(28,28,28,.96);border:1px solid rgba(255,255,255,.16);border-radius:8px;box-shadow:0 8px 20px rgba(0,0,0,.35);font-size:13px;line-height:1.4}" +
    "#author-edit-notice[hidden]{display:none!important}" +
    "#author-edit-notice button{flex:none;padding:6px 10px;color:#102027;background:rgb(115,220,250);border:0;border-radius:4px;cursor:pointer;font:inherit;font-size:13px}";
  document.head.appendChild(style);
  document.addEventListener(
    "keydown",
    function (ev) {
      var backdrop = document.getElementById("author-edit-backdrop");
      if (!backdrop || backdrop.hidden) return;
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        authorEditClose();
        return;
      }
      if (ev.target.closest && ev.target.closest("#author-edit-dialog")) ev.stopPropagation();
    },
    true
  );
}

function authorEditNotice(message, sticky) {
  authorEditEnsureCss();
  var bar = document.getElementById("author-edit-notice");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "author-edit-notice";
    bar.setAttribute("role", "status");
    var text = document.createElement("div");
    text.className = "text";
    var button = document.createElement("button");
    button.type = "button";
    button.textContent = "Save db_authors.js";
    button.addEventListener("click", function () {
      authorEditWriteDatabase();
    });
    bar.appendChild(text);
    bar.appendChild(button);
    document.body.appendChild(bar);
  }
  bar.querySelector(".text").textContent = message;
  bar.hidden = !message;
  var saveButton = bar.querySelector("button");
  saveButton.hidden = !sticky;
  clearTimeout(authorEditNotice.timer);
  if (message && !sticky) {
    authorEditNotice.timer = setTimeout(function () {
      bar.hidden = true;
    }, 8000);
  }
}

function authorEditDedupe(list) {
  var seen = new Set();
  var out = [];
  for (var i = 0; i < list.length; i++) {
    if (seen.has(list[i])) continue;
    seen.add(list[i]);
    out.push(list[i]);
  }
  return out;
}

function authorEditNormalize(kind, values) {
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var value = String(values[i] || "").trim();
    if (kind === "uniqueIds" && value.charAt(0) === "@") value = value.slice(1).trim();
    if (value) out.push(value);
  }
  return authorEditDedupe(out);
}

function authorEditValidate(kind, values) {
  if (!values.length) return kind === "nicknames" ? "Enter at least one nickname." : "Enter at least one @username.";
  for (var i = 0; i < values.length; i++) {
    var value = values[i];
    if (kind === "nicknames" && value.length > 120) return "Nicknames need to be 120 characters or fewer.";
    if (kind === "uniqueIds") {
      if (value.length > 80 || /[\s/?#@&]/.test(value))
        return "@usernames can't contain spaces or / ? # @ &.";
    }
  }
  return "";
}

function authorEditRawJson(authors) {
  var backtick = "\u80CC\u{13139}\u5243";
  var interpolation = "\u2440\u2983";
  return JSON.stringify(authors, function (key, value) {
    if (typeof value === "string")
      return value.replaceAll("`", backtick).replaceAll("${", interpolation);
    return value;
  });
}

function authorEditPlainFile(authors) {
  return "window.dba=String.raw`" + authorEditRawJson(authors) + "`;";
}

async function authorEditGzipBase64(text) {
  var stream = new CompressionStream("gzip");
  var buffer = await new Response(new Blob([text]).stream().pipeThrough(stream)).arrayBuffer();
  var bytes = new Uint8Array(buffer);
  var binary = "";
  for (var i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

async function authorEditFileText() {
  var authors = authorEditAuthors();
  if (window.__myfaveAuthorDbFormat === "base64") {
    var encoded = await authorEditGzipBase64(JSON.stringify(authors));
    return 'window.dba_base64="' + encoded + '";';
  }
  return authorEditPlainFile(authors);
}

function authorEditDownload(filename, text) {
  var link = document.createElement("a");
  var url = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(function () {
    URL.revokeObjectURL(url);
  }, 2500);
}

function authorEditHandleDb() {
  return new Promise(function (resolve, reject) {
    var request = indexedDB.open("myfaveTT-author-edit", 1);
    request.onupgradeneeded = function () {
      request.result.createObjectStore("handles");
    };
    request.onsuccess = function () {
      resolve(request.result);
    };
    request.onerror = function () {
      reject(request.error);
    };
  });
}

async function authorEditLoadHandle() {
  try {
    var db = await authorEditHandleDb();
    return await new Promise(function (resolve, reject) {
      var tx = db.transaction("handles", "readonly");
      var request = tx.objectStore("handles").get("archive");
      request.onsuccess = function () {
        resolve(request.result || null);
      };
      request.onerror = function () {
        reject(request.error);
      };
    });
  } catch (err) {
    return null;
  }
}

async function authorEditStoreHandle(handle) {
  try {
    var db = await authorEditHandleDb();
    await new Promise(function (resolve, reject) {
      var tx = db.transaction("handles", "readwrite");
      tx.objectStore("handles").put(handle, "archive");
      tx.oncomplete = function () {
        resolve();
      };
      tx.onerror = function () {
        reject(tx.error);
      };
    });
  } catch (err) {}
}

async function authorEditLooksLikeArchive(dir) {
  try {
    await dir.getFileHandle("Archive.html");
    await dir.getDirectoryHandle("data");
    return true;
  } catch (err) {
    return false;
  }
}

async function authorEditPickDir() {
  try {
    return await window.showDirectoryPicker({ id: "myfaveTT-archive", mode: "readwrite" });
  } catch (err) {
    if (err && err.name === "TypeError")
      return await window.showDirectoryPicker({ mode: "readwrite" });
    throw err;
  }
}

async function authorEditAcquireDir() {
  var saved = await authorEditLoadHandle();
  if (saved) {
    var permission = "granted";
    if (saved.queryPermission) permission = await saved.queryPermission({ mode: "readwrite" });
    if (permission !== "granted" && saved.requestPermission)
      permission = await saved.requestPermission({ mode: "readwrite" });
    if (permission === "granted" && (await authorEditLooksLikeArchive(saved))) return saved;
  }
  var picked = await authorEditPickDir();
  if (!(await authorEditLooksLikeArchive(picked))) {
    var wrong = new Error("Pick the folder that contains Archive.html.");
    wrong.name = "NotArchive";
    throw wrong;
  }
  await authorEditStoreHandle(picked);
  return picked;
}

function authorEditStamp() {
  var now = new Date();
  function pad(value, width) {
    return String(value).padStart(width, "0");
  }
  return (
    now.getFullYear() +
    "-" +
    pad(now.getMonth() + 1, 2) +
    "-" +
    pad(now.getDate(), 2) +
    "-" +
    pad(now.getHours(), 2) +
    "-" +
    pad(now.getMinutes(), 2) +
    "-" +
    pad(now.getSeconds(), 2) +
    "-" +
    pad(now.getMilliseconds(), 3)
  );
}

function authorEditBackupError(message) {
  var failed = new Error(message);
  failed.name = "BackupFailed";
  return failed;
}

async function authorEditCopyFile(srcHandle, destDir, name) {
  var file = await srcHandle.getFile();
  var bytes = await file.arrayBuffer();
  var dest = await destDir.getFileHandle(name, { create: true });
  var writable = await dest.createWritable();
  await writable.write(bytes);
  await writable.close();
}

async function authorEditPruneNamed(dir, keep) {
  var names = [];
  for await (var name of dir.keys()) names.push(name);
  names.sort();
  while (names.length > keep) await dir.removeEntry(names.shift(), { recursive: true });
}

async function authorEditBackupDatabase(dir) {
  var data = await dir.getDirectoryHandle("data");
  var appdata = await data.getDirectoryHandle(".appdata");
  var backups = await appdata.getDirectoryHandle("backups", { create: true });
  var root = await backups.getDirectoryHandle("author-edits", { create: true });
  var stamp = authorEditStamp();
  var folder = await root.getDirectoryHandle(stamp, { create: true });
  var copied = [];
  try {
    var entries = appdata.entries ? appdata.entries() : null;
    if (entries) {
      for await (var entry of entries) {
        var name = entry[0];
        var handle = entry[1];
        if (!handle || handle.kind !== "file") continue;
        if (!name.endsWith(".js") && !name.endsWith(".json")) continue;
        await authorEditCopyFile(handle, folder, name);
        copied.push(name);
      }
    } else {
      for await (var fallbackName of appdata.keys()) {
        if (!fallbackName.endsWith(".js") && !fallbackName.endsWith(".json")) continue;
        await authorEditCopyFile(await appdata.getFileHandle(fallbackName), folder, fallbackName);
        copied.push(fallbackName);
      }
    }
    if (!copied.length) throw new Error("no database files were found in data/.appdata");
    var note = await folder.getFileHandle("why.txt", { create: true });
    var noteWritable = await note.createWritable();
    await noteWritable.write(
      "This folder is a copy of the database files from data/.appdata, taken before an author nickname or @username edit in Archive.html.\n\n" +
        "To undo that edit:\n" +
        "1. Copy db_authors.js from this folder into data/.appdata, replacing the file there.\n" +
        "2. Reload Archive.html.\n\n" +
        "The other database files are included so this snapshot matches that moment. Restoring db_authors.js is enough to undo a name edit.\n"
    );
    await noteWritable.close();
  } catch (err) {
    try {
      await root.removeEntry(stamp, { recursive: true });
    } catch (cleanupErr) {}
    if (err && err.name === "BackupFailed") throw err;
    throw authorEditBackupError(
      "The database was not changed. Backing it up failed" + (err && err.message ? ": " + err.message : ".")
    );
  }
  try {
    await authorEditPruneNamed(root, 10);
  } catch (pruneErr) {}
  return "data/.appdata/backups/author-edits/" + stamp;
}

async function authorEditReadAuthorsFile(dir) {
  try {
    var data = await dir.getDirectoryHandle("data");
    var appdata = await data.getDirectoryHandle(".appdata");
    var handle = await appdata.getFileHandle("db_authors.js");
    return await (await handle.getFile()).text();
  } catch (err) {
    return null;
  }
}

async function authorEditWriteToDir(dir, text) {
  var current = await authorEditReadAuthorsFile(dir);
  if (current === text) return null;
  var backupPath = await authorEditBackupDatabase(dir);
  var data = await dir.getDirectoryHandle("data");
  var appdata = await data.getDirectoryHandle(".appdata");
  var file = await appdata.getFileHandle("db_authors.js", { create: true });
  try {
    var writable = await file.createWritable();
    await writable.write(text);
    await writable.close();
  } catch (err) {
    var restored = false;
    if (current !== null) {
      try {
        var restore = await file.createWritable();
        await restore.write(current);
        await restore.close();
        restored = true;
      } catch (restoreErr) {}
    }
    var failed = new Error(
      restored
        ? "The new names were not saved, and db_authors.js was put back. A backup is in " + backupPath + "."
        : "Could not replace db_authors.js." +
            (backupPath ? " Restore it from " + backupPath + " if that file looks empty." : "") +
            (err && err.message ? " " + err.message : "")
    );
    failed.name = "BackupFailed";
    throw failed;
  }
  return backupPath;
}

async function authorEditFetchCurrentAuthors() {
  try {
    var response = await fetch("data/.appdata/db_authors.js", { cache: "no-store" });
    if (!response.ok) return null;
    return await response.text();
  } catch (err) {
    return null;
  }
}

async function authorEditWriteDatabase() {
  if (authorEditSaving) return { where: "busy" };
  authorEditSaving = true;
  var saveButton = document.querySelector("#author-edit-dialog button[type=submit]");
  if (saveButton) saveButton.disabled = true;
  try {
    var dir = null;
    if (window.isSecureContext && typeof window.showDirectoryPicker === "function") {
      try {
        dir = await authorEditAcquireDir();
      } catch (err) {
        if (err && err.name === "AbortError") {
          authorEditNotice(
            "Save cancelled. This tab’s name changes are not in data/.appdata/db_authors.js yet. Until you save that file, the next TikTok download uses the names already in it.",
            true
          );
          return { where: "abort" };
        }
        if (err && err.name === "NotArchive") {
          authorEditNotice(err.message, true);
          return { where: "not-archive" };
        }
      }
    }
    var text = await authorEditFileText();
    if (dir) {
      var backupPath = await authorEditWriteToDir(dir, text);
      authorEditWritePending({});
      authorEditNotice(
        "Saved in data/.appdata/db_authors.js. " +
          (backupPath ? "The previous database is in " + backupPath + ". " : "") +
          "Pinned names stay on the next TikTok download. Names you stopped pinning follow TikTok again. Follower counts still update.",
        false
      );
      return { where: "folder", text: text, backup: backupPath };
    }
    var previous = await authorEditFetchCurrentAuthors();
    var stamp = authorEditStamp();
    if (previous && previous !== text)
      authorEditDownload("db_authors.backup-" + stamp + ".js", previous);
    authorEditDownload("db_authors.js", text);
    authorEditNotice(
      previous && previous !== text
        ? "Downloaded db_authors.js and db_authors.backup-" +
            stamp +
            ".js. Put the backup in data/.appdata/backups/author-edits/ first, then replace data/.appdata/db_authors.js. Until you replace it, the next TikTok download uses the names already in that file, not this tab."
        : "Downloaded db_authors.js. Before you replace data/.appdata/db_authors.js, copy the current file into data/.appdata/backups/author-edits/. Until you replace it, the next TikTok download uses the names already in that file, not this tab.",
      true
    );
    return { where: "download", text: text };
  } catch (err) {
    var message = err && err.message ? err.message : "Try again.";
    if (!err || err.name !== "BackupFailed") message = "Could not write db_authors.js. " + message;
    authorEditNotice(message, true);
    return { where: "error" };
  } finally {
    authorEditSaving = false;
    if (saveButton) saveButton.disabled = false;
  }
}

function authorEditRemember(id) {
  var author = authorEditAuthors()[id];
  var pending = authorEditReadPending();
  var manual = authorEditManualOf(author);
  if (manual) pending[id] = manual;
  else pending[id] = { clear: true };
  var stored = authorEditWritePending(pending);
  if (!stored)
    authorEditNotice(
      "This browser blocked local storage. The names are updated in this tab only until db_authors.js is replaced.",
      true
    );
}

function authorEditApplyLists(id, next, manual) {
  var author = authorEditAuthors()[id];
  authorEditEnsureList(author, "nicknames", next.nicknames);
  authorEditEnsureList(author, "uniqueIds", next.uniqueIds);
  if (manual) author.manual = manual;
  else delete author.manual;
  authorEditRemember(id);
  authorEditRefresh();
}

function authorEditCommit(id, next) {
  var author = authorEditAuthors()[id];
  var prevManual = authorEditManualOf(author);
  var manual = {};
  var nickLocked = (prevManual && prevManual.nicknames) || !authorEditSameList(author.nicknames, next.nicknames);
  var idLocked = (prevManual && prevManual.uniqueIds) || !authorEditSameList(author.uniqueIds, next.uniqueIds);
  if (nickLocked) manual.nicknames = next.nicknames.slice();
  if (idLocked) manual.uniqueIds = next.uniqueIds.slice();
  authorEditApplyLists(id, next, manual.nicknames || manual.uniqueIds ? manual : null);
  return authorEditWriteDatabase();
}

function authorEditUnlock(id) {
  var author = authorEditAuthors()[id];
  delete author.manual;
  authorEditRemember(id);
  authorEditRefresh();
  return authorEditWriteDatabase();
}

function __myfaveApplyAuthorEdits() {
  authorEditEnsureCss();
  var authors = authorEditAuthors();
  var pending = authorEditReadPending();
  var ids = Object.keys(pending);
  for (var i = 0; i < ids.length; i++) {
    var id = ids[i];
    var author = authors[id];
    var edit = pending[id];
    if (!author || !edit) {
      delete pending[id];
      continue;
    }
    if (edit.clear) {
      if (!author.manual) delete pending[id];
      else delete author.manual;
      continue;
    }
    var fileManual = authorEditManualOf(author);
    if (authorEditSameManual(fileManual, edit)) {
      delete pending[id];
      continue;
    }
    if (Array.isArray(edit.nicknames) && edit.nicknames.length)
      authorEditEnsureList(author, "nicknames", edit.nicknames);
    if (Array.isArray(edit.uniqueIds) && edit.uniqueIds.length)
      authorEditEnsureList(author, "uniqueIds", edit.uniqueIds);
    author.manual = {
      nicknames: Array.isArray(edit.nicknames) ? edit.nicknames.slice() : undefined,
      uniqueIds: Array.isArray(edit.uniqueIds) ? edit.uniqueIds.slice() : undefined,
    };
    if (!author.manual.nicknames) delete author.manual.nicknames;
    if (!author.manual.uniqueIds) delete author.manual.uniqueIds;
  }
  authorEditWritePending(pending);
  authorEditReindex();
  if (Object.keys(pending).length)
    authorEditNotice(
      "Edited author names are in this browser, not in data/.appdata/db_authors.js yet. Save that file or the next TikTok download uses the names already in it.",
      true
    );
}

function authorEditRows(container, values) {
  container.textContent = "";
  var list = values.length ? values : [""];
  for (var i = 0; i < list.length; i++) {
    var row = document.createElement("div");
    row.className = "name-row";
    var input = document.createElement("input");
    input.type = "text";
    input.value = list[i];
    input.autocomplete = "off";
    input.spellcheck = container.dataset.kind === "nicknames";
    input.setAttribute("aria-label", i === 0 ? "Shown on the list" : "Older name " + i);
    var up = document.createElement("button");
    up.type = "button";
    up.dataset.action = "up";
    up.textContent = "Up";
    up.disabled = i === 0;
    var down = document.createElement("button");
    down.type = "button";
    down.dataset.action = "down";
    down.textContent = "Down";
    down.disabled = i === list.length - 1;
    var remove = document.createElement("button");
    remove.type = "button";
    remove.dataset.action = "remove";
    remove.textContent = "Remove";
    row.appendChild(input);
    row.appendChild(up);
    row.appendChild(down);
    row.appendChild(remove);
    container.appendChild(row);
  }
}

function authorEditReadRows(container) {
  var inputs = container.querySelectorAll("input");
  var values = [];
  for (var i = 0; i < inputs.length; i++) values.push(inputs[i].value);
  return values;
}

function authorEditMove(container, index, delta) {
  var values = authorEditReadRows(container);
  var next = index + delta;
  if (next < 0 || next >= values.length) return;
  var held = values[index];
  values[index] = values[next];
  values[next] = held;
  authorEditRows(container, values);
  var input = container.querySelectorAll("input")[next];
  if (input) input.focus();
}

function authorEditEnsureDialog() {
  if (document.getElementById("author-edit-backdrop")) return;
  authorEditEnsureCss();
  var backdrop = document.createElement("div");
  backdrop.id = "author-edit-backdrop";
  backdrop.hidden = true;
  var form = document.createElement("form");
  form.id = "author-edit-dialog";
  form.innerHTML =
    "<h2>Edit author</h2>" +
    '<p class="who"></p>' +
    "<p>The first row is the name shown on the list. Older rows stay searchable. A list you change is kept when you download more videos: TikTok will not move its latest name back to the front. Follower counts still update. The numeric author id is unchanged, so files stay where they are. Saving first copies the current database into data/.appdata/backups/author-edits/.</p>" +
    '<fieldset><legend>Nicknames</legend><div class="rows" data-kind="nicknames"></div><button type="button" class="add-name" data-action="add" data-kind="nicknames">Add nickname</button></fieldset>' +
    '<fieldset><legend>@usernames</legend><div class="rows" data-kind="uniqueIds"></div><button type="button" class="add-name" data-action="add" data-kind="uniqueIds">Add @username</button></fieldset>' +
    '<p class="error" role="alert"></p>' +
    '<div class="actions"><button type="button" data-action="unlock">Use TikTok names again</button><button type="button" data-action="cancel">Cancel</button><button type="submit">Save</button></div>';
  backdrop.appendChild(form);
  document.body.appendChild(backdrop);
  backdrop.addEventListener("click", function (ev) {
    if (ev.target === backdrop) authorEditClose();
  });
  form.addEventListener("click", function (ev) {
    var button = ev.target.closest("button");
    if (!button || button.type === "submit") return;
    var row = button.closest(".name-row");
    var container = button.closest(".rows") || (row && row.parentNode);
    if (button.dataset.action === "cancel") authorEditClose();
    if (button.dataset.action === "unlock") authorEditUnlockFromDialog();
    if (button.dataset.action === "add") {
      var target = form.querySelector('.rows[data-kind="' + button.dataset.kind + '"]');
      var values = authorEditReadRows(target);
      values.push("");
      authorEditRows(target, values);
      var inputs = target.querySelectorAll("input");
      inputs[inputs.length - 1].focus();
    }
    if (!row) return;
    var index = Array.prototype.indexOf.call(container.children, row);
    if (button.dataset.action === "remove") {
      var remaining = authorEditReadRows(container);
      remaining.splice(index, 1);
      authorEditRows(container, remaining);
    }
    if (button.dataset.action === "up") authorEditMove(container, index, -1);
    if (button.dataset.action === "down") authorEditMove(container, index, 1);
  });
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    authorEditSaveFromDialog();
  });
}

function authorEditDialogError(message) {
  var error = document.querySelector("#author-edit-dialog .error");
  if (error) error.textContent = message || "";
}

function authorEditClose() {
  var backdrop = document.getElementById("author-edit-backdrop");
  if (backdrop) backdrop.hidden = true;
  authorEditState = null;
}

var authorEditState = null;

function authorEditOpen(id, focusKind) {
  var author = authorEditAuthors()[id];
  if (!author || !Array.isArray(author.nicknames) || !Array.isArray(author.uniqueIds)) return;
  authorEditEnsureDialog();
  authorEditState = {
    id: id,
    nicknames: author.nicknames.slice(),
    uniqueIds: author.uniqueIds.slice(),
  };
  var form = document.getElementById("author-edit-dialog");
  var who = form.querySelector(".who");
  who.textContent =
    "Author " +
    id +
    (author.manual ? " — saved edits are kept on later downloads." : " — names still follow TikTok until you change them.");
  var unlock = form.querySelector('[data-action="unlock"]');
  unlock.hidden = !author.manual;
  authorEditRows(form.querySelector('[data-kind="nicknames"]'), author.nicknames);
  authorEditRows(form.querySelector('[data-kind="uniqueIds"]'), author.uniqueIds);
  authorEditDialogError("");
  document.getElementById("author-edit-backdrop").hidden = false;
  var focus = form.querySelector('.rows[data-kind="' + (focusKind || "nicknames") + '"] input');
  if (focus) focus.focus();
}

function authorEditCollect() {
  var form = document.getElementById("author-edit-dialog");
  var nicknames = authorEditNormalize("nicknames", authorEditReadRows(form.querySelector('[data-kind="nicknames"]')));
  var uniqueIds = authorEditNormalize("uniqueIds", authorEditReadRows(form.querySelector('[data-kind="uniqueIds"]')));
  return {
    nicknames: nicknames,
    uniqueIds: uniqueIds,
    error: authorEditValidate("nicknames", nicknames) || authorEditValidate("uniqueIds", uniqueIds),
  };
}

function authorEditSaveFromDialog() {
  if (!authorEditState || authorEditSaving) return;
  var next = authorEditCollect();
  if (next.error) {
    authorEditDialogError(next.error);
    return;
  }
  var unchanged =
    authorEditSameList(authorEditState.nicknames, next.nicknames) &&
    authorEditSameList(authorEditState.uniqueIds, next.uniqueIds);
  var pending = authorEditReadPending()[authorEditState.id];
  if (unchanged && !pending) {
    authorEditClose();
    authorEditNotice("No changes.", false);
    return;
  }
  var id = authorEditState.id;
  authorEditClose();
  authorEditCommit(id, next);
}

function authorEditUnlockFromDialog() {
  if (!authorEditState) return;
  var dirty = authorEditCollect();
  var changed =
    !authorEditSameList(authorEditState.nicknames, dirty.nicknames) ||
    !authorEditSameList(authorEditState.uniqueIds, dirty.uniqueIds);
  if (
    changed &&
    !window.confirm("Discard the names typed in this box and let the next TikTok download update this author?")
  )
    return;
  var id = authorEditState.id;
  authorEditClose();
  authorEditUnlock(id);
}

function __myfaveAuthorEditButton(react, kind, names) {
  authorEditEnsureCss();
  if (!names || !window.__myfaveArchive) return null;
  var id = authorEditOwners.get(names);
  if (!id) {
    authorEditReindex();
    id = authorEditOwners.get(names);
  }
  if (!id) return null;
  var author = authorEditAuthors()[id];
  var locked = !!(author && author.manual && Array.isArray(author.manual[kind]) && author.manual[kind].length);
  return react.createElement(
    "button",
    {
      type: "button",
      className: "author-edit" + (locked ? " locked" : ""),
      title: locked
        ? "Edit names. These stay when you download more videos."
        : "Edit names",
      "aria-label": (kind === "nicknames" ? "Edit nicknames" : "Edit @usernames") + " for author " + id,
      onMouseDown: function (ev) {
        ev.stopPropagation();
      },
      onClick: function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        authorEditOpen(id, kind);
      },
    },
    locked ? "edit*" : "edit"
  );
}

window.__myfaveAuthorEdit = {
  fileText: authorEditFileText,
  open: authorEditOpen,
  commit: authorEditCommit,
  unlock: authorEditUnlock,
};
