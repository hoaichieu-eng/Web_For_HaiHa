"use strict";

(() => {
  const root = document.documentElement, header = document.querySelector(".topbar");
  if (!header) return;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const selector = ".brand, .nav-links > a, .nav-actions > button, .theme-picker > summary, .menu-toggle";
  const controls = [...header.querySelectorAll(selector)], glows = new Map(), sparks = new Set();
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("night-topbar-orbit"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
  const tracks = ["tail", "head"].map(part => {
    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.classList.add(`night-topbar-${part}`); rect.setAttribute("pathLength", "1");
    rect.setAttribute("stroke-dasharray", part === "tail" ? ".015 .985" : ".002 .998"); svg.append(rect); return rect;
  });
  const layer = document.createElement("span"); layer.className = "night-topbar-sparks"; layer.setAttribute("aria-hidden", "true");
  header.append(svg, layer);
  let focused = true, current = "off", orbit = [];
  function allowed() {
    return root.dataset.theme === "night" && focused && !document.hidden && !motion.matches
      && root.dataset.albumFocus !== "true" && !["auth-open", "gate-open", "is-editing"].some(name => document.body.classList.contains(name));
  }
  function clearSparks() { sparks.forEach(item => { item.animation.cancel(); item.node.remove(); }); sparks.clear(); }
  function release() { controls.forEach(control => control.removeAttribute("data-night-pressed")); }
  function refresh() {
    const next = allowed() ? window.appThemeEffects.getLevel() : "off";
    root.dataset.nightTopbar = next;
    if (next !== "off") controls.forEach(control => {
      let glow = glows.get(control);
      if (!glow?.isConnected) {
        glow = document.createElement("span"); glow.className = "night-topbar-moon"; glow.setAttribute("aria-hidden", "true");
        control.classList.add("night-topbar-control"); control.append(glow); glows.set(control, glow);
      }
    });
    if (current === next) return;
    current = next; orbit.forEach(animation => animation.cancel()); orbit = []; clearSparks(); release();
    if (next !== "off") tracks.forEach(track => {
      if (typeof track.animate === "function") {
        const animation = track.animate([{ strokeDashoffset: "1" }, { strokeDashoffset: "0" }], { duration: next === "light" ? 32000 : 20000, iterations: Infinity, easing: "linear" });
        animation.finished.catch(() => {}); orbit.push(animation);
      }
    });
  }
  function controlFor(event) {
    const control = event.target.closest(selector);
    return controls.includes(control) && !control.disabled ? control : null;
  }
  header.addEventListener("pointerdown", event => {
    if (current === "off" || event.isPrimary === false) return;
    const control = controlFor(event); if (control) control.setAttribute("data-night-pressed", "true");
  }, { passive: true });
  header.addEventListener("click", event => {
    if (current === "off" || !allowed() || sparks.size >= 12) return;
    const control = controlFor(event); if (!control) return;
    const bounds = header.getBoundingClientRect(), button = control.getBoundingClientRect();
    const x = event.detail === 0 ? button.left + button.width / 2 : event.clientX;
    const y = event.detail === 0 ? button.top + button.height / 2 : event.clientY;
    const count = current === "light" ? 3 : 5;
    for (let index = 0; index < count && sparks.size < 12; index++) {
      const star = document.createElement("span"); star.className = "night-topbar-spark";
      star.style.left = `${x - bounds.left}px`; star.style.top = `${y - bounds.top}px`; layer.append(star);
      if (typeof star.animate !== "function") { star.remove(); continue; }
      const angle = index * Math.PI * 2 / count - Math.PI / 2, distance = current === "light" ? 13 : 23;
      const animation = star.animate([
        { transform: "translate(-50%, -50%) scale(.25)", opacity: 0 },
        { opacity: 1, offset: .18 },
        { transform: `translate(calc(-50% + ${Math.cos(angle) * distance}px), calc(-50% + ${Math.sin(angle) * distance}px)) scale(.45)`, opacity: 0 },
      ], { duration: current === "light" ? 280 : 350, easing: "cubic-bezier(.22, 1, .36, 1)" });
      const item = { node: star, animation }; sparks.add(item);
      animation.finished.catch(() => {}).then(() => { star.remove(); sparks.delete(item); });
    }
  });
  ["pointerup", "pointercancel"].forEach(name => document.addEventListener(name, release, { passive: true }));
  ["app-theme-change", "app-effects-level-change", "app-album-focus-change", "visibilitychange"].forEach(name => document.addEventListener(name, refresh));
  window.addEventListener("blur", () => { focused = false; refresh(); });
  window.addEventListener("focus", () => { focused = true; refresh(); });
  motion.addEventListener("change", refresh);
  new MutationObserver(refresh).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  refresh();
})();
