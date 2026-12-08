"use strict";

(() => {
  const themes = {
    rose: { background: "#fbf5ef", effect: "hearts", label: "Hồng kem" },
    sage: { background: "#f5f7f1", effect: "hearts", label: "Xanh sage" },
    lavender: { background: "#f8f5fc", effect: "hearts", label: "Tím lavender" },
    ocean: { background: "#f2f8fb", effect: "hearts", label: "Xanh biển" },
    caramel: { background: "#faf4eb", effect: "hearts", label: "Nâu caramel" },
    spring: { background: "#fff0f5", effect: "blossoms", label: "Mùa xuân · Hoa rơi" },
    summer: { background: "#fff2b3", effect: "sunlight", label: "Mùa hạ · Nắng dịu" },
    autumn: { background: "#fdf5e6", effect: "leaves", label: "Mùa thu · Lá vàng" },
    winter: { background: "#f0f8ff", effect: "snow", label: "Mùa đông · Tuyết rơi" },
    night: { background: "#0d1428", effect: "stars", label: "Ban đêm · Bầu trời sao" },
    day: { background: "#ffffff", effect: "daylight", label: "Ban ngày · Nắng và mây" },
    "birthday-me": { background: "#fff9e6", effect: "birthday-me", label: "Sinh nhật Chiều · 22/06" },
    "birthday-her": { background: "#fff9e6", effect: "birthday-her", label: "Sinh nhật Hải Hà · 07/03" },
    anniversary: { background: "#fbf1eb", effect: "romance", label: "Kỷ niệm bên nhau · 17/01" },
    tet: { background: "#fff6e5", effect: "tet", label: "Tết Nguyên đán · Mùng 1 tháng Giêng" },
  };
  const storageKey = "site-theme", overrideKey = "site-theme-override-date", modeKey = "site-theme-mode";
  let preferred = "rose", mode = "auto", overrideDate = "", selected = "", picker = null;
  let themeTransition = null, transitionRevision = 0;
  let pendingSelection = null, pickerClosing = false;
  try {
    const stored = localStorage.getItem(storageKey);
    if (Object.hasOwn(themes, stored)) { preferred = stored; mode = "manual"; }
    overrideDate = localStorage.getItem(overrideKey) || "";
    const savedMode = localStorage.getItem(modeKey);
    if (["auto", "manual", "day-night"].includes(savedMode)) mode = savedMode;
  } catch (_) {}

  function refresh(animate = false) {
    if (document.documentElement.dataset.effectsLevel === "off") animate = false;
    const state = window.appOccasions.getState();
    const dates = window.appOccasions.dates;
    if (dates) {
      const format = value => `${String(value.day).padStart(2, "0")}/${String(value.month).padStart(2, "0")}`;
      themes["birthday-me"].label = `Sinh nhật Chiều · ${format(dates.birthdayMe)}`;
      themes["birthday-her"].label = `Sinh nhật Hải Hà · ${format(dates.birthdayHer)}`;
    }
    const automatic = mode !== "day-night" && state.occasion && overrideDate !== state.dateKey;
    const hour = (new Date().getUTCHours() + 7) % 24;
    const timedTheme = hour >= 6 && hour < 18 ? "day" : "night";
    const priority = window.appFeatureTools?.settings().themePriority || "current";
    const next = mode === "manual" && overrideDate === state.dateKey ? preferred
      : priority === "holidays" && state.occasion ? state.occasion
      : priority === "day-night" ? timedTheme : priority === "season" ? state.season
      : mode === "day-night" ? timedTheme : automatic ? state.occasion : mode === "auto" ? state.season : preferred;
    document.documentElement.dataset.themeMode = mode;
    if (next !== selected) {
      document.documentElement.dataset.animateTheme = String(animate);
      if (animate) {
        document.documentElement.dataset.animateTheme = "true";
        void document.documentElement.offsetWidth;
      }
      selected = next;
      document.documentElement.dataset.theme = selected;
      document.documentElement.dataset.effect = themes[selected].effect;
      document.documentElement.dataset.uiTheme = selected.startsWith("birthday-") ? "birthday" : selected;
      document.documentElement.dataset.uiDecorated = String(["spring", "summer", "autumn", "winter", "birthday-me", "birthday-her"].includes(selected));
      document.documentElement.dataset.completionSymbol = { spring: "🌸", summer: "✈️", autumn: "🍂", winter: "⛄", "birthday-me": "🎁", "birthday-her": "🎁" }[selected] || "✨";
      document.querySelector('meta[name="theme-color"]').content = themes[selected].background;
      document.dispatchEvent(new CustomEvent("app-theme-change", { detail: { theme: selected, effect: themes[selected].effect } }));
    }
    if (!picker) return;
    picker.querySelectorAll('input[name="site-theme"]').forEach(input => { input.checked = input.value === selected; });
    document.getElementById("theme-auto").setAttribute("aria-pressed", String(mode === "auto"));
    document.getElementById("theme-auto-day-night").setAttribute("aria-pressed", String(mode === "day-night"));
    document.getElementById("theme-anniversary-label").textContent = state.anniversaryLabel;
    const meLabel = document.getElementById("theme-birthday-me-label"), herLabel = document.getElementById("theme-birthday-her-label");
    if (meLabel) meLabel.textContent = themes["birthday-me"].label;
    if (herLabel) herLabel.textContent = themes["birthday-her"].label;
    [meLabel, herLabel, document.getElementById("theme-anniversary-label")].forEach(label => {
      const choice = label?.closest?.("label"); if (choice) choice.title = label.textContent;
    });
    document.getElementById("theme-occasion-note").textContent = mode === "day-night"
      ? `Tự động ngày/đêm theo giờ Việt Nam: ${themes[selected].label}. Ban ngày 06:00–17:59; ban đêm 18:00–05:59.`
      : automatic
      ? `Hôm nay tự động chọn: ${selected === "anniversary" ? state.anniversaryLabel : themes[selected].label}. Bạn vẫn có thể chọn giao diện khác.`
      : mode === "auto" ? `Tự động theo tháng: ${themes[selected].label}.`
      : `Đang chọn: ${selected === "anniversary" ? state.anniversaryLabel : themes[selected].label}. Có thể chọn tự động theo mùa hoặc theo ngày/đêm.`;
  }
  window.appThemes = Object.freeze(themes);
  refresh();

  function changeFromButton(button) {
    const root = document.documentElement;
    const rect = (button.closest?.("label") || button).getBoundingClientRect?.();
    const apply = () => {
    picker.open = false;
    picker.querySelector("summary").focus({ preventScroll: true });
    const revision = ++transitionRevision;
    themeTransition?.skipTransition();
    themeTransition = null;
    root.dataset.themeWipe = "false";
    const level = root.dataset.effectsLevel || "full";
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || !root.animate || reduced || level === "off") {
      refresh(!reduced && level !== "off");
      return;
    }
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    root.dataset.themeWipe = "true";
    try {
      const transition = document.startViewTransition(() => refresh(false));
      themeTransition = transition;
      transition.ready.then(() => {
        if (revision !== transitionRevision) return;
        root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] }, {
          duration: level === "light" ? 450 : 1200, easing: "cubic-bezier(.22, 1, .36, 1)",
          pseudoElement: "::view-transition-new(root)", fill: "both",
        });
      }).catch(() => {});
      transition.finished.catch(() => {}).then(() => {
        if (revision !== transitionRevision) return;
        root.dataset.themeWipe = "false";
        themeTransition = null;
      });
    } catch (_) {
      root.dataset.themeWipe = "false";
      refresh(true);
    }
    };
    if (picker.open && window.appAnimations) {
      const commit = () => { if (pendingSelection === commit) { pendingSelection = null; pickerClosing = false; apply(); } };
      pendingSelection = commit; pickerClosing = true;
      window.appAnimations.panel(picker.querySelector(".theme-options"), picker.querySelector("summary"), false, commit);
    }
    else apply();
  }

  document.addEventListener("DOMContentLoaded", () => {
    function stopWipe() {
      transitionRevision += 1;
      themeTransition?.skipTransition();
      themeTransition = null;
      document.documentElement.dataset.themeWipe = "false";
    }
    window.matchMedia?.("(prefers-reduced-motion: reduce)").addEventListener("change", event => { if (event.matches) stopWipe(); });
    document.addEventListener("app-effects-level-change", () => {
      if (document.documentElement.dataset.effectsLevel === "off") stopWipe();
    });
    picker = document.getElementById("theme-picker");
    const summary = picker.querySelector("summary");
    function closePicker() {
      if (pendingSelection) { pendingSelection(); return; }
      if (!picker.open) return;
      pickerClosing = true;
      const done = () => { picker.open = false; pickerClosing = false; };
      if (window.appAnimations) window.appAnimations.panel(picker.querySelector(".theme-options"), summary, false, done);
      else done();
    }
    summary.addEventListener?.("click", event => {
      if (!window.appAnimations) return;
      event.preventDefault();
      if (pendingSelection) pendingSelection();
      if (picker.open && !pickerClosing) closePicker();
      else { pickerClosing = false; picker.open = true; window.appAnimations.panel(picker.querySelector(".theme-options"), summary, true); }
    });
    picker.querySelectorAll('input[name="site-theme"]').forEach(input => {
      input.addEventListener("change", () => {
        if (!input.checked || !Object.hasOwn(themes, input.value)) return;
        preferred = input.value;
        mode = "manual";
        overrideDate = window.appOccasions.getState().dateKey;
        try {
          localStorage.setItem(storageKey, preferred);
          localStorage.setItem(overrideKey, overrideDate);
          localStorage.setItem(modeKey, mode);
        } catch (_) {}
        changeFromButton(input);
      });
    });
    document.getElementById("theme-auto").addEventListener("click", () => {
      mode = "auto";
      overrideDate = "";
      try {
        localStorage.setItem(modeKey, mode);
        localStorage.setItem(overrideKey, overrideDate);
      } catch (_) {}
      changeFromButton(document.getElementById("theme-auto"));
    });
    document.getElementById("theme-auto-day-night").addEventListener("click", () => {
      mode = "day-night";
      overrideDate = "";
      try {
        localStorage.setItem(modeKey, mode);
        localStorage.setItem(overrideKey, overrideDate);
      } catch (_) {}
      changeFromButton(document.getElementById("theme-auto-day-night"));
    });
    refresh();
    document.addEventListener("click", event => { if (!picker.contains(event.target)) closePicker(); });
    picker.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closePicker();
      summary.focus({ preventScroll: true });
    });
    window.setInterval(() => refresh(true), 60000);
    window.addEventListener("focus", () => refresh(true));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(true); });
    document.addEventListener("app-settings-change", () => refresh(true));
  });
})();
