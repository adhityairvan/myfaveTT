"""Hook the archive viewer so photo posts play as a carousel.

Rewrites dev-spa/ui/assets/app.c8d684ce.js in place and appends photo-post.js.
Each replacement must match exactly once. Running again is a no-op.
"""
import pathlib
import sys

root = pathlib.Path(__file__).resolve().parent
app = root / "ui" / "assets" / "app.c8d684ce.js"
extra_path = root / "ui" / "assets" / "photo-post.js"
s = app.read_text(encoding="utf-8")
marker = "photoId=I(ua)"
if marker in s:
    print("already patched")
    sys.exit(0)

replacements = [
    (
        "function Vy({id:e}){let t=I(r=>r.search.terms);return t.length===0?Ol.default.createElement(Wy,null,`${e}.mp4`):Ol.default.createElement(Wy,null,Ol.default.createElement(By.default,{searchWords:t,autoEscape:!0,textToHighlight:`${e}.mp4`}))}",
        "function Vy({id:e}){let t=I(r=>r.search.terms),label=E.videos[e]?.isPhoto?`${E.videos[e].photoCount||1} photos`:`${e}.mp4`;return t.length===0?Ol.default.createElement(Wy,null,label):Ol.default.createElement(Wy,null,Ol.default.createElement(By.default,{searchWords:t,autoEscape:!0,textToHighlight:label}))}",
    ),
    (
        '{authorId:o,createTime:i,diggCount:a,itemMute:s,playCount:l,size:u}=E.videos[r],p=E.videoDescriptions[r],{followerCount:y,nicknames:m,uniqueIds:g}=E.authors[o],h=I($d);',
        '{authorId:o,createTime:i,diggCount:a,itemMute:s,playCount:l,size:u}=E.videos[r],p=E.videoDescriptions[r],{followerCount:y,nicknames:m,uniqueIds:g}=E.authors[o],h=I($d),fileHref=E.videos[r]?.isPhoto?h.replace(/\\/videos\\/[^/]+\\.mp4$/,"/photos/"+r+"/1."+((E.videos[r].photoExts||["jpg"])[0])):h,tiktokHref="https://www.tiktok.com/@"+g[0]+"/"+(E.videos[r]?.isPhoto?"photo":"video")+"/"+r;',
    ),
    (
        'ke.default.createElement("a",{href:h,target:"_blank",rel:"noopener"},h)',
        'ke.default.createElement("a",{href:fileHref,target:"_blank",rel:"noopener"},fileHref)',
    ),
    (
        '{href:`https://www.tiktok.com/@${g[0]}/video/${r}`,target:"_blank",rel:"noopener noreferrer"},`https://www.tiktok.com/@${g[0]}/video/${r}`)',
        '{href:tiktokHref,target:"_blank",rel:"noopener noreferrer"},tiktokHref)',
    ),
    (
        'function a0(){let e=Y(),t=I($d),r=I(rC),n=I(l=>l.player.showing),o=I(nC),i=I(l=>l.player.volume),a=(0,vt.useRef)(null);if((0,vt.useLayoutEffect)(()=>{vr.current?.classList.add("narrow"),vr.current?.addEventListener("loadeddata",()=>{vr.current?.classList.remove("narrow")}),vr.current&&(vr.current.volume=i)}),(0,vt.useEffect)(()=>{r&&(jl.src=r,jl.load())},[r]),(0,vt.useEffect)(()=>()=>{jl.src=""},[]),!n)return null;function s(l){l.target===a.current&&e(Kr())}return vt.default.createElement(tC,{ref:a,onClick:s},vt.default.createElement(t0,null),vt.default.createElement("video",{ref:vr,className:ut(o&&"disappeared"),controls:!0,autoPlay:!0,loop:!0,src:t,onVolumeChange:l=>{e(Kg(l.target.volume))}}),vt.default.createElement(i0,null))}',
        'function a0(){let e=Y(),t=I($d),r=I(rC),n=I(l=>l.player.showing),o=I(nC),i=I(l=>l.player.volume),photoId=I(ua),a=(0,vt.useRef)(null);if((0,vt.useLayoutEffect)(()=>{vr.current?.classList.add("narrow"),vr.current?.addEventListener("loadeddata",()=>{vr.current?.classList.remove("narrow")}),vr.current&&(vr.current.volume=i)}),(0,vt.useEffect)(()=>{if(E.videos[photoId]?.isPhoto)return;r&&!E.videos[r0(De.getState())]?.isPhoto&&(jl.src=r,jl.load())},[r,photoId]),(0,vt.useEffect)(()=>()=>{jl.src=""},[]),!n)return null;function s(l){l.target===a.current&&e(Kr())}let photo=E.videos[photoId],stage=photo?.isPhoto&&window.__myfavePhotoPlayer?window.__myfavePhotoPlayer(vt.default,vt,{id:photoId,base:t.replace(/\\/videos\\/[^/]+\\.mp4$/,""),count:photo.photoCount||1,exts:photo.photoExts||[],hasAudio:!!photo.hasAudio,volume:i,setVolume:l=>{e(Kg(l))}}):vt.default.createElement("video",{ref:vr,className:ut(o&&"disappeared"),controls:!0,autoPlay:!0,loop:!0,src:t,onVolumeChange:l=>{e(Kg(l.target.volume))}});return vt.default.createElement(tC,{ref:a,onClick:s},vt.default.createElement(t0,null),stage,vt.default.createElement(i0,null))}',
    ),
    (
        'if(!r.player.showing||r.modal.whichModalIsOpen)return;let n=vr.current;if(!n||!Number.isFinite(n.currentTime))return;',
        'if(!r.player.showing||r.modal.whichModalIsOpen)return;let photoRec=E.videos[ua(r)];if(photoRec?.isPhoto){e.preventDefault();window.__myfavePhotoStep&&window.__myfavePhotoStep(e.code==="ArrowRight"?1:-1,photoRec.photoCount||1,ua(r));return}let n=vr.current;if(!n||!Number.isFinite(n.currentTime))return;',
    ),
]

for old, new in replacements:
    count = s.count(old)
    if count != 1:
        raise SystemExit(f"expected 1 match, found {count} for: {old[:80]}")
    s = s.replace(old, new, 1)

extra = extra_path.read_text(encoding="utf-8")
if not s.endswith("\n"):
    s += "\n"
s += "\n" + extra
if not s.endswith("\n"):
    s += "\n"
app.write_bytes(s.encode("utf-8"))
print("patched", app, "bytes", app.stat().st_size)
