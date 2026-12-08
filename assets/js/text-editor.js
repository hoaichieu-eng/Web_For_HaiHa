"use strict";

(() => {
  const key = "site-texts", draftKey = "site-text-draft", limit = 6000;
  const toggle = document.getElementById("edit-toggle");
  const status = document.createElement("p");
  status.className = "text-edit-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  status.hidden = true;
  document.body.append(status);
  const fields = new Map(), defaults = new Map(), baseline = new Map(), drafts = new Map();
  const originalTabIndex = new Map();
  const bound = new WeakSet();
  let records = [], editing = false, saving = false, locked = false, generation = 0;
  const valueFor = id => records.find(record => record.id === id)?.text ?? defaults.get(id);
  const read = element => (element.innerText ?? element.textContent).replace(/\r\n?/g, "\n");
  function tell(message) { status.hidden = false; status.textContent = message; }
  function stateChanged() { document.dispatchEvent(new CustomEvent("app-text-editor-state")); }
  function rememberDraft() {
    try { localStorage.setItem(draftKey, JSON.stringify([...drafts].map(([id, text]) => ({ id, text, base: baseline.get(id) })))); } catch (_) {}
  }
  function clearStoredDraft() { try { localStorage.removeItem(draftKey); } catch (_) {} }
  function showValues() {
    fields.forEach((elements, id) => {
      const text = drafts.has(id) ? drafts.get(id) : valueFor(id);
      elements.forEach(element => { if (read(element) !== text) element.textContent = text; });
      if (!drafts.has(id)) baseline.set(id, valueFor(id));
    });
    document.dispatchEvent(new CustomEvent("app-text-change"));
  }
  function updateMode() {
    document.body.classList.toggle("is-editing", editing);
    toggle.setAttribute("aria-pressed", String(editing));
    toggle.disabled = saving;
    toggle.textContent = saving ? "Đang lưu…" : editing ? "Xong chỉnh sửa" : "Chỉnh sửa";
    fields.forEach(elements => elements.forEach(element => {
      if (editing && !saving) {
        element.setAttribute("contenteditable", "plaintext-only");
        element.setAttribute("role", "textbox");
        element.setAttribute("aria-multiline", String(element.dataset.editMultiline === "true"));
        element.setAttribute("aria-label", "Sửa nội dung văn bản");
        element.setAttribute("tabindex", "0");
      } else {
        ["contenteditable", "role", "aria-multiline", "aria-label"].forEach(name => element.removeAttribute(name));
        const previous = originalTabIndex.get(element);
        if (previous === null) element.removeAttribute("tabindex"); else element.setAttribute("tabindex", previous);
      }
    }));
    stateChanged();
  }
  function changed(element) {
    const id = element.dataset.editText;
    const text = read(element).slice(0, limit);
    if (text !== read(element)) element.textContent = text;
    if (text === baseline.get(id)) drafts.delete(id); else drafts.set(id, text);
    rememberDraft();
    document.dispatchEvent(new CustomEvent("app-text-change"));
    stateChanged();
  }
  function register(container = document) { container.querySelectorAll("[data-edit-text]").forEach(element => {
    const id = element.dataset.editText;
    if (fields.get(id)?.includes(element)) return;
    originalTabIndex.set(element, element.getAttribute("tabindex"));
    if (!fields.has(id)) { fields.set(id, []); defaults.set(id, read(element)); }
    fields.get(id).push(element);
    if (bound.has(element)) return;
    bound.add(element);
    element.addEventListener("input", () => { if (editing && !saving) changed(element); });
    element.addEventListener("blur", () => { if (editing && !saving) { changed(element); element.textContent = drafts.get(id) ?? valueFor(id); } });
    element.addEventListener("keydown", event => {
      if (!editing) return;
      event.stopPropagation();
      if (event.key === "Enter" && element.dataset.editMultiline !== "true" && !event.isComposing) {
        event.preventDefault(); element.blur();
      }
    });
    element.addEventListener("paste", event => {
      if (!editing || saving) return;
      event.preventDefault();
      const raw = event.clipboardData?.getData("text/plain") || "";
      const text = element.dataset.editMultiline === "true" ? raw : raw.replace(/[\r\n]+/g, " ");
      const selection = window.getSelection();
      if (selection?.rangeCount && element.contains(selection.anchorNode) && element.contains(selection.focusNode)) {
        const range = selection.getRangeAt(0);
        range.deleteContents();
        const node = document.createTextNode(text.slice(0, limit));
        range.insertNode(node); range.setStartAfter(node); range.collapse(true);
        selection.removeAllRanges(); selection.addRange(range);
      } else element.textContent = read(element) + text;
      changed(element);
    });
    element.addEventListener("drop", event => { if (editing) event.preventDefault(); });
  }); }
  register();
  function unregister(container) {
    container.querySelectorAll("[data-edit-text]").forEach(element => {
      const id = element.dataset.editText;
      ["contenteditable", "role", "aria-multiline", "aria-label"].forEach(name => element.removeAttribute(name));
      const previous = originalTabIndex.get(element);
      if (previous === null) element.removeAttribute("tabindex"); else element.setAttribute("tabindex", previous);
      const remaining = (fields.get(id) || []).filter(current => current !== element);
      if (remaining.length) fields.set(id, remaining);
      else { fields.delete(id); defaults.delete(id); baseline.delete(id); drafts.delete(id); }
      originalTabIndex.delete(element);
    });
    rememberDraft();
  }
  document.addEventListener("click", event => {
    if (editing && event.target.closest("[data-edit-text]")) { event.preventDefault(); event.stopPropagation(); }
  }, true);
  function begin() {
    baseline.clear();
    fields.forEach((_, id) => baseline.set(id, valueFor(id)));
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey) || "[]");
      if (Array.isArray(saved)) saved.forEach(record => {
        if (fields.has(record.id) && typeof record.text === "string" && record.text.length <= limit && typeof record.base === "string") {
          drafts.set(record.id, record.text); baseline.set(record.id, record.base);
        }
      });
    } catch (_) {}
    editing = true;
    showValues(); updateMode();
    tell(drafts.size ? "Đã khôi phục bản nháp. Kiểm tra nội dung rồi bấm Xong chỉnh sửa để lưu." : "Chạm vào chữ có viền để sửa. Bấm Xong chỉnh sửa để lưu và đồng bộ.");
  }
  async function finish() {
    fields.forEach(elements => { const focused = elements.find(element => element === document.activeElement); if (focused) changed(focused); });
    if (!drafts.size) { editing = false; clearStoredDraft(); updateMode(); tell("Đã kết thúc chỉnh sửa."); return; }
    const conflict = [...drafts.keys()].some(id => baseline.get(id) !== valueFor(id) && drafts.get(id) !== valueFor(id));
    if (conflict) {
      rememberDraft();
      tell("Có chữ vừa được sửa trên thiết bị khác. Hãy so sánh hai bản và chọn bản muốn giữ trước khi lưu.");
      stateChanged();
      return;
    }
    if ([...drafts].some(([id, text]) => !text.trim() && fields.get(id).some(element => element.closest("a, button")))) {
      tell("Tên menu và nút không được để trống. Hãy điền lại trước khi lưu."); return;
    }
    const next = new Map(records.map(record => [record.id, record]));
    drafts.forEach((text, id) => next.set(id, { id, text }));
    const run = generation;
    saving = true; updateMode(); tell("Đang lưu nội dung…");
    try {
      const saved = await window.appCloud.set(key, [...next.values()]);
      if (run !== generation) return;
      if (saved) {
        const savedElements = [...drafts.keys()].flatMap(id => fields.get(id));
        drafts.clear(); clearStoredDraft(); editing = false;
        showValues(); tell("Đã lưu và đồng bộ nội dung ♡");
        updateMode();
        window.appAnimations?.savedText(savedElements);
      } else tell("Chưa lưu được. Bản nháp vẫn ở đây; bấm Xong chỉnh sửa để thử lại.");
    } catch (_) {
      if (run === generation) tell("Chưa lưu được. Bản nháp vẫn ở đây; hãy thử lại nhé.");
    } finally {
      if (run === generation) { saving = false; updateMode(); }
    }
  }
  window.appTextEditor = Object.freeze({
    toggle: () => { if (!saving && !locked) return editing ? finish() : begin(); },
    register(container) { register(container); showValues(); updateMode(); }, unregister,
    save: () => editing && !saving ? finish() : undefined,
    cancel() { if (saving) return; drafts.clear(); clearStoredDraft(); editing = false; showValues(); updateMode(); tell("Đã hủy các thay đổi chưa lưu."); },
    resetDefaults() {
      if (saving || locked) return;
      if (!editing) begin();
      defaults.forEach((text, id) => { if (text !== valueFor(id)) drafts.set(id, text); else drafts.delete(id); });
      rememberDraft(); showValues(); updateMode();
    },
    state() { return { editing, saving, count: drafts.size, conflicts: [...drafts].filter(([id, text]) => baseline.get(id) !== valueFor(id) && text !== valueFor(id)).map(([id, text]) => ({ id, mine: text, remote: valueFor(id) })) }; },
    resolve(id, useRemote) { if (!drafts.has(id) || saving) return; baseline.set(id, valueFor(id)); if (useRemote) drafts.delete(id); rememberDraft(); showValues(); stateChanged(); },
  });
  function receive(value) {
    if (locked) return;
    records = Array.isArray(value) ? value.filter(record => record && typeof record.id === "string" && typeof record.text === "string" && record.text.length <= limit) : [];
    showValues();
  }
  window.appCloud.subscribe(key, receive);
  window.addEventListener("app-cloud-ready", () => { locked = false; receive(window.appCloud.get(key)); });
  window.addEventListener("beforeunload", event => { if (drafts.size || saving) { event.preventDefault(); event.returnValue = ""; } });
  window.addEventListener("app-cloud-locked", () => {
    generation += 1; locked = true; editing = saving = false; records = []; drafts.clear(); baseline.clear();
    clearStoredDraft(); showValues(); updateMode(); status.hidden = true;
  });
})();
