"""Bypass dead upstream Firebase Cloud Functions/Firestore with local userDoc.

Rewrites dev-spa/ui/assets/index.e11b3edf.js in place.
Each replacement must match exactly once. Running again is a no-op.
"""
import pathlib
import sys

root = pathlib.Path(__file__).resolve().parent
bundle = root / "ui" / "assets" / "index.e11b3edf.js"
s = bundle.read_text(encoding="utf-8")

marker = "__myfaveUserDoc"
if marker in s:
    print("already patched")
    sys.exit(0)

replacements = [
    (
        'Ti={initUser:bo(Eo,"initUser"),createCheckoutSession:bo(Eo,"createCheckoutSession"),contactDeveloper:bo(Eo,"contactDeveloper"),setReferrer:bo(Eo,"setReferrer"),unlockForFree:bo(Eo,"unlockForFree"),updateReferralCount:bo(Eo,"updateReferralCount")}',
        'Ti={initUser:async()=>({data:null}),createCheckoutSession:async()=>({data:null}),contactDeveloper:async()=>({data:null}),setReferrer:async()=>({data:null}),unlockForFree:async()=>({data:null}),updateReferralCount:async()=>({data:null})}',
    ),
    (
        'sp={key:"AIzaSyBnAGL9_SbCywVDsrHKfg8MQmLsZQF1Zd0",projectId:"myfavett",disabled:!1,',
        'sp={key:"AIzaSyBnAGL9_SbCywVDsrHKfg8MQmLsZQF1Zd0",projectId:"myfavett",disabled:!0,',
    ),
    (
        'function kz(){const t=x3(),e=I3();{const n=cr(Dr,`counters/${Xk()}-browser-distribution`),r={byDay:{},byMonth:{}};r.byDay[e]={[Hi.browser]:Un(1)},r.byMonth[t]={[Hi.browser]:Un(1)},Eg(n,r,{merge:!0})}{const n=cr(Dr,`counters/${Xk()}-login-status-distribution`),r={byDay:{},byMonth:{}};r.byDay[e]={[Hi.login]:Un(1)},r.byMonth[t]={[Hi.login]:Un(1)},Eg(n,r,{merge:!0})}}',
        'function kz(){}',
    ),
    (
        'function Qq(){$H(OI,async t=>{for(dt.dispatch(hO({uid:(t==null?void 0:t.uid)||null})),eo("Current login user:",t==null?void 0:t.uid);Ye(Ke.ui_is_ready_to_communicate),await lt(1e3),!(!(window.self!==window.top)||dt.getState().misc.isScriptTagReady););})}',
        'async function Qq(){for(;Ye(Ke.ui_is_ready_to_communicate),await lt(1e3),!(!(window.self!==window.top)||dt.getState().misc.isScriptTagReady););}',
    ),
    (
        'function iW(t){const e=cr(Zh,t);M8(e,n=>{const r=n.data();if(!(r!=null&&r.stripe))return;const i=dt.getState().login.tiktokSite;if(!oW(r,i)){Jh(e,"profile",i);return}dt.dispatch(MS(r)),Ye(Ke.user_doc_snapshot,r),setTimeout(()=>{Er.ui.setUser(t),Er.extension.setUser(t);try{Er.supplement.setUser(t)}catch{}},3e3),sW(N2,r)&&(dt.dispatch(US()),Sd.close()),N2=r})}',
        'function iW(t){const i=dt.getState().login.tiktokSite;const r=window.__myfaveUserDoc.load(t,i);dt.dispatch(MS(r)),Ye(Ke.user_doc_snapshot,r),N2=r}',
    ),
    (
        'function aW(){const{firebaseAuth:t,tiktokSite:e}=dt.getState().login;e.uid!==null&&(t.uid===e.uid?(eo(`tiktok.com and myfavett have the same uid ${e.uid}, login confirmed.`),iW(e.uid),Hi.setLogin("loggedIn")):(eo(`Ask server to init user with uid ${e.uid}...`),Xq(e.uid)))}',
        'function aW(){const{tiktokSite:e}=dt.getState().login;e.uid!==null&&(dt.dispatch(hO({uid:e.uid})),iW(e.uid),Hi.setLogin("loggedIn"))}',
    ),
    (
        'function dW(t){var a;const e=new Date().toISOString(),{myUrl:n,officialUrl:r,mea480HasTriggered:i}=t;let o="diag/captured_request";i&&(o+="_due_to_mea480"),o+="/",o+=dt.getState().misc.extensionVersion||"unknown_version";const s=oo(Dr,o);vy(s,{...t,...lW(n,r),timeStamp:e,capturedHeaders:(a=t.capturedHeaders)==null?void 0:a.filter(l=>{var u,d;return!((u=l==null?void 0:l.name)!=null&&u.startsWith("Sec-")||(d=l==null?void 0:l.name)!=null&&d.startsWith("sec-"))})})}function hW(t){let e="diag/appContext/";e+=dt.getState().misc.extensionVersion||"unknown_version";const n=oo(Dr,e),r=new Date().toISOString();vy(n,{...t,timeStamp:r})}function fW(t){const e=new Date().toISOString();let n="diag/403_video/";n+=dt.getState().misc.extensionVersion||"unknown_version";const r=oo(Dr,n);vy(r,{value:t,timeStamp:e})}function pW(){try{const t=dt.getState();if(t.userDoc.unlocks.likeLevel>=2||t.userDoc.behavior.runs.likesStarted>10)return;let e=1;if(t.likesView.likesFoundSoFar>4500&&(e=2),e<=t.userDoc.unlocks.likeLevel)return;const n=cr(Zh,t.login.tiktokSite.uid);Jh(n,{"unlocks.likeLevel":e})}catch(t){cn(t,"nus45")}}',
        'function dW(){}function hW(){}function fW(){}function pW(){}',
    ),
    (
        'async function Bt(t){try{const e=dt.getState().login.tiktokSite.uid,n=cr(Zh,e);await Jh(n,t)}catch(e){cn(e,"uud12")}}',
        'async function Bt(t){try{const e=dt.getState().login.tiktokSite.uid;if(!e)return;const r=window.__myfaveUserDoc.patch(e,t);dt.dispatch(MS(r)),Ye(Ke.user_doc_snapshot,r),N2=r}catch(e){cn(e,"uud12")}}',
    ),
]

for old, new in replacements:
    count = s.count(old)
    if count != 1:
        raise SystemExit(f"expected 1 match, found {count} for: {old[:80]}")
    s = s.replace(old, new, 1)

bundle.write_bytes(s.encode("utf-8"))
print("patched", bundle, "bytes", bundle.stat().st_size)
