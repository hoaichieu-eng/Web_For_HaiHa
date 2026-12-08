const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup({ level = 'full', mobile = false, reduced = false, theme = 'day' } = {}) {
  const sky = { dataset: {} }, clouds = { children: [], replaceChildren() { this.children = []; }, append(child) { this.children.push(child); } };
  const events = {}, classes = new Set(), openings = [];
  let mutate;
  const motion = { matches: reduced, addEventListener(_, callback) { this.change = callback; } };
  const narrow = { matches: mobile, addEventListener(_, callback) { this.change = callback; } };
  const document = { hidden: false, documentElement: { dataset: { theme } }, body: { classList: { contains: name => classes.has(name) } },
    getElementById: id => id === 'day-sky' ? sky : clouds,
    createElement: () => ({ style: { setProperty(name, value) { this[name] = value; } } }),
    addEventListener(name, callback) { events[name] = callback; } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/day-sky.js'), 'utf8'), {
    document, window: { appAnimations: { enabled: () => level !== 'off' && !motion.matches, dayOpening: sky => openings.push(sky) },
      appThemeEffects: { getLevel: () => level }, matchMedia: query => query.includes('reduce') ? motion : narrow },
    MutationObserver: class { constructor(callback) { mutate = callback; } observe() {} },
  });
  return { document, sky, clouds, events, motion, openings,
    level(value) { level = value; events['app-effects-level-change'](); },
    gate(enabled) { enabled ? classes.add('auth-open') : classes.delete('auth-open'); mutate(); } };
}

test('day sky reduces cloud density on mobile and uses static decorations for Off/reduced motion', () => {
  const app = setup();
  assert.equal(app.clouds.children.length, 5);
  assert.equal(app.sky.dataset.motion, 'full');
  assert.equal(setup({ mobile: true }).clouds.children.length, 3);
  app.level('light');
  assert.equal(app.clouds.children.length, 2);
  assert.match(app.clouds.children[0].style['--cloud-duration'], /75s/);
  app.level('off'); assert.equal(app.sky.dataset.motion, 'static');
  app.level('full'); app.motion.matches = true; app.motion.change();
  assert.equal(app.sky.dataset.motion, 'static');
});

test('day sky stops for albums, hidden tabs, login and other themes, then restores without duplicates', () => {
  const app = setup();
  app.document.documentElement.dataset.albumFocus = 'true'; app.events['app-album-focus-change']();
  assert.equal(app.sky.hidden, true); assert.equal(app.clouds.children.length, 0);
  app.document.documentElement.dataset.albumFocus = 'false'; app.events['app-album-focus-change']();
  assert.equal(app.clouds.children.length, 5);
  app.document.hidden = true; app.events.visibilitychange(); assert.equal(app.sky.hidden, true);
  app.document.hidden = false; app.events.visibilitychange();
  app.gate(true); assert.equal(app.sky.hidden, true);
  app.gate(false); assert.equal(app.clouds.children.length, 5);
  app.document.documentElement.dataset.theme = 'night'; app.events['app-theme-change']();
  assert.equal(app.sky.hidden, true); assert.equal(app.clouds.children.length, 0);
});

test('cloud opening runs once per entry into Day and waits while motion is disabled', () => {
  const app = setup({ level: 'off' });
  assert.equal(app.openings.length, 0);
  app.level('full'); assert.equal(app.openings.length, 1);
  app.document.hidden = true; app.events.visibilitychange();
  app.document.hidden = false; app.events.visibilitychange();
  app.level('light'); assert.equal(app.openings.length, 1);
  app.document.documentElement.dataset.theme = 'night'; app.events['app-theme-change']();
  app.document.documentElement.dataset.theme = 'day'; app.events['app-theme-change']();
  assert.equal(app.openings.length, 2);
});
