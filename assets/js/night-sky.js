"use strict";

(() => {
  const root = document.documentElement;
  const sky = document.getElementById("night-sky");
  const field = document.getElementById("night-starfield");
  const star = document.getElementById("shooting-star");
  const dialog = document.getElementById("star-wish-dialog");
  const form = document.getElementById("star-wish-form");
  const input = document.getElementById("star-wish-input");
  const save = document.getElementById("star-wish-save");
  const close = document.getElementById("star-wish-close");
  const status = document.getElementById("star-wish-status");
  const view = document.getElementById("star-wish-view");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mobile = window.matchMedia("(max-width: 760px)");
  let spawnTimer = null, expiryTimer = null, busy = false, generation = 0;
  const level = () => window.appThemeEffects.getLevel();
  const active = () => root.dataset.theme === "night" && root.dataset.albumFocus !== "true"
    && !document.hidden && !document.body.classList.contains("auth-open") && !document.body.classList.contains("gate-open");
  const animated = () => !motion.matches && level() !== "off";
  const duration = () => level() === "light" ? 7000 : 5500;
  function stopMeteor() {
    window.clearTimeout(spawnTimer);
    window.clearTimeout(expiryTimer);
    spawnTimer = expiryTimer = null;
    star.hidden = true;
    star.classList.remove("is-flying", "is-paused");
  }
  function expire() {
    star.hidden = true;
    star.classList.remove("is-flying");
    spawnTimer = window.setTimeout(showMeteor, (level() === "light" ? 20000 : 10000) + Math.random() * 8000);
  }
  function showMeteor() {
    if (!active() || dialog.open) return;
    const width = window.innerWidth, height = window.innerHeight;
    const header = document.querySelector(".topbar")?.getBoundingClientRect();
    const nav = mobile.matches ? document.querySelector(".mobile-nav")?.getBoundingClientRect() : null;
    const left = 24, right = width - 72;
    const top = Math.max(90, (header?.bottom || 0) + 20);
    const bottom = Math.min(height - 32, nav?.top ?? height - (mobile.matches ? 88 : 0)) - 48;
    if (right <= left || bottom <= top) {
      spawnTimer = window.setTimeout(showMeteor, 3000);
      return;
    }
    const startX = left + (right - left) * (.4 + Math.random() * .6);
    const startY = top + (bottom - top) * Math.random() * .6;
    const endX = left + (startX - left) * Math.random() * .5;
    const endY = startY + (bottom - startY) * (.4 + Math.random() * .6);
    star.style.left = `${startX}px`;
    star.style.top = `${startY}px`;
    star.style.setProperty("--meteor-dx", `${endX - startX}px`);
    star.style.setProperty("--meteor-dy", `${endY - startY}px`);
    star.style.setProperty("--meteor-tail-angle", `${Math.atan2(startY - endY, startX - endX)}rad`);
    star.hidden = false;
    star.classList.toggle("is-flying", animated());
    star.style.setProperty("--meteor-duration", `${duration()}ms`);
    if (animated()) expiryTimer = window.setTimeout(expire, duration());
  }
  function refresh() {
    stopMeteor();
    sky.hidden = !active();
    field.replaceChildren();
    if (sky.hidden) return;
    sky.dataset.motion = animated() ? level() : "static";
    const count = level() === "full" ? (mobile.matches ? 36 : 72) : 18;
    for (let index = 0; index < count; index += 1) {
      const point = document.createElement("i");
      const bright = index % 7 === 0;
      point.className = `night-star${bright ? " night-star-bright" : ""}`;
      point.style.left = `${2 + Math.random() * 96}%`;
      point.style.top = `${Math.random() * 95}%`;
      point.style.setProperty("--star-size", `${bright ? 2.5 + Math.random() * 1.3 : .9 + Math.random() * 1.3}px`);
      point.style.setProperty("--star-duration", `${3 + (index * .61 + Math.random() * 2) % 4}s`);
      point.style.setProperty("--star-delay", `${-((index * .37 + Math.random() * 7) % 7)}s`);
      point.style.setProperty("--star-dim", bright ? ".3" : ".15");
      point.style.setProperty("--star-small", level() === "full" ? ".6" : ".85");
      point.style.setProperty("--star-large", level() === "full" ? "1.6" : "1.15");
      field.append(point);
    }
    showMeteor();
  }
  function pause() {
    window.clearTimeout(expiryTimer);
    star.classList.add("is-paused");
  }
  function resume() {
    if (dialog.open || !active() || !animated() || star.hidden) return;
    if (document.activeElement === star || star.matches(":hover")) return;
    window.clearTimeout(expiryTimer);
    star.classList.remove("is-paused");
    expiryTimer = window.setTimeout(expire, duration());
  }
  star.addEventListener("pointerenter", pause);
  star.addEventListener("focus", pause);
  star.addEventListener("pointerleave", resume);
  star.addEventListener("blur", resume);
  star.addEventListener("click", () => {
    if (!active() || dialog.open) return;
    dialog.showModal();
    refresh();
    input.focus({ preventScroll: true });
  });
  close.addEventListener("click", () => { if (!busy) dialog.close(); });
  dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
  dialog.addEventListener("close", () => {
    if (!view.hidden) {
      input.value = "";
      form.hidden = false;
      view.hidden = true;
      status.textContent = "";
    }
    refresh();
    if (active()) star.focus({ preventScroll: true });
  });
  view.addEventListener("click", () => {
    dialog.close();
    document.getElementById("shared-dream-title").focus({ preventScroll: true });
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy || !dialog.open || form.hidden) return;
    const text = input.value.trim();
    if (!text || text.length > 240) {
      status.textContent = "Viết điều ước từ 1 đến 240 ký tự nhé.";
      input.focus();
      return;
    }
    const run = generation;
    busy = true;
    save.disabled = close.disabled = input.disabled = true;
    status.textContent = "Đang gửi điều ước vào Góc ước mơ…";
    try {
      const saved = await window.appDreams.addWish(text);
      if (run !== generation) return;
      if (saved) {
        form.hidden = true;
        view.hidden = false;
        status.textContent = "Đã lưu điều ước chung vào Góc ước mơ ♡";
        window.appAnimations?.constellation(dialog);
        view.focus();
      } else status.textContent = "Chưa lưu được. Điều ước vẫn ở đây, hãy thử lại nhé.";
    } catch (_) {
      if (run === generation) status.textContent = "Chưa lưu được. Điều ước vẫn ở đây, hãy thử lại nhé.";
    } finally {
      if (run === generation) {
        busy = false;
        save.disabled = close.disabled = input.disabled = false;
      }
    }
  });
  ["app-theme-change", "app-effects-level-change", "app-album-focus-change", "visibilitychange"].forEach(name => document.addEventListener(name, refresh));
  motion.addEventListener("change", refresh);
  mobile.addEventListener("change", refresh);
  window.addEventListener("resize", refresh);
  new MutationObserver(refresh).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("app-cloud-locked", () => {
    generation += 1;
    busy = false;
    input.value = status.textContent = "";
    save.disabled = close.disabled = input.disabled = false;
    form.hidden = false;
    view.hidden = true;
    if (dialog.open) dialog.close();
    refresh();
  });
  refresh();
})();
