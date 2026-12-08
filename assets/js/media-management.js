"use strict";
(() => {
  const U = window.appManageUI, cloud = window.appCloud;
  const albumBox = U.dialog("Quản lý album"), status = U.message(albumBox);
  const album = U.select(albumBox, "Album", [["outing", "Ảnh đi chơi"], ["cute", "Ảnh cute"], ["funny", "Ảnh dìm"]]);
  const date = U.field(albumBox, "Lọc ngày tải ảnh", "date");
  const mode = U.select(albumBox, "Hiển thị", [["live", "Ảnh đang dùng"], ["trash", "Ảnh đã xóa"]]);
  const list = U.el("div", undefined, "manage-photo-list"), selected = new Set(), drafts = new Map();
  const batch = U.button("Xóa các ảnh đã chọn", async () => {
    if (!selected.size || !window.confirm(`Đưa ${selected.size} ảnh đã chọn vào mục khôi phục?`)) return;
    await U.run(batch, status, () => cloud.set(`album:${album.value}`, U.get(`album:${album.value}`).map(record => selected.has(record.id) ? { ...record, deleted: true, deletedAt: new Date().toISOString() } : record)));
    selected.clear(); render();
  });
  albumBox.append(batch, list);
  const open = U.button("Quản lý ảnh và khôi phục", () => { albumBox.showModal(); render(); }); open.classList.add("manage-edit-only"); document.querySelector("#album .wrap").prepend(open);
  const observers = new IntersectionObserver(entries => entries.forEach(async entry => {
    if (!entry.isIntersecting) return; observers.unobserve(entry.target);
    try { entry.target.src = await cloud.imageUrl(entry.target.dataset.path); } catch (_) { entry.target.alt = "Chưa tải được ảnh; mở lại quản lý để thử."; }
  }));
  async function move(record, direction) {
    const records = U.get(`album:${album.value}`), live = records.filter(row => !row.deleted).sort((a, b) => (a.order || 0) - (b.order || 0));
    const index = live.findIndex(row => row.id === record.id), target = index + direction;
    if (target < 0 || target >= live.length) return true;
    [live[index], live[target]] = [live[target], live[index]];
    const order = new Map(live.map((row, index) => [row.id, index]));
    return cloud.set(`album:${album.value}`, records.map(row => order.has(row.id) ? { ...row, order: order.get(row.id) } : row));
  }
  function render() {
    observers.disconnect(); list.replaceChildren(); batch.hidden = mode.value !== "live";
    const records = U.get(`album:${album.value}`).filter(record => Boolean(record.deleted) === (mode.value === "trash") && (!date.value || record.uploadedAt?.slice(0, 10) === date.value)).sort((a, b) => (a.order || 0) - (b.order || 0));
    records.forEach(record => {
      const card = U.el("article", undefined, "manage-photo"), choose = U.field(card, "Chọn ảnh", "checkbox"); choose.checked = selected.has(record.id); choose.addEventListener("change", () => choose.checked ? selected.add(record.id) : selected.delete(record.id));
      const image = U.el("img"); image.alt = record.caption || record.name; image.loading = "lazy"; image.dataset.path = record.path; card.append(image); observers.observe(image);
      const caption = U.field(card, "Chú thích", "textarea", drafts.get(record.id) ?? record.caption ?? record.name); caption.maxLength = 600;
      caption.addEventListener("input", () => drafts.set(record.id, caption.value));
      const save = U.button("Lưu chú thích", async () => {
        const current = U.get(`album:${album.value}`).find(row => row.id === record.id);
        if (!current) return;
        if ((current.caption ?? current.name) !== (record.caption ?? record.name) && !window.confirm(`Bản mới: ${current.caption || current.name}\nBản của bạn: ${caption.value}\nGiữ bản của bạn?`)) { drafts.delete(record.id); render(); return; }
        if (await U.run(save, status, () => U.patch(`album:${album.value}`, { ...current, caption: caption.value.trim() }))) { drafts.delete(record.id); render(); }
      }); card.append(save);
      if (record.deleted) {
        const restore = U.button("Khôi phục ảnh", () => U.run(restore, status, () => U.patch(`album:${album.value}`, { ...record, deleted: false }))); card.append(restore);
      } else {
        const cover = U.button("Đặt làm ảnh bìa", () => U.run(cover, status, () => U.patch("album-options", { id: album.value, coverId: record.id })));
        const up = U.button("Đưa lên", () => U.run(up, status, () => move(record, -1))), down = U.button("Đưa xuống", () => U.run(down, status, () => move(record, 1)));
        card.append(cover, up, down);
      }
      list.append(card);
    });
    if (!records.length) list.append(U.el("p", "Không có ảnh phù hợp."));
  }
  [album, date, mode].forEach(control => control.addEventListener("change", () => { selected.clear(); render(); }));
  ["outing", "cute", "funny"].forEach(id => cloud.subscribe(`album:${id}`, () => { if (albumBox.open && !drafts.size) render(); }));
  window.addEventListener("app-cloud-locked", () => { drafts.clear(); selected.clear(); });
})();
