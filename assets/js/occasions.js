"use strict";

(() => {
  // Lịch Việt Nam UTC+7. Công thức thiên văn theo mô tả của Hồ Ngọc Đức:
  // https://www.xemamlich.uhm.vn/calrules.html (Sóc, Trung khí, tháng 11 và tháng nhuận).
  const floor = Math.floor;
  const radians = Math.PI / 180;
  const sin = angle => Math.sin(angle * radians);
  const epoch = 2415021.076998695;
  const cycle = 29.530588853;
  function julian(day, month, year) {
    const shift = floor((14 - month) / 12);
    const y = year + 4800 - shift, m = month + 12 * shift - 3;
    return day + floor((153 * m + 2) / 5) + 365 * y + floor(y / 4) - floor(y / 100) + floor(y / 400) - 32045;
  }
  function moon(index) {
    const t = index / 1236.85, t2 = t * t, t3 = t2 * t;
    const solar = 359.2242 + 29.10535608 * index - .0000333 * t2 - .00000347 * t3;
    const lunar = 306.0253 + 385.81691806 * index + .0107306 * t2 + .00001236 * t3;
    const latitude = 21.2964 + 390.67050646 * index - .0016528 * t2 - .00000239 * t3;
    const mean = 2415020.75933 + 29.53058868 * index + .0001178 * t2 - .000000155 * t3
      + .00033 * sin(166.56 + 132.87 * t - .009173 * t2);
    const correction = (.1734 - .000393 * t) * sin(solar) + .0021 * sin(2 * solar)
      - .4068 * sin(lunar) + .0161 * sin(2 * lunar) - .0004 * sin(3 * lunar)
      + .0104 * sin(2 * latitude) - .0051 * sin(solar + lunar) - .0074 * sin(solar - lunar)
      + .0004 * sin(2 * latitude + solar) - .0004 * sin(2 * latitude - solar)
      - .0006 * sin(2 * latitude + lunar) + .001 * sin(2 * latitude - lunar) + .0005 * sin(2 * lunar + solar);
    const delta = t < -11 ? .001 + .000839 * t + .0002261 * t2 - .00000845 * t3 - .000000081 * t * t3
      : -.000278 + .000265 * t + .000262 * t2;
    return floor(mean + correction - delta + .5 + 7 / 24);
  }
  function solarSector(day) {
    const t = (day - 2451545.5 - 7 / 24) / 36525, t2 = t * t;
    const anomaly = 357.5291 + 35999.0503 * t - .0001559 * t2 - .00000048 * t * t2;
    const longitude = 280.46645 + 36000.76983 * t + .0003032 * t2
      + (1.9146 - .004817 * t - .000014 * t2) * sin(anomaly)
      + (.019993 - .000101 * t) * sin(2 * anomaly) + .00029 * sin(3 * anomaly);
    return floor(((longitude % 360 + 360) % 360) / 30);
  }
  function monthEleven(year) {
    const index = floor((julian(31, 12, year) - 2415021) / cycle);
    const day = moon(index);
    return solarSector(day) >= 9 ? moon(index - 1) : day;
  }
  function lunarDate(day, month, year) {
    const number = julian(day, month, year);
    const index = floor((number - epoch) / cycle);
    let start = moon(index + 1);
    if (start > number) start = moon(index);
    let before = monthEleven(year), after = before, lunarYear = year;
    if (before >= start) before = monthEleven(year - 1);
    else { after = monthEleven(year + 1); lunarYear += 1; }
    const distance = floor((start - before) / 29);
    let lunarMonth = distance + 11, leap = false;
    if (after - before > 365) {
      const base = floor((before - epoch) / cycle + .5);
      let offset = 1, previous = solarSector(moon(base + offset));
      do {
        offset += 1;
        const current = solarSector(moon(base + offset));
        if (current === previous) break;
        previous = current;
      } while (offset < 14);
      const leapOffset = offset - 1;
      if (distance >= leapOffset) { lunarMonth -= 1; leap = distance === leapOffset; }
    }
    if (lunarMonth > 12) lunarMonth -= 12;
    if (lunarMonth >= 11 && distance < 4) lunarYear -= 1;
    return { day: number - start + 1, month: lunarMonth, year: lunarYear, leap };
  }

  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
  });
  const dates = Object.freeze({ birthdayMe: { day: 22, month: 6 }, birthdayHer: { day: 7, month: 3 },
    relationship: { day: 17, month: 1, year: 2023 } });
  function getState(now = new Date()) {
    const configured = window.appFeatureTools?.dates() || dates;
    const parts = Object.fromEntries(formatter.formatToParts(now).map(part => [part.type, part.value]));
    const day = Number(parts.day), month = Number(parts.month), year = Number(parts.year);
    const dateKey = `${parts.year}-${parts.month}-${parts.day}`;
    const matches = date => date.day === day && date.month === month;
    const completedYears = year - configured.relationship.year;
    let occasion = null;
    // Nếu trùng ngày, ưu tiên sinh nhật, kỷ niệm, rồi Tết.
    if (matches(configured.birthdayMe)) occasion = "birthday-me";
    else if (matches(configured.birthdayHer)) occasion = "birthday-her";
    else if (matches(configured.relationship) && completedYears > 0) occasion = "anniversary";
    else if (month <= 2) {
      const lunar = lunarDate(day, month, year);
      if (lunar.day === 1 && lunar.month === 1 && !lunar.leap) occasion = "tet";
    }
    const anniversaryPassed = month > configured.relationship.month || (month === configured.relationship.month && day > configured.relationship.day);
    const anniversaryYears = Math.max(1, completedYears + Number(anniversaryPassed));
    const season = month === 12 || month <= 2 ? "winter" : month <= 5 ? "spring" : month <= 8 ? "summer" : "autumn";
    const relationshipDays = Math.max(0, Math.round((Date.UTC(year, month - 1, day)
      - Date.UTC(configured.relationship.year, configured.relationship.month - 1, configured.relationship.day)) / 86400000));
    const beforeAnniversary = month < configured.relationship.month || month === configured.relationship.month && day < configured.relationship.day;
    const relationshipYears = Math.max(0, completedYears - Number(beforeAnniversary));
    return { dateKey, day, month, year, season, occasion, anniversaryYears, relationshipDays, relationshipYears,
      anniversaryLabel: `Kỷ niệm ${anniversaryYears} năm bên nhau · ${String(configured.relationship.day).padStart(2, "0")}/${String(configured.relationship.month).padStart(2, "0")}` };
  }
  window.appOccasions = Object.freeze({ get dates() { return window.appFeatureTools?.dates() || dates; }, getState, lunarDate });
})();
