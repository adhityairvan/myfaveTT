(function () {
  function encodeBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  let cachedPromise = null;

  window.__myfaveCheckFsBridge = function (force) {
    if (force || !cachedPromise) {
      cachedPromise = fetch("/__fs/status", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : { available: false }))
        .then((data) => Boolean(data && data.available))
        .catch(() => false);
    }
    return cachedPromise;
  };

  window.__myfaveHandleFsReq = async function (msg, targetOrigin) {
    const { id, op, payload = {} } = msg || {};
    const postReply = (reply, transfer) => {
      if (window.top !== window.self) {
        window.parent.postMessage(
          { __myfaveFsResp: true, id, ...reply },
          targetOrigin,
          transfer || [],
        );
      }
    };

    try {
      let res;
      if (op === "write") {
        const meta = encodeBase64Utf8(
          JSON.stringify({ root: payload.root || "", rel: payload.rel || "" }),
        );
        res = await fetch("/__fs/write", {
          method: "POST",
          headers: {
            "X-MyfaveTT-FS": "1",
            "X-FS-Meta": meta,
            "Content-Type": "application/octet-stream",
          },
          body: payload.bytes,
        });
      } else {
        const allowedOps = new Set([
          "pick",
          "keys",
          "stat",
          "mkdir",
          "touch",
          "read",
          "remove",
        ]);
        if (!allowedOps.has(op)) {
          postReply({
            ok: false,
            errorName: "NotSupportedError",
            errorMessage: "Unknown FS op: " + String(op),
          });
          return;
        }
        res = await fetch("/__fs/" + op, {
          method: "POST",
          headers: {
            "X-MyfaveTT-FS": "1",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        });
      }

      if (!res.ok) {
        let errData = {};
        try {
          errData = await res.json();
        } catch {}
        postReply({
          ok: false,
          errorName: errData.error || "Error",
          errorMessage: errData.message || res.statusText || "FS request failed",
        });
        return;
      }

      if (op === "read") {
        const bytes = await res.arrayBuffer();
        const lastModified = Number(
          res.headers.get("X-File-Last-Modified") || Date.now(),
        );
        postReply({ ok: true, result: { bytes, lastModified } }, [bytes]);
        return;
      }

      const result = await res.json();
      postReply({ ok: true, result });
    } catch (err) {
      postReply({
        ok: false,
        errorName: (err && err.name) || "Error",
        errorMessage: (err && err.message) || String(err),
      });
    }
  };
  const memDocs = {};

  function cloneDoc(doc) {
    return JSON.parse(JSON.stringify(doc));
  }

  function defaultUserDoc(profile) {
    return {
      profile: { ...(profile || {}) },
      stripe: { lastPaymentTimestamp: 0 },
      unlocks: {
        likeLevel: 100,
        followingLevel: 100,
        authorsBought: 0,
        hasWantedToGoOver50: false,
        referred: 0,
      },
      referrals: {
        referredBy: "",
        referred: [],
        usedInDiscounts: 0,
        hasManuallyConsumedReferrals: false,
      },
      preferences: {
        usePlainTextDb: true,
        downloadBestQuality: true,
        maxScroll: 1000,
        bottomNoMoreOftenThanDays: 30,
        randomize: true,
        checkNoMoreOftenThanDays: 7,
        skipVideosLongerThanMinutes: {
          liked: 60,
          bookmarked: 60,
          following: 60,
        },
      },
      behavior: {
        hasCreatedArchiveFolder: false,
        rated: 1,
        runs: {
          likesStarted: 0,
          likesCapped: 0,
          likesCompleted: 0,
          bookmarkedStarted: 0,
          followingStarted: 0,
          followingCapped: 0,
          followingCompleted: 0,
        },
      },
      endOfRun: {
        likes: {},
        bookmarked: {},
        following: {},
      },
    };
  }

  function mergeDefaults(target, defaults) {
    for (const k of Object.keys(defaults)) {
      if (
        defaults[k] &&
        typeof defaults[k] === "object" &&
        !Array.isArray(defaults[k])
      ) {
        if (!target[k] || typeof target[k] !== "object") target[k] = {};
        mergeDefaults(target[k], defaults[k]);
      } else if (target[k] === undefined) {
        target[k] = defaults[k];
      }
    }
    return target;
  }

  function loadUserDoc(uid, profile) {
    const key = "myfaveTT_userDoc_" + uid;
    let doc = memDocs[uid];
    if (!doc) {
      try {
        const raw = localStorage.getItem(key);
        if (raw) doc = JSON.parse(raw);
      } catch {}
    }
    doc = mergeDefaults(doc || {}, defaultUserDoc(profile));
    if (profile && profile.uid) {
      doc.profile = { ...profile };
    }
    saveUserDoc(uid, doc);
    return cloneDoc(doc);
  }

  function saveUserDoc(uid, doc) {
    memDocs[uid] = cloneDoc(doc);
    try {
      localStorage.setItem("myfaveTT_userDoc_" + uid, JSON.stringify(doc));
    } catch {}
  }

  function patchUserDoc(uid, patch) {
    const doc = loadUserDoc(uid, null);
    for (const [path, val] of Object.entries(patch || {})) {
      const parts = path.split(".");
      let cur = doc;
      for (let i = 0; i < parts.length - 1; i++) {
        const p = parts[i];
        if (!cur[p] || typeof cur[p] !== "object") cur[p] = {};
        cur = cur[p];
      }
      const last = parts[parts.length - 1];
      if (val && typeof val === "object" && val._methodName === "increment") {
        cur[last] = Number(cur[last] || 0) + Number(val.Ia || 0);
      } else {
        cur[last] = val;
      }
    }
    saveUserDoc(uid, doc);
    return cloneDoc(doc);
  }

  window.__myfaveUserDoc = {
    load: loadUserDoc,
    patch: patchUserDoc,
  };
})();
