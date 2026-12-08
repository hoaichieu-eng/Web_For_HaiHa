const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const source = file => fs.readFileSync(path.join(__dirname, '../assets/js', file), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
function fixture() {
  const nodes = [], events = {}, winEvents = {}, frames = new Map(), classes = new Set(); let level = 'full', observe, mutate;
  class Element {
    constructor() { this.children = []; this.style = { opacity: '', setProperty(name, value) { this[name] = value; } }; this.dataset = {}; this.attributes = {}; this.events = {}; this.animations = []; this.isConnected = true; this.bounds = { left: 30, top: 100, width: 200, height: 80, bottom: 180 }; nodes.push(this); }
    append(...children) { children.forEach(child => { child.parent = this; this.children.push(child); }); }
    remove() { this.isConnected = false; if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); }
    setAttribute(name, value) { this.attributes[name] = value; }
    removeAttribute(name) { delete this.attributes[name]; }
    getAttribute(name) { return this.attributes[name]; }
    getBoundingClientRect() { return this.bounds; }
    querySelectorAll() { return []; }
    cloneNode() { const clone = new Element(); clone.attributes = { ...this.attributes }; return clone; }
    addEventListener(name, callback) { this.events[name] = callback; }
    animate(keyframes, options) {
      let done, reject; const animation = { keyframes, options, finished: new Promise((resolve, fail) => { done = resolve; reject = fail; }), finish: () => done(), cancel() { this.cancelled = true; reject(Error('cancel')); } }; this.animations.push(animation); return animation;
    }
  }
  const header = new Element(), title = new Element(), body = new Element(), dialog = new Element(), image = new Element(), stage = new Element(), cover = new Element(), box = new Element();
  title.setAttribute('data-edit-text', 'title-id'); title.setAttribute('id', 'heading');
  cover.src = 'cover'; image.src = 'cover'; image.attributes.src = 'cover'; box.dataset.album = 'outing';
  cover.bounds = { left: 20, top: 500, width: 180, height: 130, bottom: 630 }; stage.bounds = image.bounds = { left: 300, top: 100, width: 400, height: 500, bottom: 600 };
  box.querySelector = () => cover; dialog.querySelector = () => stage;
  body.classList = { contains: name => classes.has(name) };
  const document = { body, documentElement: { scrollHeight: 2000, clientHeight: 1000, dataset: {} }, querySelector: () => header, querySelectorAll: () => [title], createElement: () => new Element(),
    getElementById: id => id === 'album-slideshow' ? dialog : image,
    addEventListener: (name, callback) => events[name] = callback,
    createTreeWalker: () => { let done = false; return { nextNode() { if (done) return null; done = true; return { textContent: 'Two lines' }; } }; },
    createRange: () => ({ selectNodeContents() {}, getClientRects: () => [{ top: 102, bottom: 130, width: 150, height: 28 }, { top: 142, bottom: 170, width: 150, height: 28 }] }),
  };
  const motion = { matches: false, addEventListener(name, callback) { this.change = callback; } };
  const window = { scrollY: 0, innerHeight: 1000, IntersectionObserver: true, ResizeObserver: true, appThemeEffects: { getLevel: () => level }, matchMedia: () => motion,
    getComputedStyle: () => ({ getPropertyValue: () => '' }), requestAnimationFrame: callback => { frames.set(frames.size + 1, callback); return frames.size; }, addEventListener: (name, callback) => winEvents[name] = callback };
  const context = { window, document, NodeFilter: { SHOW_TEXT: 4 }, IntersectionObserver: class { constructor(callback) { observe = callback; } observe() {} }, ResizeObserver: class { observe() {} }, MutationObserver: class { constructor(callback) { mutate = callback; } observe() {} } };
  return { ...context, nodes, events, winEvents, title, header, image, dialog, stage, cover, box, motion,
    load: file => vm.runInNewContext(source(file), context),
    tick() { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback()); },
    visible() { observe([{ target: title, isIntersecting: true }]); },
    level(value) { level = value; events['app-effects-level-change'](); },
    edit() { classes.add('is-editing'); mutate(); },
    photo: (src, dataset = {}) => ({ dataset, querySelector: () => ({ src }) }),
  };
}
test('reading progress clamps to scroll distance and a short page has no filled line', () => {
  const app = fixture(); app.load('page-motion.js'); app.window.scrollY = 500; app.tick();
  const bar = app.header.children[0]; assert.equal(bar.style.transform, 'scaleX(0.5)');
  app.window.scrollY = 3000; app.winEvents.scroll(); app.tick(); assert.equal(bar.style.transform, 'scaleX(1)');
  app.document.documentElement.scrollHeight = 900; app.winEvents.resize(); app.tick(); assert.equal(bar.style.transform, 'scaleX(0)');
});
test('titles reveal measured lines once and preserve original text-edit markers', async () => {
  const app = fixture(); app.load('page-motion.js'); app.visible(); app.tick();
  const masks = app.nodes.filter(node => node.className === 'title-line-mask'); assert.equal(masks.length, 2);
  assert.equal(app.title.style.opacity, '0'); assert.equal(app.title.attributes['data-edit-text'], 'title-id');
  const motions = masks.map(mask => mask.children[0].animations[0]); assert.equal(motions[0].options.duration, 500); assert.equal(motions[1].options.delay, 50);
  motions.forEach(animation => animation.finish()); await flush(); assert.equal(app.title.style.opacity, '');
  app.visible(); app.tick(); assert.equal(app.nodes.filter(node => node.className === 'title-line-mask').length, 2);
});
test('editing and reduced motion restore titles immediately; Off leaves readable original headings', async () => {
  const app = fixture(); app.load('page-motion.js'); app.visible(); app.tick(); app.edit(); app.tick(); await flush(); assert.equal(app.title.style.opacity, '');
  const off = fixture(); off.load('page-motion.js'); off.level('off'); off.visible(); off.tick(); assert.equal(off.title.style.opacity, '');
  off.level('full'); off.motion.matches = true; off.motion.change(); off.tick(); assert.equal(off.nodes.filter(node => node.className === 'title-line-mask').length, 0);
});
test('album opening waits for the flight before revealing the real image; close returns to the cover once', async () => {
  const app = fixture(); app.load('album-motion.js'); const api = app.window.appAlbumMotion;
  assert.equal(api.prepare(app.box, [app.photo('other'), app.photo('cover')]), 1); app.dialog.open = true; api.opened();
  const flight = app.dialog.children[0]; assert.equal(flight.animations[0].options.duration, 400);
  let ready = false; const pending = api.reveal().then(() => ready = true); await flush(); assert.equal(ready, false);
  flight.animations[0].finish(); await pending; assert.equal(app.dialog.children.length, 0); assert.equal(app.image.style.visibility, '');
  let closed = 0; assert.equal(api.close(() => closed++), true); assert.equal(api.close(() => closed++), true); assert.equal(app.dialog.children.length, 1);
  app.dialog.children[0].animations[0].finish(); await flush(); assert.equal(closed, 1); assert.equal(app.dialog.children.length, 0);
});
test('album interruption cancels stale flights, restores image and respects Off/reduced motion', async () => {
  const app = fixture(); app.load('album-motion.js'); const api = app.window.appAlbumMotion;
  api.prepare(app.box, [app.photo('cover')]); app.dialog.open = true; api.opened(); const pending = api.reveal(); api.cancelOpening(); await pending;
  assert.equal(api.isOpening(), false); assert.equal(app.dialog.children.length, 0); assert.equal(app.image.style.visibility, '');
  api.close(() => app.dialog.open = false); app.level('off'); await flush(); assert.equal(app.dialog.open, false);
  api.prepare(app.box, [app.photo('cover')]); api.opened(); assert.equal(api.isOpening(), false);
  app.level('full'); app.motion.matches = true; api.prepare(app.box, []); api.opened(); assert.equal(app.dialog.children.length, 0);
});
