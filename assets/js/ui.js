"use strict";

// Giữ các nút và giá trị đang có, chỉ thay trang trí theo ma trận giao diện.
(() => {
  const themeFrames = {
    spring: { emblem: "🌸", icons: ["🌱", "🌸", "🍃"] },
    summer: { emblem: "☀️", icons: ["🕶️", "✈️", "🥥"] },
    autumn: { emblem: "🍁", icons: ["☕", "📖", "🍂"] },
    winter: { emblem: "❄️", icons: ["❄️", "🧤", "☕"] },
    birthday: { emblem: "🎂", icons: ["🥳", "🕯️", "🎁"] },
    tet: { emblem: "🏮", icons: ["🏮", "🌼", "🌸"] },
    anniversary: { emblem: "💞", icons: ["💞", "💍", "❤️"] },
  };
  // Thanh dưới giữ cách hiển thị; icon topbar và thẻ nổi ở góc trên trái.
  const links = [...document.querySelectorAll(".mobile-nav > a, .mobile-more > summary")];
  const icons = links.map(link => {
    const icon = document.createElement("span");
    icon.className = "theme-nav-symbol";
    icon.setAttribute("aria-hidden", "true");
    link.prepend(icon);
    return icon;
  });
  const values = document.querySelector(".counter-values");
  const home = values.parentElement;
  const cakeBody = document.querySelector(".birthday-cake .cake-body");
  const band = document.querySelector(".counter-band");
  const navTargets = [...document.querySelectorAll(".topbar .nav-links a")];
  const cardTargets = [...document.querySelectorAll(".counter-band, .counter-art, .cake-body, .hero-photo, .album-box, .album-slideshow, .moment-card, .quiz-card, .wheel-card, .entertainment-card, .dream-panel, .occasion-card")];
  const addCornerIcon = target => {
    const icon = document.createElement("span");
    icon.className = "theme-corner-icon";
    icon.setAttribute("aria-hidden", "true");
    target.classList.add("theme-corner-host");
    target.append(icon);
    return icon;
  };
  const navCorners = navTargets.map(addCornerIcon);
  const cardCorners = cardTargets.map(addCornerIcon);
  function updateThemeFrames() {
    const theme = document.documentElement.dataset.uiTheme;
    const frame = themeFrames[theme];
    document.documentElement.dataset.cornerTheme = frame ? theme : "none";
    icons.forEach((icon, index) => { icon.textContent = frame ? frame.icons[index % frame.icons.length] : ""; });
    navCorners.forEach((icon, index) => { icon.textContent = frame ? frame.icons[index % frame.icons.length] : ""; });
    cardCorners.forEach(icon => { icon.textContent = frame?.emblem || ""; });
    document.getElementById("counter-emblem").textContent = frame?.emblem || "♡";
    const target = theme === "birthday" ? cakeBody : home;
    if (values.parentElement !== target) target.append(values);
    band.classList.toggle("counter-in-cake", theme === "birthday");
  }
  document.addEventListener("app-theme-change", updateThemeFrames);
  document.addEventListener("app-stories-change", () => {
    document.querySelectorAll(".moment-card").forEach(target => {
      if (cardTargets.includes(target)) return;
      cardTargets.push(target); cardCorners.push(addCornerIcon(target));
    });
    updateThemeFrames();
  });
  updateThemeFrames();
})();

// Menu thu gọn chỉ dành cho điện thoại; desktop luôn hiện điều hướng.
(() => {
  const button = document.getElementById("menu-toggle");
  const menu = document.getElementById("topbar-menu");
  const header = document.querySelector(".topbar");
  const mobile = window.matchMedia("(max-width: 760px)");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let menuAnimation = null;

  function setMenuOpen(open, restoreFocus = false) {
    if (menuAnimation) {
      menuAnimation.cancel();
      menuAnimation = null;
    }
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Đóng menu điều hướng" : "Mở menu điều hướng");
    if (!open) menu.querySelector(".theme-picker").open = false;
    if (restoreFocus) button.focus();
    menu.inert = mobile.matches && !open;
    if (!mobile.matches || reducedMotion.matches || typeof menu.animate !== "function") {
      header.classList.toggle("is-menu-open", open);
      return;
    }
    const wasVisible = header.classList.contains("is-menu-open");
    if (!open && !wasVisible) return;
    header.classList.add("is-menu-open");
    const frames = [
      { opacity: 0, transform: "translateY(-8px)" },
      { opacity: 1, transform: "translateY(0)" },
    ];
    const animation = menu.animate(open ? frames : [...frames].reverse(), {
      duration: 200, easing: "ease-out", fill: "both",
    });
    menuAnimation = animation;
    animation.finished.then(() => {
      if (menuAnimation !== animation) return;
      header.classList.toggle("is-menu-open", open);
      menuAnimation = null;
      animation.cancel();
    }).catch(() => {});
  }

  button.addEventListener("click", () => {
    setMenuOpen(button.getAttribute("aria-expanded") !== "true");
  });
  menu.addEventListener("click", (event) => {
    if (mobile.matches && event.target.closest("a, #notification-toggle, #logout-button")) {
      setMenuOpen(false, Boolean(event.target.closest("a")));
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && button.getAttribute("aria-expanded") === "true") {
      setMenuOpen(false, true);
    }
  });
  mobile.addEventListener("change", () => {
    const focusWillHide = mobile.matches && menu.contains(document.activeElement);
    setMenuOpen(false, focusWillHide);
  });
  reducedMotion.addEventListener("change", () => {
    setMenuOpen(button.getAttribute("aria-expanded") === "true");
  });
  menu.inert = mobile.matches;
})();

// Chế độ xem mặc định giữ các công cụ ảnh gọn lại.
(() => {
  const toggle = document.getElementById("edit-toggle");
  toggle.addEventListener("click", () => {
    window.appTextEditor.toggle();
  });

  const more = document.getElementById("mobile-more");
  document.addEventListener("click", (event) => {
    if (!more.contains(event.target) || event.target.closest("a")) more.open = false;
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && more.open) {
      more.open = false;
      more.querySelector("summary").focus();
    }
  });
  window.matchMedia("(max-width: 760px)").addEventListener("change", () => { more.open = false; });

  // Dùng cùng nguồn ảnh của album, kể cả ảnh đồng bộ từ thiết bị khác.
  const container = document.querySelector(".album-photos");
  const boxes = [...document.querySelectorAll(".album-box")];
  let revision = 0;
  boxes.forEach((box) => {
    const preview = document.createElement("span");
    preview.className = "album-cover-stack";
    preview.setAttribute("aria-hidden", "true");
    box.prepend(preview);
    const hint = document.createElement("span");
    hint.className = "album-box-open";
    hint.textContent = "Mở album ↗";
    hint.setAttribute("aria-hidden", "true");
    box.append(hint);
  });

  async function refreshCovers() {
    const current = ++revision;
    await Promise.all(boxes.map(async (box) => {
      const photos = [...container.querySelectorAll(".album-photo")]
        .filter((photo) => photo.dataset.album === box.dataset.album);
      // Ưu tiên kỷ niệm thật, dùng ảnh mẫu khi chưa có ảnh tải lên.
      const cover = (window.appCloud.get("album-options") || []).find(option => option.id === box.dataset.album)?.coverId;
      photos.sort((a, b) => Number((b.dataset.cloudPhoto || b.dataset.samplePhoto) === cover) - Number((a.dataset.cloudPhoto || a.dataset.samplePhoto) === cover)
        || Number(Boolean(b.dataset.cloudPath)) - Number(Boolean(a.dataset.cloudPath)));
      const urls = await Promise.all(photos.slice(0, 1).map(async (photo) => {
        try {
          return photo.dataset.cloudPath
            ? await window.appCloud.imageUrl(photo.dataset.cloudPath)
            : photo.querySelector("img").getAttribute("src");
        } catch {
          return null;
        }
      }));
      if (current !== revision) return;
      const preview = box.querySelector(".album-cover-stack");
      const sources = urls.filter(Boolean);
      // Giữ nguyên ảnh đã tải nếu dữ liệu đồng bộ không đổi.
      if (JSON.stringify(sources) !== preview.dataset.sources) {
        preview.dataset.sources = JSON.stringify(sources);
        preview.replaceChildren(...sources.map((url) => {
          const image = document.createElement("img");
          image.alt = "";
          image.loading = "lazy";
          image.decoding = "async";
          image.addEventListener("error", () => {
            image.remove();
            box.classList.toggle("has-cover", Boolean(preview.childElementCount));
          });
          image.src = url;
          return image;
        }));
      }
      box.classList.toggle("has-cover", Boolean(preview.childElementCount));
    }));
  }
  new MutationObserver(refreshCovers).observe(container, {
    childList: true, subtree: true, attributes: true, attributeFilter: ["src", "data-cloud-path"],
  });
  refreshCovers();
  window.appCloud.subscribe("album-options", refreshCovers);
  window.addEventListener("focus", refreshCovers);
})();


// Chỉ hiện nút về đầu trang sau khi đã cuộn qua phần đầu.
(() => {
  const button = document.getElementById("back-to-top");
  let frame = 0;
  function updateVisibility() {
    frame = 0;
    button.hidden = window.scrollY < 400;
  }
  window.addEventListener("scroll", () => {
    if (!frame) frame = window.requestAnimationFrame(updateVisibility);
  }, { passive: true });
  window.addEventListener("pageshow", updateVisibility);
  button.addEventListener("click", () => {
    window.scrollTo({ top: 0, left: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  });
  updateVisibility();
})();

// Pause decorations while viewing photos; keep keyboard controls visible.
(() => {
  const album = document.getElementById("album-slideshow");
  let idleTimer = null, active = false, keyboard = false;
  function reveal() {
    window.clearTimeout(idleTimer);
    album.classList.remove("controls-idle");
    if (active && !keyboard && !document.hidden) {
      idleTimer = window.setTimeout(() => album.classList.add("controls-idle"), 2500);
    }
  }
  function syncOpen() {
    if (active === album.open) return;
    active = album.open;
    keyboard = false;
    document.documentElement.dataset.albumFocus = String(active);
    album.classList.toggle("album-focus-mode", active);
    reveal();
    document.dispatchEvent(new CustomEvent("app-album-focus-change", { detail: { active } }));
  }
  new MutationObserver(syncOpen).observe(album, { attributes: true, attributeFilter: ["open"] });
  album.addEventListener("close", syncOpen);
  ["pointermove", "pointerdown"].forEach(name => album.addEventListener(name, () => { keyboard = false; reveal(); }, { passive: true }));
  album.addEventListener("keydown", () => { keyboard = true; reveal(); });
  album.addEventListener("focusin", reveal);
  document.addEventListener("visibilitychange", reveal);
  syncOpen();
})();
