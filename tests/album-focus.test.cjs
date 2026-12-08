const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function setup() {
  const classes = new Set(), events = {}, docEvents = {}, timers = new Map(), dispatched = [];
  let observe, id = 0;
  const album = { open: false, classList: {
    add: name => classes.add(name), remove: name => classes.delete(name),
    toggle(name, enabled) { enabled ? classes.add(name) : classes.delete(name); },
  }, addEventListener(name, callback) { events[name] = callback; } };
  const document = { hidden: false, documentElement: { dataset: {} }, getElementById: () => album,
    addEventListener(name, callback) { docEvents[name] = callback; }, dispatchEvent(event) { dispatched.push(event); } };
  const window = { setTimeout(callback, delay) { timers.set(++id, { callback, delay }); return id; }, clearTimeout(key) { timers.delete(key); } };
  const source = fs.readFileSync(path.join(__dirname, '../assets/js/ui.js'), 'utf8');
  vm.runInNewContext(source.slice(source.lastIndexOf('(() => {')), { document, window,
    MutationObserver: class { constructor(callback) { observe = callback; } observe() {} },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
  });
  return { album, document, classes, events, docEvents, timers, dispatched, observe,
    idle() { const [key, timer] = [...timers][0]; timers.delete(key); timer.callback(); } };
}

test('album focus dims idle controls, reveals on touch and keeps keyboard controls visible', () => {
  const app = setup();
  app.album.open = true; app.observe();
  assert.equal(app.document.documentElement.dataset.albumFocus, 'true');
  assert.equal(app.dispatched.length, 1);
  assert.equal([...app.timers.values()][0].delay, 2500);
  app.idle(); assert.ok(app.classes.has('controls-idle'));
  app.events.pointerdown(); assert.equal(app.classes.has('controls-idle'), false);
  assert.equal(app.timers.size, 1);
  app.events.keydown(); assert.equal(app.timers.size, 0);
  app.events.focusin(); assert.equal(app.timers.size, 0);
  app.events.pointermove(); assert.equal(app.timers.size, 1);
  app.album.open = false; app.events.close(); app.observe();
  assert.equal(app.document.documentElement.dataset.albumFocus, 'false');
  assert.equal(app.timers.size, 0);
  assert.equal(app.classes.has('controls-idle'), false);
  assert.equal(app.classes.has('album-focus-mode'), false);
  assert.equal(app.dispatched.length, 2);
});

test('backgrounding the page clears idle timers and returning starts a fresh delay', () => {
  const app = setup();
  app.album.open = true; app.observe();
  app.document.hidden = true; app.docEvents.visibilitychange();
  assert.equal(app.timers.size, 0);
  app.document.hidden = false; app.docEvents.visibilitychange();
  assert.equal(app.timers.size, 1);
});
