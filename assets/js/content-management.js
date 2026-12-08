"use strict";
(() => {
  const U = window.appManageUI, cloud = window.appCloud;
  const bar = U.el("aside", undefined, "manage-edit-bar"); bar.hidden = true;
  const count = U.el("span"), conflicts = U.el("div");
  const save = U.button("Lưu tất cả", () => window.appTextEditor.save());
  const discard = U.button("Hủy thay đổi", () => { if (window.confirm("Hủy các thay đổi chữ chưa lưu?")) window.appTextEditor.cancel(); });
  const reset = U.button("Khôi phục chữ mặc định", () => { if (window.confirm("Đưa chữ về mặc định trong bản nháp? Bấm Lưu tất cả để áp dụng.")) window.appTextEditor.resetDefaults(); });
  bar.append(count, save, discard, reset, conflicts); document.body.append(bar);
  function textState() {
    const state = window.appTextEditor.state(); bar.hidden = !state.editing; count.textContent = `${state.count} vùng chữ đã thay đổi`;
    [save, discard, reset].forEach(control => { control.disabled = state.saving; });
    conflicts.replaceChildren();
    state.conflicts.forEach(conflict => {
      const row = U.el("article"); row.append(U.el("h3", "Hai phiên bản khác nhau"), U.el("p", "Bản của bạn"), U.el("pre", conflict.mine), U.el("p", "Bản mới trên máy chủ"), U.el("pre", conflict.remote));
      row.append(U.button("Giữ bản của tôi", () => window.appTextEditor.resolve(conflict.id, false)), U.button("Dùng bản mới", () => window.appTextEditor.resolve(conflict.id, true))); conflicts.append(row);
    });
  }
  document.addEventListener("app-text-editor-state", textState); textState();
  cloud.subscribe("love-settings", () => { document.dispatchEvent(new CustomEvent("app-settings-change")); });
  const storyTools = document.querySelector(".story-edit-tools"), order = U.select(storyTools, "Sắp xếp câu chuyện", [["default", "Thứ tự ban đầu"], ["date", "Ngày mới nhất trước"]]);
  order.addEventListener("change", () => window.appStories.sort(order.value));
  const trash = U.details(document.getElementById("story"), "Khôi phục câu chuyện đã xóa", true);
  const storyControls = new WeakMap();
  function stories() {
    trash.replaceChildren();
    window.appStories.items().forEach(item => {
      if (!storyControls.has(item.row)) {
        const pin = U.button("Ghim kỷ niệm", async () => { const current = window.appStories.items().find(row => row.id === item.id); await U.run(pin, document.getElementById("story-status"), () => window.appStories.patch(item.id, { pinned: !current.pinned })); });
        pin.classList.add("manage-edit-only"); item.row.querySelector(".moment-copy").append(pin); storyControls.set(item.row, pin);
      }
      storyControls.get(item.row).textContent = item.pinned ? "Bỏ ghim" : "Ghim kỷ niệm";
      if (item.deleted) { const row = U.el("p", item.title); const restore = U.button("Khôi phục", () => U.run(restore, document.getElementById("story-status"), () => window.appStories.patch(item.id, { deleted: false }))); row.append(restore); trash.append(row); }
    });
    if (!trash.children.length) trash.append(U.el("p", "Chưa có câu chuyện đã xóa."));
  }
  document.addEventListener("app-stories-change", stories); stories();
  const preview = U.el("article", undefined, "manage-preview"); preview.hidden = true;
  let previewUrl = null;
  const clearPreview = () => { if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = null; preview.hidden = true; };
  document.getElementById("story-create-dialog").addEventListener("close", clearPreview);
  const previewButton = U.button("Xem trước câu chuyện", () => {
    clearPreview();
    preview.replaceChildren(U.el("h3", document.getElementById("story-title-input").value), U.el("p", document.getElementById("story-period-input").value), U.el("pre", document.getElementById("story-content-input").value)); preview.hidden = false;
    const file = document.getElementById("story-image-input").files?.[0];
    if (file && file.type.startsWith("image/")) { previewUrl = URL.createObjectURL(file); const image = U.el("img"); image.src = previewUrl; image.alt = "Ảnh xem trước câu chuyện"; image.style.maxWidth = "100%"; preview.append(image); }
  }); document.getElementById("story-create-form").append(previewButton, preview);
  const recovery = U.details(document.getElementById("entertainment").querySelector(".wrap"), "Khôi phục trải nghiệm đã xóa", true);
  function renderRecovery() {
    recovery.replaceChildren();
    U.get("love-trash").filter(item => !item.restored && !U.get(item.key).some(record => record.id === item.record.id)).forEach(item => {
      const row = U.el("p", item.record?.name || "Trải nghiệm");
      const restore = U.button("Khôi phục", async () => {
        const values = U.get(item.key); const status = U.message(row);
        await U.run(restore, status, async () => {
          if (!await cloud.set(item.key, values.some(value => value.id === item.record.id) ? values : [...values, item.record])) return false;
          return U.patch("love-trash", { ...item, restored: true });
        });
      }); row.append(restore); recovery.append(row);
    }); if (!recovery.children.length) recovery.append(U.el("p", "Chưa có mục đã xóa."));
  }
  ["love-trash", "entertainment:movies", "entertainment:songs", "entertainment:foods", "entertainment:sports"].forEach(key => cloud.subscribe(key, renderRecovery));
  const compare = U.dialog("So sánh hai phiên bản"), compareBody = U.el("div"), compareStatus = U.message(compare); compare.append(compareBody);
  window.addEventListener("app-sync-conflict", event => {
    const { key, base, desired, remote } = event.detail; compareBody.replaceChildren();
    const labels = { title: "Tiêu đề", text: "Nội dung", name: "Tên", content: "Nội dung", period: "Thời gian", note: "Ghi chú", dueDate: "Ngày dự kiến", caption: "Chú thích", order: "Thứ tự", completed: "Hoàn thành", deleted: "Đã xóa", pinned: "Đã ghim", question: "Câu hỏi", options: "Các đáp án", answer: "Đáp án đúng", birthdayMe: "Sinh nhật của tôi", birthdayHer: "Sinh nhật cô ấy", relationship: "Ngày bắt đầu yêu", themePriority: "Ưu tiên giao diện", entries: "Các lựa chọn", coverId: "Ảnh bìa" };
    const describe = value => {
      if (!Array.isArray(value)) return typeof value === "string" ? value : Object.entries(value || {}).map(([field, text]) => `${field}: ${text}`).join("\n");
      return value.map(row => typeof row === "string" ? row : Object.entries(row).filter(([field]) => labels[field]).map(([field, text]) => `${labels[field]}: ${field === "answer" ? Number(text) + 1 : typeof text === "boolean" ? text ? "Có" : "Không" : Array.isArray(text) ? text.join(" / ") : text}`).join("\n")).join("\n\n");
    };
    compareBody.append(U.el("h3", "Bản của bạn"), U.el("pre", describe(desired)), U.el("h3", "Bản mới trên máy chủ"), U.el("pre", describe(remote)));
    const mine = U.button("Giữ thay đổi của tôi", async () => {
      const current = cloud.get(key);
      const result = await U.run(mine, compareStatus, () => cloud.set(key, window.appFeatureTools.rebase(base, desired, current)));
      if (result) compare.close();
    });
    const paths = value => (Array.isArray(value) ? value : [value]).flatMap(row => row ? [row.path, row.photoPath].filter(Boolean) : []);
    if (paths(desired).some(path => !paths(base).includes(path))) { mine.disabled = true; compareBody.append(U.el("p", "Tệp ảnh mới chưa lưu đã được dọn dẹp. Hãy đóng bảng này và tải lại ảnh muốn giữ.")); }
    compareBody.append(mine, U.button("Dùng bản trên máy chủ", () => compare.close()));
    if (!compare.open) compare.showModal();
  });
})();
