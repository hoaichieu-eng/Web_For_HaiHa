"use strict";
(() => {
  const el = (tag, text, cls) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (cls) node.className = cls; return node; };
  const button = (text, action) => { const node = el("button", text, "manage-button"); node.type = "button"; node.addEventListener("click", action); return node; };
  function field(parent, label, type = "text", value = "") {
    const wrapper = el("label", label, "manage-field"), input = el(type === "textarea" ? "textarea" : "input");
    if (type !== "textarea") input.type = type;
    input.value = value; wrapper.append(input); parent.append(wrapper); return input;
  }
  function select(parent, label, choices) {
    const wrapper = el("label", label, "manage-field"), input = el("select");
    for (const [value, text] of choices) { const option = el("option", text); option.value = value; input.append(option); }
    wrapper.append(input); parent.append(wrapper); return input;
  }
  function details(parent, title, editing = false) {
    const section = el("details", undefined, `manage-panel${editing ? " manage-edit-only" : ""}`);
    section.append(el("summary", title)); const content = el("div", undefined, "manage-body"); section.append(content); parent.append(section); return content;
  }
  function dialog(title) {
    const box = el("dialog", undefined, "manage-dialog"), close = button("Đóng", () => box.close());
    box.setAttribute("aria-label", title);
    box.append(el("h2", title), close); document.body.append(box);
    window.addEventListener("app-cloud-locked", () => { if (box.open) box.close(); }); return box;
  }
  function message(parent) { const node = el("p", "", "manage-message"); node.setAttribute("role", "status"); parent.append(node); return node; }
  async function run(control, status, action) {
    if (control.disabled) return false;
    control.disabled = true; status.textContent = "Đang lưu…";
    try { const saved = await action(); status.textContent = saved === false ? "Chưa lưu được. Nội dung vẫn được giữ để thử lại." : "Đã lưu ♡"; return saved !== false; }
    catch (error) { status.textContent = error.message || "Chưa lưu được. Hãy thử lại."; return false; }
    finally { control.disabled = false; }
  }
  const uuid = () => window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const get = key => { const value = window.appCloud.get(key); return Array.isArray(value) ? value : []; };
  const patch = (key, record) => { const values = new Map(get(key).map(value => [value.id, value])); values.set(record.id, record); return window.appCloud.set(key, [...values.values()]); };
  window.appManageUI = Object.freeze({ el, button, field, select, details, dialog, message, run, uuid, get, patch });
})();
