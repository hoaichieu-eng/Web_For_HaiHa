const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
function setup() {
  const events = {}, windowEvents = {}, classes = new Set(), observed = [], frames = [];
  let observe, mutate, level = 'full';
  const create = () => ({ dataset: {}, hidden: false, classes: new Set(), classList: { add(value) { this.owner.classes.add(value); } }, style: { setProperty(name, value) { this[name] = value; } } });
  function add() { const frame = create(); frame.classList.owner = frame; frames.push(frame); return frame; }
  add(); add();
  const motion = { matches: false, addEventListener(name, callback) { this.change = callback; } };
  const document = { hidden: false, documentElement: { dataset: {} }, body: { classList: { contains: name => classes.has(name) } }, querySelectorAll: () => frames, addEventListener: (name, callback) => events[name] = callback };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/floating-frames.js'), 'utf8'), {
    document, window: { IntersectionObserver: true, matchMedia: () => motion, appThemeEffects: { getLevel: () => level }, addEventListener: (name, callback) => windowEvents[name] = callback },
    IntersectionObserver: class { constructor(callback) { observe = callback; } observe(frame) { observed.push(frame); } },
    MutationObserver: class { constructor(callback) { mutate = callback; } observe() {} },
  });
  return { events, windowEvents, document, motion, frames, observed, add,
    intersect(frame, visible) { observe([{ target: frame, isIntersecting: visible }]); },
    level(value) { level = value; events['app-effects-level-change'](); },
    edit(value) { value ? classes.add('is-editing') : classes.delete('is-editing'); mutate(); },
  };
}
test('frames float only in view and newly added stories register without duplicating existing frames', () => {
  const app = setup(); assert.equal(app.observed.length, 2);
  app.intersect(app.frames[0], true); assert.equal(app.frames[0].dataset.frameVisible, 'true');
  app.intersect(app.frames[0], false); assert.equal(app.frames[0].dataset.frameVisible, 'false');
  const added = app.add(); app.events['app-stories-change'](); app.events['app-stories-change'](); assert.equal(app.observed.length, 3); assert.ok(added.classes.has('floating-frame'));
  assert.notEqual(app.frames[0].style['--frame-drift-delay'], added.style['--frame-drift-delay']);
});
test('effect levels, editing, albums, reduced motion and hidden tabs stop floating and restore cleanly', () => {
  const app = setup(), root = app.document.documentElement;
  assert.equal(root.dataset.frameMotion, 'full'); app.level('light'); assert.equal(root.dataset.frameMotion, 'light');
  app.edit(true); assert.equal(root.dataset.frameMotion, 'off'); app.edit(false); assert.equal(root.dataset.frameMotion, 'light');
  root.dataset.albumFocus = 'true'; app.events['app-album-focus-change'](); assert.equal(root.dataset.frameMotion, 'off'); root.dataset.albumFocus = 'false';
  app.motion.matches = true; app.motion.change(); assert.equal(root.dataset.frameMotion, 'off'); app.motion.matches = false;
  app.document.hidden = true; app.events.visibilitychange(); assert.equal(root.dataset.frameMotion, 'off'); app.document.hidden = false; app.events.visibilitychange(); assert.equal(root.dataset.frameMotion, 'light');
  app.windowEvents.blur(); assert.equal(root.dataset.frameMotion, 'off'); app.windowEvents.focus(); assert.equal(root.dataset.frameMotion, 'light');
  app.level('off'); assert.equal(root.dataset.frameMotion, 'off');
});
