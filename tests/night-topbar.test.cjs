const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
function setup(theme = 'night', level = 'full') {
  const events = {}, windowEvents = {}, nodes = [], classes = new Set(); let mutate;
  class Element {
    constructor() { this.children = []; this.attributes = {}; this.events = {}; this.animations = []; this.style = {}; this.classList = { add: value => this.className = value }; nodes.push(this); }
    append(...children) { children.forEach(child => { child.parent = this; child.isConnected = true; this.children.push(child); }); }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); this.isConnected = false; }
    setAttribute(name, value) { this.attributes[name] = value; }
    removeAttribute(name) { delete this.attributes[name]; }
    addEventListener(name, callback) { this.events[name] = callback; }
    closest() { return this.control || this; }
    getBoundingClientRect() { return { left: 10, top: 20, width: 120, height: 50 }; }
    animate(frames, options) {
      let finish, reject;
      const animation = { frames, options, finished: new Promise((resolve, fail) => { finish = resolve; reject = fail; }), finish: () => finish(), cancel() { this.cancelled = true; reject(Error('cancelled')); } };
      this.animations.push(animation); return animation;
    }
  }
  const header = new Element(), button = new Element(); header.querySelectorAll = () => [button];
  const document = { documentElement: { dataset: { theme } }, body: { classList: { contains: name => classes.has(name) } }, querySelector: () => header,
    createElement: () => new Element(), createElementNS: () => new Element(), addEventListener: (name, callback) => events[name] = callback };
  const motion = { matches: false, addEventListener(name, callback) { this.change = callback; } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/night-topbar.js'), 'utf8'), {
    document, window: { matchMedia: () => motion, appThemeEffects: { getLevel: () => level }, addEventListener: (name, callback) => windowEvents[name] = callback },
    MutationObserver: class { constructor(callback) { mutate = callback; } observe() {} },
  });
  return { header, button, document, events, windowEvents, motion, nodes,
    level(value) { level = value; events['app-effects-level-change'](); },
    editing(value) { value ? classes.add('is-editing') : classes.delete('is-editing'); mutate(); },
    click(extra = {}) { header.events.click({ target: button, detail: 1, clientX: 35, clientY: 40, ...extra }); },
    stars: () => nodes.filter(node => node.className === 'night-topbar-spark' && node.isConnected),
    tracks: () => nodes.filter(node => ['night-topbar-tail', 'night-topbar-head'].includes(node.className)),
  };
}
test('night border starts once, slows down in Light and stops in other themes', () => {
  const app = setup(); const tracks = app.tracks();
  assert.equal(tracks.length, 2); assert.equal(tracks[0].animations[0].options.duration, 20000);
  app.events['app-theme-change'](); assert.equal(tracks[0].animations.length, 1);
  app.level('light'); assert.equal(tracks[0].animations[0].cancelled, true); assert.equal(tracks[0].animations[1].options.duration, 32000);
  app.document.documentElement.dataset.theme = 'day'; app.events['app-theme-change'](); assert.equal(app.document.documentElement.dataset.nightTopbar, 'off'); assert.equal(tracks[0].animations[1].cancelled, true);
});
test('touch glow releases on cancel, bursts have a cap and finish without leftover particles', async () => {
  const app = setup(); app.header.events.pointerdown({ target: app.button, isPrimary: true }); assert.equal(app.button.attributes['data-night-pressed'], 'true');
  app.events.pointercancel(); assert.equal(app.button.attributes['data-night-pressed'], undefined);
  app.click(); assert.equal(app.stars().length, 5); app.click(); app.click(); assert.equal(app.stars().length, 12);
  app.stars().forEach(star => star.animations[0].finish()); await new Promise(resolve => setImmediate(resolve)); assert.equal(app.stars().length, 0);
  app.level('light'); app.click({ detail: 0 }); assert.equal(app.stars().length, 3); assert.equal(app.stars()[0].style.left, '60px');
});
test('Off, reduced motion, editing, albums and hidden tabs cancel effects and ignore clicks', () => {
  for (const block of [app => app.level('off'), app => { app.motion.matches = true; app.motion.change(); }, app => app.editing(true), app => { app.document.documentElement.dataset.albumFocus = 'true'; app.events['app-album-focus-change'](); }, app => { app.document.hidden = true; app.events.visibilitychange(); }, app => app.windowEvents.blur()]) {
    const app = setup(); app.click(); const star = app.stars()[0]; block(app); app.click();
    assert.equal(app.stars().length, 0); assert.equal(star.animations[0].cancelled, true); assert.equal(app.document.documentElement.dataset.nightTopbar, 'off');
  }
});
test('theme-picker fields and disabled controls do not create bursts', () => {
  const app = setup(); app.button.disabled = true; app.click(); assert.equal(app.stars().length, 0);
  app.button.disabled = false; app.click({ target: { closest: () => null } }); assert.equal(app.stars().length, 0);
});
