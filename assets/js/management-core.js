"use strict";
(() => {
  const defaults = Object.freeze({ birthdayMe: "2006-06-22", birthdayHer: "2006-03-07", relationship: "2023-01-17", themePriority: "current" });
  function validDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + "T00:00:00Z");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && Number(value.slice(0, 4)) >= 1900;
  }
  function settings(value) {
    if (value === undefined) { try { value = JSON.parse(localStorage.getItem("love-settings") || "[]"); } catch (_) { value = []; } }
    const record = Array.isArray(value) ? value.find(row => row?.id === "preferences") : null;
    const result = { ...defaults };
    for (const field of ["birthdayMe", "birthdayHer", "relationship"]) if (validDate(record?.[field])) result[field] = record[field];
    if (["current", "holidays", "day-night", "season"].includes(record?.themePriority)) result.themePriority = record.themePriority;
    return result;
  }
  function dates() {
    const result = {};
    Object.entries(settings()).forEach(([key, value]) => {
      if (key === "themePriority") return;
      const [year, month, day] = value.split("-").map(Number); result[key] = { year, month, day };
    });
    return result;
  }
  function dateOrder(value) {
    if (validDate(value)) return Date.parse(value);
    const match = String(value || "").match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
    if (!match) return 0;
    const iso = `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
    return validDate(iso) ? Date.parse(iso) : 0;
  }
  function validateQuestion(question, matching = false) {
    return Boolean(question && typeof question.question === "string" && question.question.trim() && question.question.length <= 500
      && Array.isArray(question.options) && question.options.length >= 2 && question.options.length <= 6
      && question.options.every(option => typeof option === "string" && option.trim() && option.length <= 240)
      && (matching || Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.options.length));
  }
  function winner(entries, previous, avoid, random = Math.random()) {
    let candidates = entries.map((_, index) => index);
    if (avoid && entries.some(value => value !== previous)) candidates = candidates.filter(index => entries[index] !== previous);
    return candidates[Math.min(candidates.length - 1, Math.floor(Math.max(0, Math.min(.999999, random)) * candidates.length))];
  }
  function duplicate(file, records) { return records.some(record => !record.deleted && record.name === file.name && record.fileSize === file.size); }
  function rebase(base, desired, remote) {
    if (base === undefined) base = [];
    if (![base, desired, remote].every(Array.isArray) || ![...base, ...desired, ...remote].every(row => row && typeof row.id === "string")) return desired;
    const original = new Map(base.map(row => [row.id, row])), mine = new Map(desired.map(row => [row.id, row])), result = new Map(remote.map(row => [row.id, { ...row }]));
    original.forEach((row, id) => { if (!mine.has(id)) result.delete(id); });
    mine.forEach((row, id) => {
      const old = original.get(id);
      if (!old) { result.set(id, row); return; }
      const next = { ...(result.get(id) || old) };
      new Set([...Object.keys(old), ...Object.keys(row)]).forEach(field => {
        if (JSON.stringify(old[field]) === JSON.stringify(row[field])) return;
        if (field in row) next[field] = row[field]; else delete next[field];
      });
      if (JSON.stringify(old) !== JSON.stringify(row)) result.set(id, next);
    });
    return [...result.values()];
  }
  window.appFeatureTools = Object.freeze({ defaults, validDate, settings, dates, dateOrder, validateQuestion, winner, duplicate, rebase });
})();
