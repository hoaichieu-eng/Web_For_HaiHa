"use strict";
(() => {
  const root = document.documentElement, motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const selector = ".hero-photo, .profile-card, .moment-card, .album-box, .entertainment-card, .wheel-card, .quiz-card, .dream-panel, .occasion-card, .counter-band";
  const registered = new WeakSet(); let index = 0, focused = true;
  const observer = "IntersectionObserver" in window ? new IntersectionObserver(entries => {
    entries.forEach(entry => { entry.target.dataset.frameVisible = String(entry.isIntersecting && !entry.target.hidden); });
  }, { threshold: .08 }) : null;
  function register() {
    document.querySelectorAll(selector).forEach(frame => {
      if (registered.has(frame)) return;
      registered.add(frame); frame.classList.add("floating-frame"); frame.style.setProperty("--frame-drift-delay", `${-(index++ % 7) * .85}s`);
      if (observer) observer.observe(frame);
    });
  }
  function refresh() {
    const allowed = focused && !document.hidden && !motion.matches && root.dataset.albumFocus !== "true"
      && !["auth-open", "gate-open", "is-editing"].some(name => document.body.classList.contains(name));
    root.dataset.frameMotion = allowed ? window.appThemeEffects.getLevel() : "off";
  }
  register(); refresh();
  document.addEventListener("app-stories-change", register);
  ["app-effects-level-change", "app-album-focus-change", "visibilitychange"].forEach(name => document.addEventListener(name, refresh));
  window.addEventListener("blur", () => { focused = false; refresh(); });
  window.addEventListener("focus", () => { focused = true; refresh(); });
  motion.addEventListener("change", refresh);
  new MutationObserver(refresh).observe(document.body, { attributes: true, attributeFilter: ["class"] });
})();
