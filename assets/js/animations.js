"use strict";

(() => {
  const root = document.documentElement;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = window.matchMedia("(max-width: 760px)");
  const active = new Map(), cleanups = new Set(), inkTimers = new Map();
  const blockedClicks = new Set();
  const panels = new WeakMap();
  const level = () => window.appThemeEffects.getLevel();
  const enabled = () => level() !== "off" && !motion.matches && !document.hidden
    && root.dataset.albumFocus !== "true" && !document.body.classList.contains("auth-open")
    && !document.body.classList.contains("gate-open");
  const editable = () => document.body.classList.contains("is-editing");
  let frame = 0, pointer = null, magnet = null, lit = null, tilted = null;
  let drag = null, returning = null, profileVisible = false, profilePlayed = false;
  let timelineDirty = true;
  let windPlayed = false;
  const hero = document.querySelector(".hero");
  const heroPhoto = document.querySelector(".hero-photo");
  const timeline = document.querySelector(".timeline");
  const profiles = document.querySelector(".profile-grid");
  const note = document.querySelector(".photo-note");
  const reached = new Set();
  function play(element, frames, options = {}, channel = "default") {
    if (!enabled() || typeof element.animate !== "function") return null;
    let channels = active.get(element);
    if (!channels) { channels = new Map(); active.set(element, channels); }
    channels.get(channel)?.cancel();
    const animation = element.animate(frames, { duration: level() === "light" ? 240 : 400, easing: "cubic-bezier(.22, 1, .36, 1)", ...options });
    channels.set(channel, animation);
    animation.finished.catch(() => {}).then(() => {
      if (channels.get(channel) !== animation) return;
      channels.delete(channel);
      if (!channels.size) active.delete(element);
      animation.cancel();
    });
    return animation;
  }
  function transient(element, animation) {
    const remove = () => { element.remove(); cleanups.delete(remove); };
    cleanups.add(remove);
    if (animation) animation.finished.catch(() => {}).then(remove); else remove();
  }
  function capture(elements) {
    const positions = new Map();
    if (!enabled()) return positions;
    for (const element of elements) {
      if (element.hidden || !element.isConnected) continue;
      positions.set(element, element.getBoundingClientRect());
      active.get(element)?.get("layout")?.cancel();
    }
    return positions;
  }
  function reflow(before, elements) {
    if (!before?.size || !enabled()) return;
    for (const element of elements) {
      const old = before.get(element);
      if (!old || element.hidden || !element.isConnected) continue;
      const next = element.getBoundingClientRect(), x = old.left - next.left, y = old.top - next.top;
      if (Math.abs(x) + Math.abs(y) < 1) continue;
      play(element, [{ translate: `${x}px ${y}px` }, { translate: "0 0" }], { duration: level() === "light" ? 220 : 360 }, "layout");
    }
  }
  function ripple(event) {
    if (!enabled() || editable() || event.isPrimary === false || cleanups.size >= 20) return;
    const host = event.target.closest(".button, .quiz-option, .quiz-pack, .album-box, .profile-card, .entertainment-more");
    if (!host || host.disabled || event.target.closest("input, textarea, select, [contenteditable]")) return;
    const rect = host.getBoundingClientRect();
    const surface = document.createElement("span"), circle = document.createElement("span");
    host.classList.add("motion-ripple-host");
    surface.className = "motion-ripple-surface"; circle.className = "motion-ripple";
    surface.setAttribute("aria-hidden", "true");
    const size = Math.hypot(rect.width, rect.height) * 2;
    circle.style.width = circle.style.height = `${size}px`;
    circle.style.left = `${event.clientX - rect.left}px`; circle.style.top = `${event.clientY - rect.top}px`;
    surface.append(circle); host.append(surface);
    transient(surface, play(circle, [{ transform: "translate(-50%, -50%) scale(0)", opacity: .3 },
      { transform: "translate(-50%, -50%) scale(1)", opacity: 0 }], { duration: level() === "light" ? 400 : 600 }));
  }
  function resetPointer() {
    if (magnet) magnet.style.translate = "";
    if (lit) lit.removeAttribute("data-motion-lit");
    if (tilted) { tilted.style.rotate = ""; tilted.style.translate = ""; tilted.style.setProperty("--note-y", "0px"); }
    magnet = lit = tilted = null;
  }
  function pointerEffects(event) {
    resetPointer();
    if (!event || !enabled() || editable()) return;
    const strength = level() === "light" ? 2 : 4;
    if (event.pointerType === "mouse") {
      magnet = event.target.closest(".button, .quiz-change-pack, .wheel-reset");
      if (magnet && !magnet.disabled) {
        const bounds = magnet.getBoundingClientRect();
        magnet.classList.add("motion-magnet");
        magnet.style.translate = `${((event.clientX - bounds.left) / bounds.width - .5) * strength * 2}px ${((event.clientY - bounds.top) / bounds.height - .5) * strength * 2}px`;
      }
      lit = event.target.closest(".profile-card, .album-box");
      if (lit) {
        const bounds = lit.getBoundingClientRect();
        lit.style.setProperty("--spot-x", `${event.clientX - bounds.left}px`);
        lit.style.setProperty("--spot-y", `${event.clientY - bounds.top}px`);
        lit.setAttribute("data-motion-lit", "true");
      }
    }
    if (note && note.contains(event.target)) {
      const bounds = note.getBoundingClientRect();
      tilted = note;
      note.style.rotate = `${((event.clientX - bounds.left) / bounds.width - .5) * (level() === "light" ? 2 : 6)}deg`;
      note.style.setProperty("--note-y", `${((event.clientY - bounds.top) / bounds.height - .5) * 4}px`);
    }
  }
  function parallax() {
    if (!hero) return;
    const bounds = hero.getBoundingClientRect();
    const distance = enabled() && !editable() ? Math.max(-1, Math.min(1, -bounds.top / Math.max(bounds.height, 1))) : 0;
    const amount = level() === "light" ? 5 : narrow.matches ? 9 : 16;
    heroPhoto?.style.setProperty("--parallax-y", `${distance * amount}px`);
    note?.style.setProperty("--parallax-y", `${-distance * amount * .45}px`);
    hero.style.setProperty("--parallax-decor", `${distance * amount * .7}px`);
  }
  function wind() {
    if (windPlayed || !enabled() || editable()) return;
    windPlayed = true;
    const targets = [...(hero?.querySelectorAll("img, .theme-corner-icon") || [])].slice(0, 8);
    const angle = level() === "light" ? .7 : 1.8;
    targets.forEach((element, index) => play(element, [{ rotate: "0deg" }, { rotate: `${angle}deg`, offset: .35 },
      { rotate: `${-angle * .45}deg`, offset: .7 }, { rotate: "0deg" }], { duration: 1000, delay: index * 65 }, "wind"));
  }
  function updateTimeline() {
    if (!timeline || document.hidden) return;
    const bounds = timeline.getBoundingClientRect(), line = window.innerHeight * .65;
    timeline.style.setProperty("--timeline-progress", String(Math.max(0, Math.min(1, (line - bounds.top) / Math.max(bounds.height, 1)))));
    if (!enabled() || editable()) return;
    timeline.querySelectorAll(".moment-dot").forEach(dot => {
      const position = dot.getBoundingClientRect();
      if (dot.closest(".moment")?.hidden || reached.has(dot) || position.top > line) return;
      reached.add(dot);
      if (position.bottom < 0) return;
      play(dot, [{ boxShadow: "0 0 0 0 rgb(var(--accent-rgb) / 0%)" },
        { boxShadow: "0 0 0 8px rgb(var(--accent-rgb) / 22%)", offset: .45 },
        { boxShadow: "0 0 0 12px rgb(var(--accent-rgb) / 0%)" }], { duration: 650 }, "milestone");
    });
  }
  function deformString(state, x, y) {
    if (!state.path || !state.points) return;
    const values = [...state.points];
    values[0] += x * state.ratioX; values[1] += y * state.ratioY;
    values[2] += x * state.ratioX * .6; values[3] += y * state.ratioY * .6;
    state.path.setAttribute("d", `M${values[0]} ${values[1]} C${values.slice(2).join(" ")}`);
  }
  function resetBalloon(state) {
    if (!state) return;
    state.balloon.style.translate = "";
    state.balloon.classList.remove("motion-dragging");
    if (state.path) state.path.setAttribute("d", state.original);
    try { state.balloon.releasePointerCapture(state.pointerId); } catch (_) {}
  }
  function cancelBalloonDrag() { resetBalloon(drag); resetBalloon(returning); drag = returning = null; }
  function beginDrag(event) {
    if (!enabled() || editable() || event.isPrimary === false || (event.button !== undefined && event.button !== 0)) return;
    const balloon = event.target.closest(".dream-balloon");
    if (!balloon || balloon.disabled) return;
    cancelBalloonDrag();
    const bouquet = balloon.closest(".dream-bouquet");
    const path = bouquet.querySelector(`[data-string-slot="${balloon.dataset.dreamSlot}"]`);
    const svg = path?.closest("svg"), box = svg?.getBoundingClientRect();
    const viewBox = svg?.getAttribute("viewBox").split(/\s+/).map(Number);
    drag = { balloon, pointerId: event.pointerId, type: event.pointerType, startX: event.clientX, startY: event.clientY,
      x: 0, y: 0, moved: false, path, original: path?.getAttribute("d"),
      points: path?.getAttribute("d").match(/-?\d*\.?\d+(?:e[+-]?\d+)?/gi)?.map(Number),
      ratioX: box?.width ? viewBox[2] / box.width : 1, ratioY: box?.height ? viewBox[3] / box.height : 1 };
  }
  function moveDrag(event) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const x = event.clientX - drag.startX, y = event.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.hypot(x, y) < 9) return;
      if (drag.type !== "mouse" && Math.abs(y) > Math.abs(x) * 1.1) { resetBalloon(drag); drag = null; return; }
      drag.moved = true;
      drag.balloon.classList.add("motion-dragging");
      try { drag.balloon.setPointerCapture(event.pointerId); } catch (_) {}
    }
    const maximum = level() === "light" ? 28 : narrow.matches ? 40 : 60;
    drag.x = Math.tanh(x / maximum) * maximum; drag.y = Math.tanh(y / maximum) * maximum;
    queue();
  }
  function endDrag(event) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const current = drag; drag = null;
    if (!current.moved) { resetBalloon(current); return; }
    blockedClicks.add(current.balloon);
    window.setTimeout(() => blockedClicks.delete(current.balloon), 450);
    try { current.balloon.releasePointerCapture(current.pointerId); } catch (_) {}
    returning = { ...current, started: null };
    queue();
  }
  function tick(time) {
    frame = 0;
    if (!enabled()) return;
    pointerEffects(pointer);
    if (timelineDirty) { updateTimeline(); parallax(); timelineDirty = false; }
    if (drag?.moved) { drag.balloon.style.translate = `${drag.x}px ${drag.y}px`; deformString(drag, drag.x, drag.y); }
    if (returning) {
      if (returning.started === null) returning.started = time;
      const progress = Math.min(1, (time - returning.started) / (level() === "light" ? 400 : 700));
      const spring = (1 - progress) ** 3 * Math.cos(progress * Math.PI * 2.5);
      const x = returning.x * spring, y = returning.y * spring;
      returning.balloon.style.translate = `${x}px ${y}px`; deformString(returning, x, y);
      if (progress === 1) { resetBalloon(returning); returning = null; } else queue();
    }
  }
  function queue() {
    if (!enabled()) { if (timelineDirty && !document.hidden) { updateTimeline(); timelineDirty = false; } return; }
    if (!frame) frame = window.requestAnimationFrame(tick);
  }
  function svgElement(name, attributes) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
    return element;
  }
  function traceFrame(host) {
    if (!enabled() || editable() || !host || host.querySelector(".motion-frame-trace") || cleanups.size >= 20) return;
    const bounds = host.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    host.classList.add("motion-selected-host");
    const svg = svgElement("svg", { class: "motion-frame-trace", viewBox: `0 0 ${bounds.width} ${bounds.height}`, "aria-hidden": "true", preserveAspectRatio: "none" });
    const rect = svgElement("rect", { x: 2, y: 2, width: Math.max(0, bounds.width - 4), height: Math.max(0, bounds.height - 4), rx: 14, pathLength: 1 });
    svg.append(rect); host.append(svg);
    play(rect, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 650 });
    transient(svg, play(svg, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .7 }, { opacity: 0 }], { duration: 950 }));
  }
  function reflection(host) {
    const cover = host?.querySelector(".album-cover-stack");
    if (!enabled() || editable() || !cover?.querySelector("img") || cover.querySelector(".motion-reflection-clip") || cleanups.size >= 20) return;
    const clip = document.createElement("span"), beam = document.createElement("span");
    clip.className = "motion-reflection-clip"; beam.className = "motion-reflection"; clip.setAttribute("aria-hidden", "true");
    clip.append(beam); cover.append(clip);
    transient(clip, play(beam, [{ translate: "-150% 0", opacity: 0 }, { opacity: .7, offset: .35 },
      { translate: "150% 0", opacity: 0 }], { duration: level() === "light" ? 450 : 750 }));
  }
  function selectCard(target) {
    const host = target.closest(".album-box, .moment-card");
    if (!host) return;
    traceFrame(host); if (host.classList.contains("album-box")) reflection(host);
  }
  function panel(element, anchor, opening, done = () => {}) {
    const previous = panels.get(element);
    if (previous?.opening === opening) { previous.done = done; return; }
    const token = { opening, done }; panels.set(element, token);
    active.get(element)?.get("panel")?.cancel();
    const finish = () => { if (panels.get(element) === token) { panels.delete(element); element.inert = false; token.done(); } };
    if (!enabled() || typeof element.getBoundingClientRect !== "function" || !anchor?.getBoundingClientRect) { finish(); return; }
    element.classList.add("motion-panel");
    const box = element.getBoundingClientRect(), source = anchor.getBoundingClientRect();
    const distant = !source.width || !source.height;
    const x = source.left + source.width / 2 - box.left - box.width / 2;
    const y = source.top + source.height / 2 - box.top - box.height / 2;
    const compact = level() === "light" || distant;
    const small = compact ? { opacity: 0, transform: "translateY(-4px) scale(.98)" }
      : { opacity: 0, transform: `translate(${x}px, ${y}px) scale(${Math.max(.12, source.width / Math.max(box.width, 1))}, ${Math.max(.08, source.height / Math.max(box.height, 1))})` };
    const large = { opacity: 1, transform: "translate(0, 0) scale(1)" };
    element.inert = !opening;
    const animation = play(element, opening ? [small, large] : [large, small], { duration: compact ? 180 : opening ? 340 : 240, fill: "both" }, "panel");
    if (animation) animation.finished.then(finish, finish); else finish();
  }
  function storyOpening(source, book) {
    if (!enabled() || editable()) return;
    const spread = book.querySelector(".story-book-spread");
    if (spread) play(spread, [{ opacity: .4, translate: "0 5px" }, { opacity: 1, translate: "0 0" }], { duration: 260 }, "book-open");
    const from = source.getBoundingClientRect(), to = book.getBoundingClientRect();
    const x = from.left + from.width / 2, y = from.top + from.height / 2, endX = to.left + 24, endY = to.top + 24;
    const svg = svgElement("svg", { class: "motion-story-thread", viewBox: `0 0 ${window.innerWidth} ${window.innerHeight}`, "aria-hidden": "true" });
    const path = svgElement("path", { d: `M${x} ${y} C${x + (endX - x) * .45} ${y - 45} ${endX - 40} ${endY + 40} ${endX} ${endY}`, pathLength: 1 });
    svg.append(path); book.append(svg);
    play(path, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0, offset: .45 }, { strokeDashoffset: 0, offset: .65 }, { strokeDashoffset: -1 }], { duration: 1100 });
    transient(svg, play(svg, [{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .8 }, { opacity: 0 }], { duration: 1100 }));
  }
  function constellation(container) {
    if (!enabled() || cleanups.size >= 20) return;
    const svg = svgElement("svg", { viewBox: "0 0 400 240", "aria-hidden": "true", class: "motion-constellation" });
    const points = level() === "light" ? [[50, 150], [130, 70], [240, 110], [340, 45]]
      : [[45, 155], [100, 80], [165, 120], [205, 45], [250, 115], [325, 70], [355, 155]];
    const path = svgElement("path", { d: points.map(([x, y], index) => `${index ? "L" : "M"}${x} ${y}`).join(" "), pathLength: 1 });
    svg.append(path);
    points.forEach(([cx, cy]) => svg.append(svgElement("circle", { cx, cy, r: 3 })));
    container.append(svg);
    play(path, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 850 }, "stars");
    transient(svg, play(svg, [{ opacity: 0 }, { opacity: 1, offset: .25 }, { opacity: 1, offset: .7 }, { opacity: 0 }], { duration: 1500 }));
  }
  function savedText(elements) {
    refresh();
    if (!enabled()) return;
    elements.forEach(element => {
      window.clearTimeout(inkTimers.get(element));
      element.classList.remove("motion-ink");
      void element.offsetWidth;
      element.classList.add("motion-ink");
      inkTimers.set(element, window.setTimeout(() => { element.classList.remove("motion-ink"); inkTimers.delete(element); }, 950));
    });
  }
  function dayOpening(sky) {
    refresh();
    if (!enabled()) return;
    const opening = document.createElement("div"); opening.className = "motion-day-opening"; opening.setAttribute("aria-hidden", "true");
    const left = document.createElement("span"), right = document.createElement("span");
    opening.append(left, right); sky.append(opening);
    const duration = level() === "light" ? 650 : 1200;
    play(left, [{ translate: "0 0", opacity: .8 }, { translate: "-70% -8%", opacity: 0 }], { duration });
    play(right, [{ translate: "0 0", opacity: .8 }, { translate: "70% -8%", opacity: 0 }], { duration });
    transient(opening, play(opening, [{ opacity: 1 }, { opacity: 0 }], { duration }));
  }
  function revealProfiles() {
    if (!profiles || !profileVisible || profilePlayed || !enabled() || editable()) return;
    profilePlayed = true;
    const svg = svgElement("svg", { viewBox: "0 0 1000 1000", preserveAspectRatio: "none", class: "motion-profile-lines", "aria-hidden": "true" });
    const paths = narrow.matches ? ["M500 50 Q250 250 500 500", "M500 950 Q750 750 500 500"]
      : ["M50 500 Q250 250 500 500", "M950 500 Q750 750 500 500"];
    paths.forEach(d => {
      const path = svgElement("path", { d, pathLength: 1 }); svg.append(path);
      play(path, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 850 });
    });
    profiles.classList.add("motion-profile-host"); profiles.append(svg);
    const heart = document.createElement("span"); heart.className = "motion-profile-heart"; heart.textContent = "♥"; heart.setAttribute("aria-hidden", "true"); profiles.append(heart);
    transient(heart, play(heart, [{ opacity: 0, scale: .6 }, { opacity: 0, offset: .55 }, { opacity: 1, scale: 1, offset: .75 }, { opacity: 0, scale: 1.1 }], { duration: 1400 }));
    transient(svg, play(svg, [{ opacity: .8 }, { opacity: .8, offset: .6 }, { opacity: 0 }], { duration: 1400 }));
  }
  function stop() {
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0; pointer = null; resetPointer(); cancelBalloonDrag();
    heroPhoto?.style.setProperty("--parallax-y", "0px"); note?.style.setProperty("--parallax-y", "0px"); hero?.style.setProperty("--parallax-decor", "0px");
    active.forEach(channels => channels.forEach(animation => animation.cancel())); active.clear();
    [...cleanups].forEach(remove => remove());
    inkTimers.forEach((timer, element) => { window.clearTimeout(timer); element.classList.remove("motion-ink"); }); inkTimers.clear();
    document.querySelectorAll(".motion-paper-pressed").forEach(card => card.classList.remove("motion-paper-pressed"));
  }
  let policy = "";
  function refresh() {
    const next = `${enabled() ? level() : "off"}:${editable()}`;
    if (next === policy) return;
    policy = next; stop();
    timelineDirty = true;
    root.dataset.enhancedMotion = enabled() ? level() : "off";
    root.dataset.motionEditing = String(editable());
    revealProfiles(); wind(); queue();
  }
  document.querySelectorAll(".profile-card, .album-box").forEach(card => {
    const light = document.createElement("span"); light.className = "motion-spotlight"; light.setAttribute("aria-hidden", "true"); card.classList.add("motion-light-host"); card.append(light);
  });
  function registerPaper() { document.querySelectorAll(".moment-card").forEach(card => {
    if (card.querySelector(".motion-paper-corner")) return;
    const corner = document.createElement("span"); corner.className = "motion-paper-corner"; corner.setAttribute("aria-hidden", "true"); card.classList.add("motion-paper-host"); card.append(corner);
  }); }
  registerPaper();
  if (note) note.classList.add("motion-note");
  if (heroPhoto) heroPhoto.classList.add("motion-parallax-photo");
  if (profiles) new IntersectionObserver(entries => { profileVisible = entries.some(entry => entry.isIntersecting); revealProfiles(); }, { threshold: .15 }).observe(profiles);
  document.addEventListener("pointerdown", event => {
    ripple(event); beginDrag(event); selectCard(event.target);
    const card = event.target.closest(".moment-card");
    if (card && enabled() && !editable()) card.classList.add("motion-paper-pressed");
    if (event.pointerType !== "mouse") { pointer = event; queue(); }
  }, { passive: true });
  document.addEventListener("pointermove", event => {
    moveDrag(event);
    if (event.pointerType === "mouse" || drag || event.buttons) { pointer = event; queue(); }
  }, { passive: true });
  const release = event => {
    endDrag(event);
    document.querySelectorAll(".motion-paper-pressed").forEach(card => card.classList.remove("motion-paper-pressed"));
    if (event.pointerType !== "mouse") { pointer = null; resetPointer(); }
  };
  document.addEventListener("pointerup", release, { passive: true });
  document.addEventListener("pointercancel", event => { cancelBalloonDrag(); release(event); }, { passive: true });
  document.addEventListener("pointerout", event => { if (event.relatedTarget === null) { pointer = null; resetPointer(); } }, { passive: true });
  document.addEventListener("pointerover", event => {
    const host = event.target.closest(".album-box, .moment-card");
    if (event.pointerType === "mouse" && host && !host.contains(event.relatedTarget)) selectCard(event.target);
  }, { passive: true });
  document.addEventListener("focusin", event => selectCard(event.target));
  document.addEventListener("click", event => {
    const balloon = event.target.closest(".dream-balloon");
    if (blockedClicks.has(balloon)) { blockedClicks.delete(balloon); event.preventDefault(); event.stopPropagation(); }
  }, true);
  window.addEventListener("scroll", () => { timelineDirty = true; pointer = null; resetPointer(); queue(); }, { passive: true });
  window.addEventListener("resize", () => { timelineDirty = true; pointer = null; resetPointer(); cancelBalloonDrag(); queue(); });
  window.addEventListener("blur", stop);
  window.addEventListener("focus", () => { refresh(); queue(); });
  ["app-effects-level-change", "app-album-focus-change", "visibilitychange"].forEach(name => document.addEventListener(name, refresh));
  document.addEventListener("app-theme-change", () => { stop(); timelineDirty = true; refresh(); queue(); });
  document.addEventListener("app-text-change", () => { timelineDirty = true; queue(); });
  document.addEventListener("app-stories-change", () => { registerPaper(); timelineDirty = true; queue(); });
  motion.addEventListener("change", refresh);
  new MutationObserver(refresh).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  window.appAnimations = Object.freeze({ enabled, capture, reflow, play, constellation, savedText, dayOpening, cancelBalloonDrag,
    panel, storyOpening });
  refresh();
})();
