"use strict";
(() => {
  const root = document.documentElement, dialog = document.getElementById("album-slideshow"), image = document.getElementById("album-slideshow-image");
  const stage = dialog.querySelector(".album-slideshow-stage"), motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let source = null, flight = null, animation = null, fades = [], opening = false, closing = null, revision = 0;
  const enabled = () => !motion.matches && !document.hidden && window.appThemeEffects.getLevel() !== "off"
    && !["auth-open", "gate-open", "is-editing"].some(name => document.body.classList.contains(name));
  function clear() { revision++; animation?.cancel(); animation = null; fades.forEach(item => item.cancel()); fades = []; flight?.remove(); flight = null; opening = false; image.style.visibility = ""; }
  function finishClose() { const done = closing; closing = null; clear(); done?.(); }
  function travel(url, from, to, reverse = false) {
    flight = document.createElement("span"); flight.className = "album-shared-flight"; flight.setAttribute("aria-hidden", "true");
    const before = document.createElement("img"), after = document.createElement("img");
    [before, after].forEach(img => { img.src = url; img.alt = ""; flight.append(img); });
    before.style.objectFit = reverse ? "contain" : "cover"; after.style.objectFit = reverse ? "cover" : "contain";
    Object.assign(flight.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px` }); dialog.append(flight);
    const start = { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, borderRadius: reverse ? "12px" : "4px" };
    const end = { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px`, borderRadius: reverse ? "4px" : "12px" };
    const options = { duration: window.appThemeEffects.getLevel() === "light" ? 280 : 400, easing: "cubic-bezier(.22, 1, .36, 1)", fill: "both" };
    fades = [before.animate([{ opacity: 1 }, { opacity: 0 }], options), after.animate([{ opacity: 0 }, { opacity: 1 }], options)];
    fades.forEach(item => item.finished.catch(() => {}));
    animation = flight.animate([start, end], options);
    animation.finished.catch(() => {}); return animation;
  }
  window.appAlbumMotion = Object.freeze({
    prepare(box, photos) {
      if (closing) finishClose(); else clear(); source = box.querySelector(".album-cover-stack img");
      const url = source?.currentSrc || source?.src;
      let index = url ? photos.findIndex(photo => { const img = photo.querySelector("img"); return (img.currentSrc || img.src) === url; }) : -1;
      if (index < 0) {
        const coverId = (window.appCloud?.get("album-options") || []).find(option => option.id === box.dataset.album)?.coverId;
        index = photos.findIndex(photo => (photo.dataset.cloudPhoto || photo.dataset.samplePhoto) === coverId && coverId);
        if (index < 0) index = photos.findIndex(photo => photo.dataset.cloudPath);
      }
      opening = Boolean(enabled() && source && url && typeof image.animate === "function");
      dialog.dataset.sharedAlbum = "true"; return Math.max(0, index);
    },
    opened() {
      if (!opening) return;
      const from = source.getBoundingClientRect(), to = stage.getBoundingClientRect();
      if (!from.width || !from.height || !to.width || !to.height) { clear(); return; }
      image.style.visibility = "hidden"; travel(source.currentSrc || source.src, from, to);
    },
    isOpening: () => opening,
    async reveal() {
      if (!opening) return;
      const run = revision; const pending = animation;
      if (pending) await pending.finished.catch(() => {});
      if (run === revision) clear();
    },
    cancelOpening() { if (opening) clear(); },
    close(done) {
      if (closing) return true;
      if (!dialog.open || !enabled() || !source?.isConnected || image.hidden || !image.getAttribute("src")) return false;
      const from = image.getBoundingClientRect(), to = source.getBoundingClientRect();
      if (!from.width || !from.height || !to.width || !to.height || to.bottom < 0 || to.top > window.innerHeight) return false;
      clear(); closing = done; image.style.visibility = "hidden";
      const run = revision, pending = travel(image.currentSrc || image.src, from, to, true);
      pending.finished.catch(() => {}).then(() => { if (run === revision && closing) finishClose(); }); return true;
    },
  });
  dialog.addEventListener("close", () => { closing = null; clear(); });
  function policy() { if (!enabled()) { if (closing) finishClose(); else clear(); } }
  ["app-effects-level-change", "visibilitychange", "app-theme-change"].forEach(name => document.addEventListener(name, policy));
  window.addEventListener("resize", () => { if (closing) finishClose(); else clear(); });
  motion.addEventListener("change", policy);
  new MutationObserver(policy).observe(document.body, { attributes: true, attributeFilter: ["class"] });
})();
