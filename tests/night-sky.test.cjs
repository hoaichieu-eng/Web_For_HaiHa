const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup({ theme = 'night', level = 'full', reduced = false, mobile = false, width = 1200, height = 800, random = Math.random, headerBottom = 70 } = {}) {
  const elements = new Map(), events = {}, windowEvents = {}, timers = new Map(), classes = new Set();
  let mutate, id = 0, saver = async () => true;
  const writes = [], constellations = [];
  const document = { hidden: false, documentElement: { dataset: { theme } }, body: { classList: { contains: name => classes.has(name) } },
    getElementById: id => get(id), createElement: () => new Element(), addEventListener(name, callback) { events[name] = callback; },
    querySelector: selector => ({ getBoundingClientRect: () => selector === '.topbar' ? { bottom: headerBottom } : { top: height - 80 } }) };
  class Element {
    constructor() {
      this.children = []; this.events = {}; this.dataset = {}; this.value = ''; this.hidden = false; this.classes = new Set();
      this.style = { setProperty(name, value) { this[name] = value; } };
      this.classList = { add: (...names) => names.forEach(name => this.classes.add(name)), remove: (...names) => names.forEach(name => this.classes.delete(name)),
        toggle: (name, active) => active ? this.classes.add(name) : this.classes.delete(name) };
    }
    append(child) { this.children.push(child); }
    replaceChildren() { this.children = []; }
    addEventListener(name, callback) { this.events[name] = callback; }
    focus() { document.activeElement = this; this.events.focus?.(); }
    matches() { return false; }
    showModal() { this.open = true; }
    close() { this.open = false; this.events.close?.(); }
    click() { return this.events.click?.(); }
  }
  function get(id) { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); }
  get('star-wish-view').hidden = true;
  const motion = { matches: reduced, addEventListener(_, callback) { this.change = callback; } };
  const narrow = { matches: mobile, addEventListener(_, callback) { this.change = callback; } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/night-sky.js'), 'utf8'), {
    document, Math: Object.assign(Object.create(Math), { random }),
    window: { innerWidth: width, innerHeight: height,
      appAnimations: { constellation: container => constellations.push(container) },
      appThemeEffects: { getLevel: () => level }, appDreams: { async addWish(text) { writes.push(text); return saver(text); } },
      matchMedia: query => query.includes('reduce') ? motion : narrow,
      setTimeout(callback, delay) { timers.set(++id, { callback, delay }); return id; }, clearTimeout(key) { timers.delete(key); },
      addEventListener(name, callback) { windowEvents[name] = callback; } },
    MutationObserver: class { constructor(callback) { mutate = callback; } observe() {} },
  });
  return { get, document, events, windowEvents, timers, motion, narrow, writes, constellations,
    gate(enabled) { enabled ? classes.add('gate-open') : classes.delete('gate-open'); mutate(); },
    level(value) { level = value; events['app-effects-level-change'](); },
    saver(fn) { saver = fn; }, submit(text) { get('star-wish-input').value = text; return get('star-wish-form').events.submit({ preventDefault() {} }); },
    fire() { const [key, timer] = [...timers][0]; timers.delete(key); timer.callback(); } };
}

test('night shows a responsive sky and periodic meteor; other themes, gates and album focus stop it', () => {
  const app = setup();
  assert.equal(app.get('night-sky').hidden, false);
  assert.equal(app.get('night-starfield').children.length, 72);
  assert.equal(app.get('shooting-star').hidden, false);
  assert.equal([...app.timers.values()][0].delay, 5500);
  app.fire();
  assert.equal(app.get('shooting-star').hidden, true);
  assert.ok([...app.timers.values()][0].delay >= 10000);
  app.fire(); assert.equal(app.get('shooting-star').hidden, false);
  app.document.documentElement.dataset.albumFocus = 'true'; app.events['app-album-focus-change']();
  assert.equal(app.get('night-sky').hidden, true); assert.equal(app.timers.size, 0);
  app.document.documentElement.dataset.albumFocus = 'false'; app.events['app-album-focus-change']();
  app.gate(true); assert.equal(app.get('night-sky').hidden, true);
  app.gate(false); assert.equal(app.get('night-sky').hidden, false);
  app.document.documentElement.dataset.theme = 'summer'; app.events['app-theme-change']();
  assert.equal(app.get('night-sky').hidden, true); assert.equal(app.timers.size, 0);
  assert.equal(setup({ mobile: true }).get('night-starfield').children.length, 36);
});

test('random meteor paths keep the hit area within the viewport and away from navigation', () => {
  for (const [width, height, mobile, headerBottom] of [[320, 568, true, 70], [390, 844, true, 70], [844, 390, false, 145], [1440, 900, false, 90]]) {
    for (const random of [() => 0, () => .999999]) {
      const app = setup({ width, height, mobile, headerBottom, random });
      const style = app.get('shooting-star').style;
      const x = parseFloat(style.left), y = parseFloat(style.top);
      const endX = x + parseFloat(style['--meteor-dx']), endY = y + parseFloat(style['--meteor-dy']);
      const bottom = Math.min(height - 32, mobile ? height - 80 : height) - 48;
      assert.ok(x >= 24 && x + 48 <= width - 24);
      assert.ok(endX >= 24 && endX < x);
      assert.ok(y >= headerBottom + 20 && y >= 90);
      assert.ok(endY >= y && endY <= bottom);
      assert.ok(parseFloat(style['--meteor-tail-angle']) < 0);
    }
  }
});

test('each appearance selects a fresh path and cramped viewports wait without an offscreen control', () => {
  let seed = 0;
  const app = setup({ random: () => seed++ % 97 / 97 });
  const before = { ...app.get('shooting-star').style };
  app.fire(); app.fire();
  const after = app.get('shooting-star').style;
  assert.notEqual(after.left, before.left);
  assert.notEqual(after.top, before.top);
  assert.notEqual(after['--meteor-dx'], before['--meteor-dx']);
  app.windowEvents.resize();
  assert.equal(app.timers.size, 1);
  const tiny = setup({ height: 200, headerBottom: 150 });
  assert.equal(tiny.get('shooting-star').hidden, true);
  assert.equal([...tiny.timers.values()][0].delay, 3000);
});

test('Light is less frequent; Off/reduced motion retain a static clickable star without timers', () => {
  const app = setup({ level: 'light' });
  assert.equal(app.get('night-starfield').children.length, 18);
  app.fire(); assert.ok([...app.timers.values()][0].delay >= 20000);
  app.level('off');
  assert.equal(app.timers.size, 0);
  assert.equal(app.get('shooting-star').hidden, false);
  assert.equal(app.get('shooting-star').classes.has('is-flying'), false);
  app.get('shooting-star').click(); assert.equal(app.get('star-wish-dialog').open, true);
  const reduced = setup({ reduced: true });
  assert.equal(reduced.timers.size, 0);
  assert.equal(reduced.get('night-sky').dataset.motion, 'static');
  reduced.get('shooting-star').click(); assert.equal(reduced.get('star-wish-dialog').open, true);
});

test('background stars vary in size and twinkle independently over three to seven seconds', () => {
  const app = setup({ random: () => .5 });
  const stars = app.get('night-starfield').children;
  assert.ok(stars.some(star => star.className.includes('night-star-bright')));
  assert.ok(new Set(stars.map(star => star.style['--star-size'])).size > 1);
  assert.ok(new Set(stars.map(star => star.style['--star-delay'])).size > 10);
  assert.ok(new Set(stars.map(star => star.style['--star-duration'])).size > 10);
  for (const star of stars) {
    const duration = parseFloat(star.style['--star-duration']);
    assert.ok(duration >= 3 && duration <= 7);
    assert.ok(parseFloat(star.style['--star-small']) < 1);
    assert.ok(parseFloat(star.style['--star-large']) > 1);
  }
  app.level('light');
  assert.equal(app.get('night-starfield').children.length, 18);
  assert.equal(app.get('night-starfield').children[0].style['--star-large'], '1.15');
  app.level('off');
  assert.equal(app.get('night-sky').dataset.motion, 'static');
});

test('catching a meteor pauses it, saves once and links to the shared garden', async () => {
  const app = setup();
  app.get('shooting-star').focus(); assert.equal(app.timers.size, 0);
  app.get('shooting-star').click(); assert.equal(app.timers.size, 0);
  let resolve;
  app.saver(() => new Promise(yes => { resolve = yes; }));
  const pending = app.submit('  A shared wish  ');
  await app.submit('A duplicate wish');
  assert.deepEqual(app.writes, ['A shared wish']);
  assert.equal(app.get('star-wish-save').disabled, true);
  let prevented = false;
  app.get('star-wish-dialog').events.cancel({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  resolve(true); await pending;
  assert.equal(app.get('star-wish-view').hidden, false);
  assert.equal(app.get('star-wish-form').hidden, true);
  assert.equal(app.constellations.length, 1);
  await app.submit('Another duplicate'); assert.equal(app.writes.length, 1);
  app.get('star-wish-view').click();
  assert.equal(app.get('star-wish-dialog').open, false);
  assert.equal(app.document.activeElement, app.get('shared-dream-title'));
});

test('failed saving retains the draft and logout discards late results and private text', async () => {
  const app = setup(); app.get('shooting-star').click();
  await app.submit('   '); assert.equal(app.writes.length, 0);
  app.saver(async () => false); await app.submit('Keep my wish');
  assert.equal(app.get('star-wish-input').value, 'Keep my wish');
  assert.equal(app.constellations.length, 0);
  assert.equal(app.get('star-wish-form').hidden, false);
  assert.equal(app.get('star-wish-view').hidden, true);
  let finish;
  app.saver(() => new Promise(resolve => { finish = resolve; }));
  const pending = app.submit('Pending wish');
  app.windowEvents['app-cloud-locked']();
  finish(true); await pending;
  assert.equal(app.get('star-wish-input').value, '');
  assert.equal(app.get('star-wish-status').textContent, '');
  assert.equal(app.get('star-wish-view').hidden, true);
  assert.equal(app.get('star-wish-dialog').open, false);
});
