"""Patch dev-spa/ui/assets/index.e11b3edf.js for Brave support and FS bridge.

Each replacement must match exactly once. Running again is a no-op.
"""
import pathlib
import sys

root = pathlib.Path(__file__).resolve().parent
bundle = root / "ui" / "assets" / "index.e11b3edf.js"
s = bundle.read_text(encoding="utf-8")

marker = "__myfaveCheckFsBridge"
if marker in s:
    print("already patched")
    sys.exit(0)

replacements = [
    (
        'function SO(){return window.showDirectoryPicker?E(d_,{children:[E("p",{children:["Extension installed. Now you can go to",c("a",{href:"https://tiktok.com",children:" www.tiktok.com"})," to export all the videos you\'ve Liked, Faved, or Followed."]}),c(ys,{})]}):E(d_,{children:[E("p",{children:["Extension installed successfully, but your browser is not supported.",c("br",{}),"(almost all browsers are supported, except a few, for instance Brave)."]}),c(ys,{})]})}function CO()',
        'function SO(){const[ok,setOk]=X.exports.useState(Boolean(window.showDirectoryPicker));const[checked,setChecked]=X.exports.useState(Boolean(window.showDirectoryPicker));X.exports.useEffect(()=>{if(window.showDirectoryPicker)return;(window.__myfaveCheckFsBridge?window.__myfaveCheckFsBridge():Promise.resolve(!1)).then(v=>{setOk(v),setChecked(!0)})},[]);if(!checked)return null;return ok?E(d_,{children:[E("p",{children:["Extension installed. Now you can go to",c("a",{href:"https://tiktok.com",children:" www.tiktok.com"})," to export all the videos you\'ve Liked, Faved, or Followed."]}),c(ys,{})]}):E(d_,{children:[E("p",{children:["Extension installed, but ",c("code",{children:"showDirectoryPicker"})," is disabled in this browser.",c("br",{}),"In Brave, either enable ",c("code",{children:"brave://flags/#file-system-access-api"})," (set to Enabled and relaunch), or run ",c("code",{children:"python dev-spa/serve.py"})," locally."]}),c(ys,{})]})}function CO()',
    ),
    (
        'e?E(Gt,{children:[c("p",{children:"Your browser isn\'t compatible with this extension."}),E("p",{children:["(most browsers are compatible, except a few, e.g.",c("span",{className:"tomato",children:" Brave"}),")"]})]}):',
        'e?E(Gt,{children:[c("p",{className:"danger",children:"File System Access API is disabled in this browser."}),E("p",{children:["In Brave, open ",c("code",{children:"brave://flags/#file-system-access-api"}),", set it to ",c("strong",{children:"Enabled"})," and relaunch Brave — or run ",c("code",{children:"python dev-spa/serve.py"})," locally for built-in Brave folder support."]}),c("p",{children:c("span",{className:"reload-button clickable",onClick:()=>Ye(Ke.user_wants_to_reload_page),children:"Reload"})})]}):',
    ),
    (
        'async function bW(t){const{origin:e,data:{type:n,payload:r}}=t;if(e!==to.chromeExtensionOrigin&&e!==location.origin)return;const i=dt.dispatch;',
        'async function bW(t){const{origin:e,data:d}=t;if(e!==to.chromeExtensionOrigin&&e!==location.origin)return;if(d&&d.__myfaveFsReq){window.__myfaveHandleFsReq&&window.__myfaveHandleFsReq(d,e);return}const{type:n,payload:r}=d;const i=dt.dispatch;',
    ),
    (
        'async function CW(){Hi.setBrowser(window.navigator.userAgent.includes("Edg")?"edge":"other"),window.showDirectoryPicker||cn(new Error("no window.showDirectoryPicker"),"am16")}',
        'async function CW(){Hi.setBrowser(window.navigator.userAgent.includes("Edg")?"edge":navigator.brave?"brave":"other");if(!window.showDirectoryPicker){const ok=window.__myfaveCheckFsBridge?await window.__myfaveCheckFsBridge():!1;ok||cn(new Error("no window.showDirectoryPicker"),"am16")}}',
    ),
]

for old, new in replacements:
    count = s.count(old)
    if count != 1:
        raise SystemExit(f"expected 1 match, found {count} for: {old[:80]}")
    s = s.replace(old, new, 1)

bundle.write_bytes(s.encode("utf-8"))
print("patched", bundle, "bytes", bundle.stat().st_size)
