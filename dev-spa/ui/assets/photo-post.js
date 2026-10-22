var photoSlide = 0;
var photoSlideId = "";
var photoSlideListeners = [];
var photoCssReady = false;

function photoEnsureCss() {
  if (photoCssReady) return;
  photoCssReady = true;
  var style = document.createElement("style");
  style.textContent =
    ".myfave-photo-stage{box-sizing:border-box;max-width:60vw;margin:0 16px 0 -10px;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0}" +
    ".myfave-photo{max-width:60vw;max-height:calc(100vh - 120px);object-fit:contain}" +
    ".myfave-photo-nav{display:flex;gap:12px;align-items:center;margin-top:8px;color:#eee;font-size:14px}" +
    ".myfave-photo-nav button{padding:4px 10px;color:#eee;background:#3a3a3a;border:1px solid #555;border-radius:4px;cursor:pointer;font:inherit}" +
    ".myfave-photo-stage audio{width:min(60vw,420px);margin-top:8px}";
  (document.head || document.documentElement).appendChild(style);
}

function photoNotify() {
  photoSlideListeners.slice().forEach(function (fn) {
    fn(photoSlide);
  });
}

window.__myfavePhotoStep = function (dir, count, id) {
  var total = count || 1;
  if (photoSlideId !== id) {
    photoSlide = 0;
    photoSlideId = id;
  }
  photoSlide = (photoSlide + dir + total) % total;
  photoNotify();
};

function PhotoStage(props) {
  var React = props.React;
  var hooks = props.hooks;
  var pair = hooks.useState(0);
  var slide = pair[0];
  var setSlide = pair[1];
  var audioRef = hooks.useRef(null);
  hooks.useEffect(
    function () {
      photoSlide = 0;
      photoSlideId = props.id;
      setSlide(0);
      function on(next) {
        setSlide(next);
      }
      photoSlideListeners.push(on);
      return function () {
        photoSlideListeners = photoSlideListeners.filter(function (fn) {
          return fn !== on;
        });
      };
    },
    [props.id],
  );
  hooks.useEffect(
    function () {
      var node = audioRef.current;
      if (!node) return;
      node.volume = typeof props.volume === "number" ? props.volume : 0.5;
    },
    [props.volume, props.id, props.hasAudio],
  );
  hooks.useEffect(function () {
    function onBlur() {
      if (audioRef.current) audioRef.current.pause();
    }
    window.addEventListener("blur", onBlur);
    return function () {
      window.removeEventListener("blur", onBlur);
    };
  }, []);
  var ext = (props.exts && props.exts[slide]) || "jpg";
  var total = props.count || 1;
  function go(dir, ev) {
    ev.preventDefault();
    ev.stopPropagation();
    window.__myfavePhotoStep(dir, total, props.id);
  }
  var children = [
    React.createElement("img", {
      key: "slide",
      className: "myfave-photo",
      src: props.base + "/photos/" + props.id + "/" + (slide + 1) + "." + ext,
      alt: "",
    }),
    React.createElement(
      "div",
      { key: "nav", className: "myfave-photo-nav" },
      React.createElement(
        "button",
        { type: "button", onClick: function (ev) { go(-1, ev); } },
        "Previous",
      ),
      React.createElement("span", null, slide + 1 + " / " + total),
      React.createElement(
        "button",
        { type: "button", onClick: function (ev) { go(1, ev); } },
        "Next",
      ),
    ),
  ];
  if (props.hasAudio)
    children.push(
      React.createElement("audio", {
        key: "audio",
        ref: audioRef,
        src: props.base + "/audio/" + props.id + ".mp3",
        autoPlay: true,
        loop: true,
        controls: true,
        onVolumeChange: function (ev) {
          if (props.setVolume) props.setVolume(ev.target.volume);
        },
      }),
    );
  return React.createElement(
    "div",
    {
      className: "myfave-photo-stage",
      onClick: function (ev) { ev.stopPropagation(); },
    },
    children,
  );
}

window.__myfavePhotoPlayer = function (React, hooks, info) {
  photoEnsureCss();
  return React.createElement(PhotoStage, {
    React: React,
    hooks: hooks,
    id: info.id,
    base: info.base,
    count: info.count,
    exts: info.exts,
    hasAudio: info.hasAudio,
    volume: info.volume,
    setVolume: info.setVolume,
  });
};
