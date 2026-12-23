const t = "https://www.tiktok.com",
  n = "http://localhost:5173",
  e = document.createElement("iframe");
((e.src = n),
  (e.id = "ui"),
  (e.allow = "local-network-access *"),
  document.body.appendChild(e));
const o = "http://localhost:5174",
  c = document.createElement("iframe");
((c.src = o),
  (c.id = "resync"),
  (c.allow = "local-network-access *"),
  document.body.appendChild(c),
  (window.onmessage = function (i) {
    var a, r;
    const { origin: s, data: d } = i;
    if (s === t)
      switch (d.direction) {
        case 2:
        case 8:
          return void (
            null === (a = e.contentWindow) ||
            void 0 === a ||
            a.postMessage(d, n)
          );
        case 6:
          return void (
            null === (r = c.contentWindow) ||
            void 0 === r ||
            r.postMessage(d, o)
          );
      }
    s === n && parent.postMessage({ direction: 3, ...d }, t);
    s === o && parent.postMessage({ direction: 7, ...d }, t);
  }));
new BroadcastChannel("myfaveTT").onmessage = (n) => {
  const { direction: e } = n.data;
  0 === e && parent.postMessage(n.data, t);
};
