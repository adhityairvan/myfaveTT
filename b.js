(chrome.runtime.onInstalled.addListener(({ reason: t }) => {
  "install" === t &&
    chrome.tabs.create({ url: "http://localhost:5173?route=on-install" });
}),
  chrome.action.onClicked.addListener(() => {
    chrome.tabs.create({ url: "https://www.tiktok.com" });
  }),
  chrome.webRequest.onSendHeaders.addListener(
    function (t) {
      const { initiator: e, method: r, requestHeaders: o, url: n } = t;
      if ("GET" !== r) return;
      if (!e || e.startsWith("chrome-extension://")) return;
      {
        const t = o.find((t) => "accept" === t.name.toLowerCase());
        if (!t) return;
        if (t.value.includes("csv")) return;
      }
      !(function (t, e) {
        const r = new BroadcastChannel("myfaveTT");
        (r.postMessage({ direction: 0, type: t, payload: e }), r.close());
      })(13, { requestHeaders: o, url: n.split("?")[0], urlWithParams: n });
    },
    { urls: ["https://*.tiktok.com/api/post/item_list/*"] },
    ["requestHeaders"],
  ));
