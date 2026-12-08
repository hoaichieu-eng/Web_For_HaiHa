"use strict";

(() => {
  const layer = document.createElement("div");
  layer.className = "theme-effects";
  layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mobile = window.matchMedia("(max-width: 760px)");
  const levelKey = "site-effects-level";
  const levels = ["off", "light", "full"];
  let level = mobile.matches ? "light" : "full";
  try {
    const saved = localStorage.getItem(levelKey);
    if (levels.includes(saved)) level = saved;
  } catch (_) {}
  document.documentElement.dataset.effectsLevel = level;
  const levelInputs = [...document.querySelectorAll('input[name="effects-level"]')];
  const levelNote = document.getElementById("effects-level-note");
  const suspended = () => reducedMotion.matches || document.hidden || level === "off"
    || document.documentElement.dataset.albumFocus === "true";
  const trail = document.createElement("div");
  trail.className = "love-cursor-trail";
  trail.setAttribute("aria-hidden", "true");
  const trailParticles = new Map();
  const trailDesigns = {
    spring: { shapes: ["petal", "dust"], dark: ["#ae245f", "#7b278c"], light: ["#ff9bc9", "#e6b3ff"] },
    summer: { shapes: ["sunray", "spark"], dark: ["#945500", "#236c91"], light: ["#ffe27a", "#aee7ff"] },
    autumn: { shapes: ["leaf", "leaf"], dark: ["#a54413", "#8d3527"], light: ["#ffba69", "#ffd789"] },
    winter: { shapes: ["snow", "snow"], dark: ["#246f9e", "#4055a3"], light: ["#effaff", "#a9ddff"] },
    day: { shapes: ["spark", "dust"], dark: ["#976000", "#2578a5"], light: ["#ffe393", "#aae5ff"] },
    "birthday-me": { shapes: ["confetti", "party-star"], dark: ["#b32b83", "#326cb0", "#956400"], light: ["#ffafe6", "#a9e7ff", "#ffe38f"] },
    "birthday-her": { shapes: ["confetti", "party-star"], dark: ["#b32b83", "#326cb0", "#956400"], light: ["#ffafe6", "#a9e7ff", "#ffe38f"] },
    tet: { shapes: ["flower", "petal"], dark: ["#a66b00", "#c13469"], light: ["#ffe176", "#ffb0d0"] },
    anniversary: { shapes: ["ring", "spark"], dark: ["#8d620c", "#7150a3"], light: ["#ffe7ac", "#e5d0ff"] },
  };
  let trailAttached = false, lastTrailTime = -Infinity, lastTrailPoint = null, touchPointer = null, trailSequence = 0;
  function clearTrail() {
    trailParticles.forEach(timeout => window.clearTimeout(timeout));
    trailParticles.clear();
    trail.replaceChildren();
    if (trailAttached) trail.remove();
    trailAttached = false;
    lastTrailTime = -Infinity;
    lastTrailPoint = null;
    touchPointer = null;
  }
  function trailColors(target, design) {
    // Composite transparent surfaces over their parents; gradients use their first stop.
    const background = [0, 0, 0];
    let remaining = 1;
    for (let node = target || document.body; node && remaining > .01; node = node.parentElement) {
      const style = window.getComputedStyle(node);
      const gradient = style.backgroundImage.match(/rgba?\([^)]+\)/)?.[0];
      for (const color of [gradient, style.backgroundColor]) {
        const channels = color?.match(/[\d.]+/g)?.map(Number);
        if (!channels || channels.length < 3) continue;
        const alpha = channels[3] ?? 1;
        for (let index = 0; index < 3; index += 1) background[index] += channels[index] * alpha * remaining;
        remaining *= 1 - alpha;
      }
    }
    const luminance = channels => channels.map(value => {
      const channel = value / 255;
      return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
    }).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
    const base = luminance(background.map(value => value + 255 * remaining));
    const contrast = hex => {
      const light = luminance(hex.match(/[\da-f]{2}/gi).map(value => parseInt(value, 16)));
      return (Math.max(light, base) + .05) / (Math.min(light, base) + .05);
    };
    const dark = design?.dark || ["#b01464", "#5b21b6"], light = design?.light || ["#ff91cf", "#ffe88a"];
    return Math.min(...light.map(contrast)) > Math.min(...dark.map(contrast))
      ? { colors: light, halo: "#3b164f" } : { colors: dark, halo: "#ffffff" };
  }
  function followPointer(event) {
    if (suspended() || event.isPrimary === false || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
    if (event.pointerType !== "mouse" && event.pointerId !== touchPointer) return;
    const delay = level === "light" ? 70 : 32;
    if (event.timeStamp - lastTrailTime < delay) return;
    if (event.timeStamp - lastTrailTime > 150) lastTrailPoint = null;
    const point = { x: event.clientX, y: event.clientY };
    if (lastTrailPoint && Math.hypot(point.x - lastTrailPoint.x, point.y - lastTrailPoint.y) < 6) return;
    lastTrailTime = event.timeStamp;
    const count = level === "light" ? 1 : 3;
    const limit = level === "light" ? 12 : mobile.matches ? 24 : 36;
    if (trailParticles.size >= limit) { lastTrailPoint = point; return; }
    const night = document.documentElement.dataset.theme === "night";
    const theme = document.documentElement.dataset.theme;
    const design = Object.hasOwn(trailDesigns, theme) ? trailDesigns[theme] : null;
    const palette = night ? { colors: ["#f8fcff", "#b9e2ff"], halo: "#205ca0" } : trailColors(event.target, design);
    if (!trailAttached) { document.body.append(trail); trailAttached = true; }
    for (let index = 0; index < count && trailParticles.size < limit; index += 1) {
      const particle = document.createElement("span");
      const prominent = trailSequence++ % 3 === 0;
      const kind = night ? "star" : design?.shapes[prominent ? 0 : 1] || "dust";
      particle.className = night
        ? `love-trail-particle love-trail-star${prominent ? "" : " love-trail-star-small"}`
        : `love-trail-particle love-trail-${kind}`;
      particle.textContent = { star: "✦", sunray: "☀\uFE0E", spark: "✧", snow: "❄\uFE0E", flower: "✿", "party-star": "✦" }[kind] || "";
      particle.style.setProperty("--trail-size", `${prominent ? 13 + Math.random() * 5 : 6 + Math.random() * 3}px`);
      const fraction = (index + 1) / count;
      particle.style.left = `${lastTrailPoint ? lastTrailPoint.x + (point.x - lastTrailPoint.x) * fraction : point.x}px`;
      particle.style.top = `${lastTrailPoint ? lastTrailPoint.y + (point.y - lastTrailPoint.y) * fraction : point.y}px`;
      const color = palette.colors.length > 2 ? (trailSequence - 1) % palette.colors.length : prominent ? 0 : 1;
      particle.style.setProperty("--trail-color", palette.colors[color]);
      particle.style.setProperty("--trail-halo", palette.halo);
      particle.style.setProperty("--trail-x", `${Math.random() * 12 - 6}px`);
      particle.style.setProperty("--trail-rise", `${14 + Math.random() * 14}px`);
      particle.style.setProperty("--trail-turn", `${Math.random() * 24 - 12}deg`);
      particle.style.setProperty("--trail-duration", `${level === "light" ? 900 : 1200}ms`);
      function removeParticle() {
        if (!trailParticles.has(particle)) return;
        window.clearTimeout(trailParticles.get(particle));
        trailParticles.delete(particle);
        particle.remove();
        if (!trailParticles.size && trailAttached) { trail.remove(); trailAttached = false; }
      }
      trailParticles.set(particle, window.setTimeout(removeParticle, 1300));
      particle.addEventListener("animationend", removeParticle, { once: true });
      trail.append(particle);
    }
    lastTrailPoint = point;
  }
  document.addEventListener("pointerdown", event => {
    if (event.isPrimary === false) return;
    if (event.pointerType !== "mouse") touchPointer = event.pointerId;
    lastTrailPoint = null;
    lastTrailTime = -Infinity;
    followPointer(event);
  }, { passive: true });
  document.addEventListener("pointermove", followPointer, { passive: true });
  document.addEventListener("pointerup", event => { if (event.pointerId === touchPointer) { touchPointer = null; lastTrailPoint = null; } }, { passive: true });
  document.addEventListener("pointercancel", clearTrail, { passive: true });
  document.addEventListener("pointerout", event => { if (event.relatedTarget === null) { lastTrailPoint = null; touchPointer = null; } }, { passive: true });
  function syncPreference() {
    levelInputs.forEach(input => { input.checked = input.value === level; });
    if (levelNote) levelNote.textContent = reducedMotion.matches ? "Thiết bị đang bật giảm chuyển động; hiệu ứng trang trí được tắt."
      : level === "off" ? "Đã tắt chuyển động trang trí. Màu giao diện được giữ nguyên."
      : level === "light" ? "Ít hạt rơi, không có pháo hoa lớn. Màu giao diện được giữ nguyên."
      : "Hiển thị đầy đủ hiệu ứng của theme đang chọn.";
  }
  const patterns = {
    hearts: ["heart"], blossoms: ["petal", "flower"], sunlight: ["spark", "spark", "butterfly"],
    leaves: ["leaf"], snow: ["snow"], "birthday-me": ["balloon", "star"],
    "birthday-her": ["balloon", "petal"], romance: ["heart", "petal"], tet: ["flower", "petal"],
  };
  let timer = null;
  let effect = document.documentElement.dataset.effect || "hearts";
  let transition = null, revision = 0;
  let emitted = 0, celebration = null, celebrationTimer = null;
  function firework(container, left, top, count) {
    const burst = document.createElement("span");
    burst.className = "holiday-firework";
    burst.style.left = left;
    burst.style.top = top;
    for (let index = 0; index < count; index += 1) {
      const spark = document.createElement("i");
      const angle = index * Math.PI * 2 / count;
      spark.style.setProperty("--spark-x", `${Math.cos(angle) * 75}px`);
      spark.style.setProperty("--spark-y", `${Math.sin(angle) * 75}px`);
      burst.append(spark);
    }
    burst.addEventListener("animationend", event => { if (event.target === burst) burst.remove(); });
    container.append(burst);
  }
  function cancelCelebration() {
    window.clearTimeout(celebrationTimer);
    celebrationTimer = null;
    celebration?.remove();
    celebration = null;
  }
  function celebrate(kind) {
    cancelCelebration();
    if (suspended()) return;
    celebration = document.createElement("div");
    celebration.className = "celebration-effects";
    celebration.setAttribute("aria-hidden", "true");
    document.body.append(celebration);
    const hearts = kind === "anniversary" ? (level === "light" ? 10 : mobile.matches ? 36 : 110) : 0;
    const count = hearts + (level === "light" ? 8 : mobile.matches ? 18 : 40);
    for (let index = 0; index < count; index += 1) {
      const particle = document.createElement("span");
      particle.className = "celebration-particle" + (index < hearts ? " celebration-heart" : "");
      particle.textContent = index < hearts ? "♥" : "";
      particle.style.left = `${20 + Math.random() * 60}%`;
      particle.style.top = `${20 + Math.random() * 35}%`;
      particle.style.setProperty("--burst-x", `${Math.random() * 90 - 45}vw`);
      particle.style.setProperty("--burst-y", `${Math.random() * 100 - 40}vh`);
      particle.style.setProperty("--burst-delay", `${Math.random() * .6}s`);
      particle.style.setProperty("--particle-color", `var(--effect-${index % 3 + 1})`);
      celebration.append(particle);
    }
    for (let index = 0; index < (level === "light" ? 0 : mobile.matches ? 2 : 4); index += 1) {
      firework(celebration, `${15 + index * 22}%`, `${20 + index % 2 * 20}%`, mobile.matches ? 8 : 12);
    }
    celebrationTimer = window.setTimeout(cancelCelebration, 4000);
  }
  function setLevel(next) {
    if (!levels.includes(next)) return;
    level = next;
    document.documentElement.dataset.effectsLevel = level;
    try { localStorage.setItem(levelKey, level); } catch (_) {}
    syncPreference();
    restart();
    document.dispatchEvent(new CustomEvent("app-effects-level-change", { detail: { level } }));
  }
  window.appThemeEffects = Object.freeze({ celebrate, cancelCelebration, getLevel: () => level, setLevel });
  function emit() {
    if (effect === "stars" || effect === "daylight") return;
    if (suspended() || layer.childElementCount >= (level === "light" ? (mobile.matches ? 4 : 6) : (mobile.matches ? 10 : 18))) return;
    const choices = patterns[effect] || patterns.hearts;
    const kind = choices[Math.floor(Math.random() * choices.length)];
    const particle = document.createElement("span");
    particle.className = `theme-particle particle-${kind}`;
    particle.textContent = { heart: "♡", flower: "✿", snow: "❄", star: "✦", spark: "✧", sun: "☀" }[kind] || "";
    particle.style.left = `${3 + Math.random() * 94}%`;
    particle.style.top = effect === "sunlight" ? `${15 + Math.random() * 65}%` : "-40px";
    if (kind === "balloon") particle.style.top = "calc(100% + 40px)";
    particle.style.setProperty("--particle-size", `${12 + Math.random() * 10}px`);
    particle.style.setProperty("--particle-duration", `${(effect === "leaves" ? 16 : 10) + Math.random() * 5}s`);
    particle.style.setProperty("--particle-sway", `${Math.random() * 64 - 32}px`);
    particle.style.setProperty("--particle-turn", `${Math.random() * 180 - 90}deg`);
    particle.style.setProperty("--particle-color", effect === "snow" ? "#ffffff" : `var(--effect-${Math.floor(Math.random() * 3) + 1})`);
    particle.addEventListener("animationend", () => particle.remove(), { once: true });
    layer.append(particle);
    emitted += 1;
    if (level === "full" && effect === "tet" && emitted % 8 === 0) firework(layer, emitted % 16 ? "12%" : "88%", "25%", mobile.matches ? 8 : 12);
  }
  async function restart(animate = false) {
    const run = ++revision;
    clearTrail();
    cancelCelebration();
    window.clearInterval(timer);
    timer = null;
    transition?.cancel();
    transition = null;
    if (suspended()) {
      layer.replaceChildren();
      layer.dataset.effect = "none";
      return;
    }
    const fade = animate && typeof layer.animate === "function";
    if (fade && layer.childElementCount) {
      transition = layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: "ease-in", fill: "both" });
      await transition.finished.catch(() => {});
      if (run !== revision) return;
      transition.cancel();
    }
    layer.replaceChildren();
    effect = document.documentElement.dataset.effect || "hearts";
    emitted = 0;
    layer.dataset.effect = effect;
    emit();
    if (effect !== "stars" && effect !== "daylight") timer = window.setInterval(emit, level === "light" ? (mobile.matches ? 2600 : 2200) : (mobile.matches ? 1600 : 1000));
    if (fade) {
      const incoming = layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: "ease-out", fill: "both" });
      transition = incoming;
      incoming.finished.then(() => {
        if (run !== revision) return;
        incoming.cancel();
        transition = null;
      }).catch(() => {});
    }
  }
  document.addEventListener("app-theme-change", () => restart(true));
  document.addEventListener("app-album-focus-change", () => restart());
  document.addEventListener("visibilitychange", () => restart());
  reducedMotion.addEventListener("change", () => { syncPreference(); restart(); });
  mobile.addEventListener("change", () => restart());
  levelInputs.forEach(input => input.addEventListener("change", () => { if (input.checked) setLevel(input.value); }));
  syncPreference();
  restart();
})();
