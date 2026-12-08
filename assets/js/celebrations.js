"use strict";

(() => {
  const card = document.getElementById("occasion-card");
  const title = document.getElementById("occasion-title");
  const message = document.getElementById("occasion-message");
  const birthday = document.getElementById("birthday-surprise");
  const cake = document.getElementById("birthday-cake");
  const blow = document.getElementById("blow-candles");
  const wish = document.getElementById("birthday-wish");
  const tet = document.getElementById("tet-surprise");
  const counter = document.getElementById("anniversary-counter-message");
  const counterBand = document.querySelector(".counter-band");
  const seen = new Set();
  let currentKey = "", birthdayName = "";
  function pageReady() {
    return !document.hidden && !document.body.classList.contains("auth-open")
      && !document.body.classList.contains("gate-open");
  }
  function render() {
    const theme = document.documentElement.dataset.theme;
    const state = window.appOccasions.getState();
    const isBirthday = theme === "birthday-me" || theme === "birthday-her";
    const anniversary = theme === "anniversary";
    const special = isBirthday || anniversary || theme === "tet";
    card.hidden = !special;
    birthday.hidden = !isBirthday;
    tet.hidden = theme !== "tet";
    counter.hidden = !anniversary;
    counterBand.classList.toggle("is-anniversary", anniversary);
    if (!pageReady()) {
      window.appThemeEffects.cancelCelebration();
      return;
    }
    if (!special) { currentKey = ""; return; }
    const key = `${state.dateKey}:${theme}`;
    if (currentKey !== key) {
      currentKey = key;
      document.getElementById("occasion-eyebrow").textContent = anniversary ? "một chặng đường, mãi một người thương"
        : isBirthday ? "hôm nay dành riêng cho người đặc biệt" : "xuân mới, mình vẫn bên nhau";
      if (anniversary) {
        title.textContent = `Kỷ niệm ${state.anniversaryYears} năm bên nhau`;
        const start = window.appOccasions.dates?.relationship || { day: 17, month: 1, year: 2023 };
        message.textContent = `Từ ${String(start.day).padStart(2, "0")}/${String(start.month).padStart(2, "0")}/${start.year} đến hôm nay, chúng mình đã cùng đi qua ${state.relationshipDays.toLocaleString("vi-VN")} ngày. Cảm ơn cậu vì vẫn luôn ở đây. ❤️`;
        counter.textContent = state.occasion === "anniversary"
          ? `Chúc mừng ${state.relationshipDays.toLocaleString("vi-VN")} ngày bên nhau — ${state.relationshipYears} năm trọn vẹn yêu thương ❤️`
          : `${state.relationshipDays.toLocaleString("vi-VN")} ngày bên nhau · Hướng đến kỷ niệm ${state.anniversaryYears} năm ❤️`;
      } else if (isBirthday) {
        birthdayName = theme === "birthday-me" ? "Chiều" : "Hải Hà";
        title.textContent = `Chúc mừng sinh nhật ${birthdayName}!`;
        message.textContent = "Mong những điều dịu dàng nhất sẽ đến với cậu. Cùng nhắm mắt, ước một điều và thổi nến nhé!";
        document.getElementById("birthday-ribbon").textContent = `Chúc mừng sinh nhật ${birthdayName} · Thêm một tuổi, thêm thật nhiều yêu thương ♡`;
        cake.classList.remove("candles-out");
        cake.setAttribute("aria-label", "Bánh sinh nhật với ba ngọn nến đang cháy");
        blow.disabled = false;
        wish.textContent = "";
      } else {
        title.textContent = `Xuân ${state.year}, lại một năm bên nhau`;
        message.textContent = "Chúc hai đứa một năm mới bình an, nhiều niềm vui và thêm thật nhiều kỷ niệm đẹp. Mai đào khoe sắc, tình mình thêm xanh.";
      }
    }
    // Màn mở đầu chỉ chạy đúng ngày, một lần trong mỗi phiên; chọn xem trước vẫn có UI tương tác.
    if (state.occasion !== theme || seen.has(key)) return;
    const storageKey = `celebration-seen:${key}`;
    try { if (sessionStorage.getItem(storageKey) === "1") { seen.add(key); return; } } catch (_) {}
    seen.add(key);
    try { sessionStorage.setItem(storageKey, "1"); } catch (_) {}
    window.appThemeEffects.celebrate(theme);
  }

  blow.addEventListener("click", () => {
    if (blow.disabled) return;
    blow.disabled = true;
    cake.classList.add("candles-out");
    cake.setAttribute("aria-label", "Bánh sinh nhật đã thổi tắt nến");
    wish.textContent = `Điều ước đã được gửi tới những vì sao. Chúc ${birthdayName} một tuổi mới thật hạnh phúc! ♡`;
  });
  const form = document.getElementById("tet-wish-form");
  const input = document.getElementById("tet-wish-input");
  input.addEventListener("input", () => input.setCustomValidity(""));
  form.addEventListener("submit", event => {
    event.preventDefault();
    const text = input.value.trim();
    input.setCustomValidity(text ? "" : "Viết một lời chúc dành cho người thương nhé.");
    if (!form.reportValidity()) return;
    const preview = document.getElementById("tet-wish-preview");
    preview.textContent = text;
    preview.hidden = false;
  });
  document.addEventListener("app-theme-change", render);
  document.addEventListener("app-settings-change", () => { currentKey = ""; render(); });
  document.addEventListener("visibilitychange", render);
  window.addEventListener("app-cloud-ready", render);
  new MutationObserver(render).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  window.setInterval(render, 60000);
  render();
})();
