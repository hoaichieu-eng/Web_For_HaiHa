const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/occasions.js'), 'utf8'), context);
const calendar = context.window.appOccasions;

test('all twelve months map to the approved four-season ranges', () => {
  const expected = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
  expected.forEach((season, index) => {
    const date = new Date(Date.UTC(2026, index, 15, 5));
    assert.equal(calendar.getState(date).season, season);
  });
});

test('Tet follows Vietnam lunar dates including a year differing from the Chinese calendar', () => {
  for (const date of ['1985-01-21', '2004-01-22', '2023-01-22', '2024-02-10', '2025-01-29', '2026-02-17', '2027-02-06', '2034-02-19']) {
    assert.equal(calendar.getState(new Date(date + 'T05:00:00Z')).occasion, 'tet', date);
    const next = new Date(date + 'T05:00:00Z'); next.setUTCDate(next.getUTCDate() + 1);
    assert.notEqual(calendar.getState(next).occasion, 'tet');
  }
});

test('birthdays and anniversary start/end at Vietnam midnight regardless of device timezone', () => {
  assert.equal(calendar.getState(new Date('2026-06-21T16:59:59Z')).occasion, null);
  assert.equal(calendar.getState(new Date('2026-06-21T17:00:00Z')).occasion, 'birthday-me');
  assert.equal(calendar.getState(new Date('2026-06-22T17:00:00Z')).occasion, null);
  assert.equal(calendar.getState(new Date('2026-03-06T17:00:00Z')).occasion, 'birthday-her');
  assert.equal(calendar.getState(new Date('2023-01-17T05:00:00Z')).occasion, null);
  assert.match(calendar.getState(new Date('2024-01-17T05:00:00Z')).anniversaryLabel, /1 năm/);
  assert.match(calendar.getState(new Date('2027-01-17T05:00:00Z')).anniversaryLabel, /4 năm/);
  assert.match(calendar.getState(new Date('2026-11-06T05:00:00Z')).anniversaryLabel, /4 năm/);
});

test('anniversary day totals include the leap day rather than multiplying years by 365', () => {
  const state = calendar.getState(new Date('2026-01-17T05:00:00Z'));
  assert.equal(state.relationshipYears, 3);
  assert.equal(state.relationshipDays, 1096);
  assert.equal(calendar.getState(new Date('2027-01-17T05:00:00Z')).relationshipDays, 1461);
});
