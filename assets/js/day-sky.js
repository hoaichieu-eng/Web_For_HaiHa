"use strict";

(() => {
  const sky = document.getElementById("day-sky");
  const clouds = document.getElementById("day-clouds");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mobile = window.matchMedia("(max-width: 760px)");
  let wasDay = false, pendingOpening = false;
  function refresh() {
    const isDay = document.documentElement.dataset.theme === "day";
    if (isDay && !wasDay) pendingOpening = true;
    if (!isDay) pendingOpening = false;
    wasDay = isDay;
    sky.hidden = document.documentElement.dataset.theme !== "day"
      || document.documentElement.dataset.albumFocus === "true" || document.hidden
      || document.body.classList.contains("auth-open") || document.body.classList.contains("gate-open");
    clouds.replaceChildren();
    if (sky.hidden) return;
    const level = window.appThemeEffects.getLevel();
    sky.dataset.motion = level === "off" || motion.matches ? "static" : level;
    const count = level === "full" ? (mobile.matches ? 3 : 5) : 2;
    for (let index = 0; index < count; index += 1) {
      const cloud = document.createElement("span");
      cloud.className = "day-cloud";
      cloud.style.top = `${12 + index * 12}%`;
      cloud.style.left = `${index * 29 % 85}%`;
      cloud.style.setProperty("--cloud-delay", `${-index * 13}s`);
      cloud.style.setProperty("--cloud-duration", `${(level === "light" ? 75 : 50) + index * 7}s`);
      clouds.append(cloud);
    }
    if (pendingOpening && window.appAnimations?.enabled()) {
      pendingOpening = false;
      window.appAnimations.dayOpening(sky);
    }
  }
  ["app-theme-change", "app-effects-level-change", "app-album-focus-change", "visibilitychange"].forEach(name => document.addEventListener(name, refresh));
  motion.addEventListener("change", refresh);
  mobile.addEventListener("change", refresh);
  new MutationObserver(refresh).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  refresh();
})();
