"www.tiktok.com" === location.hostname &&
  self === top &&
  ["/", "/explore", "/foryou"].includes(location.pathname) &&
  ((function () {
    const o = document.createElement("script");
    ((o.src = chrome.runtime.getURL("s.js")),
      (o.type = "module"),
      document.head.appendChild(o));
  })(),
  (function () {
    const o = document.createElement("aside");
    o.id = "myfaveTT-container";
    const e = document.createElement("iframe");
    ((e.src = chrome.runtime.getURL("rl.html")),
      (e.name = "sidebar"),
      (e.id = "myfaveTT"),
      (e.allow = "local-network-access *"),
      o.appendChild(e),
      document.body.classList.add("pushed-by-myfaveTT"),
      document.body.prepend(o));
  })());
