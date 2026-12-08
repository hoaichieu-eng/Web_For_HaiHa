"use strict";
(() => {
  const U = window.appManageUI, core = window.appFeatureTools;
  const quiz = document.getElementById("quiz");
  const questions = U.details(quiz, "Quản lý câu hỏi", true);
  const packs = window.appQuiz.packs();
  const pack = U.select(questions, "Gói câu hỏi", Object.entries(packs).map(([id, value]) => [id, value.title]));
  const item = U.select(questions, "Câu hỏi", []);
  const title = U.field(questions, "Nội dung câu hỏi", "textarea"), options = U.field(questions, "Đáp án (mỗi dòng một đáp án)", "textarea"), answer = U.field(questions, "Số thứ tự đáp án đúng", "number", "1");
  title.maxLength = 500; options.maxLength = 1500; answer.min = "1"; answer.max = "6";
  const status = U.message(questions);
  let editingBase;
  function load() {
    editingBase = U.get("love-quiz-questions").find(row => row.id === item.value);
    const question = window.appQuiz.packs()[pack.value].questions.find(row => row.id === item.value);
    title.value = question?.question || ""; options.value = question?.options.join("\n") || ""; answer.value = String((question?.answer || 0) + 1); answer.disabled = pack.value === "compatibility";
  }
  function refresh(preserve = false) {
    const draft = [title.value, options.value, answer.value];
    const baseline = editingBase;
    const previous = item.value; item.replaceChildren();
    [["new", "Thêm câu hỏi"], ...window.appQuiz.packs()[pack.value].questions.map(row => [row.id, row.question])].forEach(([id, text]) => { const option = U.el("option", text); option.value = id; item.append(option); });
    item.value = [...item.options].some(option => option.value === previous) ? previous : "new"; load();
    if (preserve) { [title.value, options.value, answer.value] = draft; editingBase = baseline; }
  }
  const save = U.button("Lưu câu hỏi", () => U.run(save, status, async () => {
    const row = { id: item.value === "new" ? `custom-${U.uuid()}` : item.value, pack: pack.value, question: title.value.trim(), options: options.value.split(/\r?\n/).map(value => value.trim()).filter(Boolean), answer: Number(answer.value) - 1, deleted: false };
    if (!core.validateQuestion(row, pack.value === "compatibility")) throw Error("Điền câu hỏi, 2–6 đáp án và số đáp án đúng hợp lệ.");
    const remote = U.get("love-quiz-questions").find(value => value.id === row.id);
    if (JSON.stringify(remote) !== JSON.stringify(editingBase) && !window.confirm(`Câu hỏi đã đổi trên thiết bị khác.\nBản mới: ${remote?.question || "Đã xóa hoặc khôi phục mặc định"}\n${remote?.options?.join(" / ") || ""}\nBản của bạn: ${row.question}\n${row.options.join(" / ")}\nGiữ bản của bạn?`)) return false;
    return U.patch("love-quiz-questions", row);
  }));
  const remove = U.button("Xóa câu hỏi", () => { if (item.value !== "new" && window.confirm("Xóa câu hỏi đã chọn?")) U.run(remove, status, () => U.patch("love-quiz-questions", { ...(U.get("love-quiz-questions").find(row => row.id === item.value) || { id: item.value, pack: pack.value }), deleted: true })); });
  questions.append(save, remove); pack.addEventListener("change", refresh); item.addEventListener("change", load);
  let received = false;
  window.appCloud.subscribe("love-quiz-questions", records => { window.appQuiz.apply(records || []); refresh(received); received = true; });
})();
