"use strict";
(() => {
  const root = document.documentElement, header = document.querySelector(".topbar");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const progress = document.createElement("span"); progress.className = "reading-progress"; progress.setAttribute("aria-hidden", "true"); header?.append(progress);
  const visible = new Set(), played = new WeakSet(), running = new Map();
  const titles = [...document.querySelectorAll(".hero h1, .section-heading h2")];
  let frame = 0;
  const enabled = () => window.appThemeEffects.getLevel() !== "off" && !motion.matches && !document.hidden
    && root.dataset.albumFocus !== "true" && !["auth-open", "gate-open", "is-editing"].some(name => document.body.classList.contains(name));
  function finish(title) {
    const state = running.get(title); if (!state) return;
    running.delete(title); state.animations.forEach(animation => animation.cancel()); state.layer.remove(); title.style.opacity = state.opacity;
  }
  function position(title, state) {
    const bounds = title.getBoundingClientRect();
    state.lines.forEach(({ mask, top }) => { mask.style.left = `${bounds.left}px`; mask.style.top = `${bounds.top + top}px`; });
  }
  function reveal(title) {
    if (played.has(title) || !enabled() || typeof title.animate !== "function") return;
    title.setAttribute("data-line-revealed", "true");
    const bounds = title.getBoundingClientRect(); if (!bounds.width || !bounds.height) return;
    const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT), rects = []; let text;
    while ((text = walker.nextNode())) {
      if (!text.textContent.trim()) continue;
      const range = document.createRange(); range.selectNodeContents(text); rects.push(...range.getClientRects());
    }
    const rows = [];
    rects.filter(rect => rect.width && rect.height).sort((a, b) => a.top - b.top).forEach(rect => {
      const last = rows.at(-1);
      if (last && rect.top < last.bottom - 2) { last.bottom = Math.max(last.bottom, rect.bottom); last.top = Math.min(last.top, rect.top); }
      else rows.push({ top: rect.top, bottom: rect.bottom });
    });
    if (!rows.length) return;
    played.add(title);
    const layer = document.createElement("div"); layer.className = "title-lines-layer"; layer.setAttribute("aria-hidden", "true"); layer.inert = true;
    const state = { layer, opacity: title.style.opacity, animations: [], lines: [] }; running.set(title, state);
    const typography = ["font", "font-family", "font-size", "font-weight", "font-style", "line-height", "letter-spacing", "text-align", "text-transform", "color", "white-space", "word-spacing"];
    rows.forEach((row, index) => {
      const top = row.top - bounds.top - 2, height = row.bottom - row.top + 4;
      const mask = document.createElement("div"), slide = document.createElement("div"), clone = title.cloneNode(true);
      mask.className = "title-line-mask"; mask.style.width = `${bounds.width}px`; mask.style.height = `${height}px`;
      slide.style.height = `${height}px`;
      const originals = [title, ...title.querySelectorAll("*")], copies = [clone, ...clone.querySelectorAll("*")];
      copies.forEach((copy, part) => {
        copy.removeAttribute("id"); copy.removeAttribute("data-edit-text"); copy.removeAttribute("contenteditable");
        const style = window.getComputedStyle(originals[part]); typography.forEach(property => copy.style.setProperty(property, style.getPropertyValue(property)));
      });
      Object.assign(clone.style, { position: "absolute", top: `${-top}px`, left: "0", width: `${bounds.width}px`, margin: "0", opacity: "1", transform: "none", animation: "none" });
      slide.append(clone); mask.append(slide); layer.append(mask); state.lines.push({ mask, top });
      const light = window.appThemeEffects.getLevel() === "light";
      const animation = slide.animate([{ transform: "translateY(105%)", opacity: .35 }, { transform: "translateY(0)", opacity: 1 }],
        { duration: light ? 320 : 500, delay: Math.min(index, 3) * (light ? 35 : 50), fill: "both", easing: "cubic-bezier(.22, 1, .36, 1)" });
      state.animations.push(animation);
    });
    document.body.append(layer); position(title, state); title.style.opacity = "0";
    Promise.all(state.animations.map(animation => animation.finished.catch(() => {}))).then(() => finish(title));
  }
  function update() {
    frame = 0;
    const range = Math.max(0, root.scrollHeight - root.clientHeight);
    progress.style.transform = `scaleX(${range ? Math.max(0, Math.min(1, window.scrollY / range)) : 0})`;
    if (!enabled()) [...running.keys()].forEach(finish);
    else { visible.forEach(reveal); running.forEach((state, title) => position(title, state)); }
  }
  function queue() { if (!frame) frame = window.requestAnimationFrame(update); }
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => { entries.forEach(entry => entry.isIntersecting ? visible.add(entry.target) : visible.delete(entry.target)); queue(); }, { threshold: .2 });
    titles.forEach(title => observer.observe(title));
  }
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", () => { [...running.keys()].forEach(finish); queue(); });
  ["app-effects-level-change", "app-album-focus-change", "visibilitychange"].forEach(name => document.addEventListener(name, queue));
  document.addEventListener("app-theme-change", () => { [...running.keys()].forEach(finish); queue(); });
  document.addEventListener("app-text-change", () => { [...running.keys()].forEach(finish); queue(); });
  new MutationObserver(queue).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  if ("ResizeObserver" in window) new ResizeObserver(queue).observe(document.body);
  motion.addEventListener("change", queue); document.fonts?.ready.then(queue); queue();
})();
