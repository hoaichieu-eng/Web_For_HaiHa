"use strict";

(() => {
  const key = "love-stories", timeline = document.querySelector(".timeline");
  const add = document.getElementById("story-add"), status = document.getElementById("story-status");
  const create = document.getElementById("story-create-dialog"), form = document.getElementById("story-create-form");
  const period = document.getElementById("story-period-input"), title = document.getElementById("story-title-input");
  const content = document.getElementById("story-content-input"), file = document.getElementById("story-image-input");
  const saveButton = document.getElementById("story-create-save"), close = document.getElementById("story-create-close");
  const createStatus = document.getElementById("story-create-status");
  const deletion = document.getElementById("story-delete-dialog"), confirm = document.getElementById("story-delete-confirm");
  const cancel = document.getElementById("story-delete-cancel"), deleteStatus = document.getElementById("story-delete-status");
  const rows = new Map(), paths = new WeakMap(), requests = new WeakMap();
  const placeholder = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#e6edf4"/><path d="M175 160C120 120 160 80 200 115C240 80 280 120 225 160L200 185Z" fill="#b97b95"/></svg>');
  const types = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" };
  let records = [], busy = false, deleting = null, pendingDelete = null, generation = 0, locked = false;
  let order = "default";
  const editing = () => !locked && document.body.classList.contains("is-editing");
  const uuid = () => window.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(16).slice(2)}`;
  const legacy = id => /^legacy-[1-4]$/.test(id);
  const usable = record => legacy(record.id) || (/^story-[a-zA-Z0-9-]+$/.test(record.id)
    && typeof record.title === "string" && typeof record.content === "string" && record.title.length <= 180 && record.content.length <= 6000);
  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }
  function setBusy(value) {
    busy = value;
    [add, close, saveButton, confirm, cancel, period, title, content, file].forEach(control => { control.disabled = value; });
    rows.forEach(row => row.querySelectorAll(".story-delete, [data-story-image]").forEach(control => { control.disabled = value; }));
  }
  function recordFor(id) { return records.find(record => record.id === id); }
  function exists(id) { return legacy(id) ? !recordFor(id)?.deleted : Boolean(recordFor(id) && !recordFor(id).deleted); }
  function addDelete(row, id) {
    const remove = node("button", "story-delete", "Xóa câu chuyện"); remove.type = "button";
    remove.addEventListener("click", () => {
      if (!editing() || busy || !exists(id)) return;
      deleting = id; deleteStatus.textContent = "";
      document.getElementById("story-delete-name").textContent = row.querySelector(".moment-trigger").textContent;
      deletion.showModal(); cancel.focus();
    });
    row.querySelector(".moment-copy").append(remove);
  }
  async function showImage(row, path, force = false) {
    const image = row.querySelector(".moment-card img");
    if (!force && paths.get(image) === path) return;
    paths.set(image, path);
    const request = {}; requests.set(image, request);
    image.alt = row.querySelector(".moment-trigger").textContent;
    if (!path) { image.src = placeholder; return; }
    try {
      const url = await window.appCloud.imageUrl(path);
      if (requests.get(image) === request && !row.hidden && !locked) {
        image.src = url;
        document.dispatchEvent(new CustomEvent("app-stories-change"));
      }
    } catch (_) {
      if (requests.get(image) !== request || row.hidden || locked) return;
      paths.delete(image); image.src = placeholder;
      status.textContent = "Chưa tải được ảnh câu chuyện. Quay lại tab để thử tải lại nhé.";
    }
  }
  async function upload(selected, id) {
    if (!types[selected.type]) throw Error("Chọn ảnh JPEG, PNG, WebP, GIF hoặc AVIF nhé.");
    if (selected.size > 20 * 1024 * 1024) throw Error("Ảnh cần nhỏ hơn hoặc bằng 20 MB.");
    const path = `stories/${id}/${uuid()}.${types[selected.type]}`;
    await window.appCloud.uploadImage(path, selected);
    return path;
  }
  async function replaceImage(id, input) {
    const selected = input.files?.[0];
    if (!selected || !editing() || busy || !exists(id)) return;
    const run = generation; let uploaded = null, saved = false;
    setBusy(true); status.textContent = "Đang lưu ảnh câu chuyện…";
    try {
      uploaded = await upload(selected, id);
      if (run !== generation) return;
      if (!exists(id)) throw Error("Câu chuyện vừa được xóa trên thiết bị khác.");
      saved = await window.appCloud.set(key, records.map(record => record.id === id ? { ...record, imagePath: uploaded } : record));
      if (run === generation) status.textContent = saved ? "Đã lưu ảnh câu chuyện ♡" : "Chưa lưu được ảnh. Chọn lại ảnh để thử nhé.";
    } catch (error) { if (run === generation) status.textContent = error.message; }
    finally {
      if (uploaded && !saved) await window.appCloud.deleteImages([uploaded]).catch(() => {});
      if (run === generation) { setBusy(false); input.value = ""; render(); }
    }
  }
  function makeRow(record) {
    const row = node("article", "moment"), card = node("div", "moment-card"), image = node("img");
    row.dataset.storyId = record.id; image.src = placeholder; image.loading = "lazy"; image.decoding = "async";
    const copy = node("div", "moment-copy"), label = node("label", "image-upload", "Chọn ảnh kỷ niệm");
    const input = node("input"); input.type = "file"; input.accept = Object.keys(types).join(","); input.dataset.storyImage = record.id;
    input.addEventListener("change", () => replaceImage(record.id, input)); label.append(input);
    const date = node("p", "moment-period", record.period || ""), heading = node("h3"), trigger = node("button", "moment-trigger");
    trigger.type = "button"; trigger.setAttribute("aria-expanded", "false"); trigger.setAttribute("aria-haspopup", "dialog"); trigger.setAttribute("aria-controls", "story-book");
    const name = node("span", "", record.title), hint = node("p", "moment-hint", "Chạm để mở trang sách ♡"), detail = node("div", "moment-detail", record.content);
    [[date, "period"], [name, "title"], [detail, "content"]].forEach(([element, field]) => {
      element.dataset.editText = `${record.id}-${field}`;
      if (field !== "title") element.dataset.editMultiline = "true";
    });
    detail.hidden = true; detail.id = `${record.id}-detail`;
    trigger.append(name); heading.append(trigger); copy.append(label, date, heading, hint, detail); card.append(image, copy);
    const dot = node("span", "moment-dot"), spacer = node("span", "moment-spacer");
    dot.setAttribute("aria-hidden", "true"); spacer.setAttribute("aria-hidden", "true"); row.append(card, dot, spacer);
    addDelete(row, record.id);
    return row;
  }
  function render() {
    const before = window.appAnimations?.capture([...rows.values()]);
    const current = new Set();
    records.filter(record => !legacy(record.id) && usable(record) && !record.deleted).forEach(record => {
      if (!rows.has(record.id)) {
        const row = makeRow(record); rows.set(record.id, row); timeline.append(row);
        window.appAnimations?.play(row, [{ opacity: 0, translate: "0 8px" }, { opacity: 1, translate: "0 0" }], { duration: 300 });
      }
      current.add(record.id);
    });
    let count = 0;
    const ordered = [...rows].sort(([a, rowA], [b, rowB]) => Number(Boolean(recordFor(b)?.pinned)) - Number(Boolean(recordFor(a)?.pinned))
      || (order === "date" ? (window.appFeatureTools?.dateOrder(rowB.querySelector(".moment-period").textContent) || 0) - (window.appFeatureTools?.dateOrder(rowA.querySelector(".moment-period").textContent) || 0) : 0));
    ordered.forEach(([id, row]) => {
      const hidden = legacy(id) ? recordFor(id)?.deleted === true : !current.has(id);
      const wasHidden = row.hidden;
      row.hidden = Boolean(hidden && pendingDelete !== id);
      if (row.hidden) { if (!wasHidden) window.appTextEditor.unregister(row); return; }
      row.dataset.storyLayout = ++count % 2 ? "odd" : "even";
      timeline.append(row);
      window.appTextEditor.register(row);
      if (!legacy(id)) showImage(row, recordFor(id)?.imagePath || null);
    });
    document.getElementById("story-empty").hidden = count > 0;
    timeline.hidden = count === 0;
    rows.forEach(row => row.querySelectorAll(".story-delete, [data-story-image]").forEach(control => { control.disabled = busy; }));
    window.appAnimations?.reflow(before, [...rows.values()]);
    document.dispatchEvent(new CustomEvent("app-stories-change"));
  }
  document.querySelectorAll(".timeline > .moment").forEach((row, index) => {
    const id = `legacy-${index + 1}`; row.dataset.storyId = id; rows.set(id, row); addDelete(row, id);
  });
  add.addEventListener("click", () => {
    if (!editing() || busy) return;
    createStatus.textContent = ""; create.showModal(); title.focus();
  });
  close.addEventListener("click", () => { if (!busy) create.close(); });
  cancel.addEventListener("click", () => { if (!busy) deletion.close(); });
  [create, deletion].forEach(dialog => dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); }));
  create.addEventListener("close", () => { if (editing()) add.focus({ preventScroll: true }); });
  deletion.addEventListener("close", () => { if (editing()) rows.get(deleting)?.querySelector(".story-delete").focus({ preventScroll: true }); deleting = null; });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!editing() || busy || !create.open) return;
    const name = title.value.trim(), text = content.value.trim(), date = period.value.trim();
    if (!name || !text || name.length > 180 || text.length > 6000 || date.length > 120) {
      createStatus.textContent = "Điền tiêu đề (tối đa 180 ký tự), nội dung (6000 ký tự) và thời gian (120 ký tự) nhé."; return;
    }
    const record = { id: `story-${uuid()}`, title: name, content: text, period: date, deleted: false };
    const run = generation; let uploaded = null, saved = false;
    setBusy(true); createStatus.textContent = "Đang lưu câu chuyện…";
    try {
      if (file.files?.[0]) { uploaded = await upload(file.files[0], record.id); record.imagePath = uploaded; }
      if (run !== generation) return;
      saved = await window.appCloud.set(key, [...records, record]);
      if (run !== generation) return;
      if (saved) { form.reset(); create.close(); status.textContent = "Đã thêm câu chuyện mới ♡"; }
      else createStatus.textContent = "Chưa lưu được. Nội dung và ảnh bạn chọn vẫn ở đây, hãy thử lại nhé.";
    } catch (error) { if (run === generation) createStatus.textContent = `Chưa lưu được: ${error.message}`; }
    finally {
      if (uploaded && !saved) await window.appCloud.deleteImages([uploaded]).catch(() => {});
      if (run === generation) { setBusy(false); render(); if (saved) add.focus({ preventScroll: true }); }
    }
  });
  confirm.addEventListener("click", async () => {
    const id = deleting;
    if (!editing() || busy || !id || !deletion.open) return;
    if (!exists(id)) { deletion.close(); status.textContent = "Câu chuyện này đã được xóa trên thiết bị khác."; return; }
    const next = new Map(records.map(record => [record.id, record]));
    next.set(id, { ...(recordFor(id) || { id }), deleted: true });
    const run = generation; pendingDelete = id; setBusy(true); deleteStatus.textContent = "Đang xóa câu chuyện…";
    try {
      const saved = await window.appCloud.set(key, [...next.values()]);
      if (run !== generation) return;
      if (saved) { deletion.close(); status.textContent = "Đã xóa câu chuyện. Các kỷ niệm khác được giữ nguyên."; }
      else deleteStatus.textContent = "Chưa xóa được. Câu chuyện vẫn được giữ lại; hãy thử lại nhé.";
    } catch (_) { if (run === generation) deleteStatus.textContent = "Chưa xóa được. Hãy thử lại nhé."; }
    finally {
      if (run === generation) {
        pendingDelete = null; setBusy(false); render();
        (deletion.open ? confirm : add).focus({ preventScroll: true });
      }
    }
  });
  function receive(value) {
    if (locked) return;
    records = Array.isArray(value) ? value.filter(record => record && typeof record.id === "string") : [];
    render();
  }
  window.appCloud.subscribe(key, receive);
  window.appStories = Object.freeze({
    open(id) { const row = rows.get(id); if (row && !row.hidden) { row.scrollIntoView({ block: "center" }); row.querySelector(".moment-trigger").click(); } },
    items: () => [...rows].filter(([id]) => legacy(id) || recordFor(id)).map(([id, row]) => ({ id, title: row.querySelector(".moment-trigger").textContent, period: row.querySelector(".moment-period").textContent, deleted: !exists(id), pinned: Boolean(recordFor(id)?.pinned), row })),
    sort(value) { order = value === "date" ? "date" : "default"; render(); },
    async patch(id, changes) {
      if (busy || locked || !rows.has(id)) return false;
      setBusy(true);
      try {
        const next = new Map(records.map(record => [record.id, record])); next.set(id, { ...(recordFor(id) || { id }), ...changes });
        return await window.appCloud.set(key, [...next.values()]);
      } finally { setBusy(false); render(); }
    },
  });
  function refreshImages() { if (!locked && !document.hidden) rows.forEach((row, id) => { if (!row.hidden && !legacy(id)) showImage(row, recordFor(id)?.imagePath || null, true); }); }
  window.addEventListener("focus", refreshImages);
  document.addEventListener("visibilitychange", refreshImages);
  new MutationObserver(() => {
    if (!editing() && !busy) { if (create.open) create.close(); if (deletion.open) deletion.close(); }
  }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("app-cloud-locked", () => {
    generation += 1; locked = true; pendingDelete = null; setBusy(false);
    form.reset(); createStatus.textContent = deleteStatus.textContent = status.textContent = "";
    if (create.open) create.close(); if (deletion.open) deletion.close();
  });
  window.addEventListener("app-cloud-ready", () => { locked = false; receive(window.appCloud.get(key)); });
})();
