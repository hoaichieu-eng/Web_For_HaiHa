const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function setup({ level = 'full', reduced = false, mobile = false, gated = false, withHero = false } = {}) {
  const animations = [], events = {}, winEvents = {}, frames = new Map(), timers = new Map();
  let id = 0, mutation, intersection;
  class Element {
    constructor(tag = 'div', className = '') {
      this.tag = tag; this.className = className; this.children = []; this.dataset = {}; this.attributes = {}; this.hidden = false;
      this.style = { setProperty(name, value) { this[name] = value; } };
      this.rect = { left: 100, top: 100, width: 200, height: 100 };
      this.classList = { add: (...names) => { this.className = [...new Set([...this.className.split(' '), ...names])].join(' ').trim(); },
        remove: (...names) => { this.className = this.className.split(' ').filter(name => !names.includes(name)).join(' '); },
        contains: name => this.className.split(' ').includes(name) };
    }
    get isConnected() { return this.root || Boolean(this.parentElement?.isConnected); }
    get offsetWidth() { return this.rect.width; }
    append(...children) { children.forEach(child => { child.parentElement = this; this.children.push(child); }); }
    remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(child => child !== this); this.parentElement = null; }
    setAttribute(name, value) { this.attributes[name] = value; if (name === 'class') this.className = value; }
    getAttribute(name) { return this.attributes[name] ?? null; }
    removeAttribute(name) { delete this.attributes[name]; }
    matches(selector) { return selector.split(',').some(raw => {
      const part = raw.trim();
      if (part.startsWith('.')) return this.classList.contains(part.slice(1));
      if (part.startsWith('[')) { const m = part.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/); return m && (m[2] === undefined ? m[1] in this.attributes : this.attributes[m[1]] === m[2]); }
      return part === this.tag;
    }); }
    closest(selector) { for (let node = this; node; node = node.parentElement) if (node.matches(selector)) return node; return null; }
    contains(child) { return child === this || this.children.some(node => node.contains(child)); }
    querySelectorAll(selector) { return this.children.flatMap(child => [child, ...child.querySelectorAll('*')]).filter(child => selector === '*' || child.matches(selector)); }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    getBoundingClientRect() { return { ...this.rect, right: this.rect.left + this.rect.width, bottom: this.rect.top + this.rect.height }; }
    setPointerCapture() {}
    releasePointerCapture() {}
    cloneNode(deep) {
      const clone = new Element(this.tag, this.className);
      clone.attributes = { ...this.attributes }; clone.dataset = { ...this.dataset }; clone.rect = { ...this.rect }; clone.textContent = this.textContent;
      if (deep) this.children.forEach(child => clone.append(child.cloneNode(true)));
      return clone;
    }
    animate(keyframes, options) {
      let finish, reject;
      const animation = { element: this, keyframes, options, finished: new Promise((yes, no) => { finish = yes; reject = no; }),
        finish, cancel() { this.cancelled = true; reject(Error('cancelled')); } };
      animations.push(animation); return animation;
    }
  }
  const root = new Element(); root.root = true;
  const body = new Element('body'); root.append(body);
  if (gated) body.classList.add('gate-open');
  const profiles = new Element('div', 'profile-grid'), card = new Element('article', 'profile-card'); profiles.append(card); body.append(profiles);
  const album = new Element('button', 'album-box'), button = new Element('button', 'button'), note = new Element('div', 'photo-note'); body.append(album, button, note);
  let hero, photo;
  if (withHero) {
    hero = new Element('section', 'hero'); photo = new Element('div', 'hero-photo');
    photo.append(new Element('img')); hero.append(photo); body.append(hero);
  }
  const timeline = new Element('div', 'timeline'), moment = new Element('article', 'moment'), paper = new Element('div', 'moment-card'), dot = new Element('span', 'moment-dot');
  timeline.rect.top = dot.rect.top = 1000; moment.append(paper, dot); timeline.append(moment); body.append(timeline);
  const bouquet = new Element('li', 'dream-bouquet'), svg = new Element('svg'), string = new Element('path'), balloon = new Element('button', 'dream-balloon');
  svg.setAttribute('viewBox', '0 0 420 530'); string.setAttribute('data-string-slot', '0'); string.setAttribute('d', 'M100 100 C150 175 210 440 210 515');
  balloon.dataset.dreamSlot = '0'; balloon.style.transform = 'rotate(-7deg)'; svg.append(string); bouquet.append(svg, balloon); body.append(bouquet);
  const motion = { matches: reduced, addEventListener(_, callback) { this.change = callback; } };
  const document = { documentElement: root, body, hidden: false,
    querySelector: selector => body.querySelector(selector), querySelectorAll: selector => body.querySelectorAll(selector),
    createElement: tag => new Element(tag), createElementNS: (_, tag) => new Element(tag),
    addEventListener(name, callback) { events[name] = callback; } };
  const window = { innerWidth: 1200, innerHeight: 800, appThemeEffects: { getLevel: () => level }, matchMedia: query => query.includes('reduce') ? motion : { matches: mobile },
    requestAnimationFrame(callback) { frames.set(++id, callback); return id; }, cancelAnimationFrame(key) { frames.delete(key); },
    setTimeout(callback) { timers.set(++id, callback); return id; }, clearTimeout(key) { timers.delete(key); },
    addEventListener(name, callback) { winEvents[name] = callback; } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/animations.js'), 'utf8'), {
    document, window, IntersectionObserver: class { constructor(callback) { intersection = callback; } observe() {} },
    MutationObserver: class { constructor(callback) { mutation = callback; } observe() {} },
  });
  return { api: window.appAnimations, animations, events, winEvents, root, body, card, album, button, note, timeline, dot, paper, profiles, balloon, string, frames, timers, motion, document, hero, photo,
    create: (tag, cls) => new Element(tag, cls),
    element: () => { const element = new Element(); body.append(element); return element; },
    frame(time = 0) { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback(time)); },
    mutate: () => mutation(), visible: () => intersection([{ isIntersecting: true }]),
    level(value) { level = value; events['app-effects-level-change'](); } };
}
const pointer = (target, x = 150, y = 150, pointerType = 'mouse') => ({ target, clientX: x, clientY: y, pointerType, pointerId: 1, isPrimary: true, button: 0, buttons: 1 });
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

test('ripple, magnet, spotlight and note tilt react without changing the existing transform', async () => {
  const app = setup();
  app.events.pointerdown(pointer(app.button));
  assert.ok(app.button.querySelector('.motion-ripple-surface'));
  app.events.pointermove(pointer(app.button, 180, 170)); app.frame();
  assert.notEqual(app.button.style.translate, '');
  app.events.pointermove(pointer(app.card)); app.frame();
  assert.equal(app.card.getAttribute('data-motion-lit'), 'true');
  assert.equal(app.button.style.translate, '');
  app.note.style.transform = 'rotate(-3deg)';
  app.events.pointermove(pointer(app.note, 190, 160)); app.frame();
  assert.ok(app.note.style.rotate);
  assert.equal(app.note.style.transform, 'rotate(-3deg)');
  app.animations.forEach(animation => animation.finish()); await flush();
  assert.equal(app.button.querySelector('.motion-ripple-surface'), null);
});

test('timeline progresses with scrolling and profile connectors wait for the gate and run once', () => {
  const app = setup({ gated: true }); app.visible();
  assert.equal(app.profiles.querySelector('svg'), null);
  app.body.classList.remove('gate-open'); app.mutate();
  assert.ok(app.profiles.querySelector('svg'));
  const count = app.animations.length; app.visible();
  assert.equal(app.animations.length, count);
  app.timeline.rect = { left: 100, top: 100, width: 400, height: 1000 }; app.dot.rect.top = 300;
  app.winEvents.scroll(); app.frame();
  assert.equal(app.timeline.style['--timeline-progress'], '.42'.replace(/^\./, '0.'));
  assert.ok(app.animations.some(animation => animation.element === app.dot));
});

test('FLIP animates survivors from their old position and skips hidden/new elements', () => {
  const app = setup(), row = app.element(), hidden = app.element(); hidden.hidden = true;
  const before = app.api.capture([row, hidden]);
  row.rect.top = 180;
  app.api.reflow(before, [row, hidden, app.element()]);
  assert.equal(app.animations.length, 1);
  assert.equal(app.animations[0].keyframes[0].translate, '0px -80px');
});

test('timeline progress keeps following scroll with effects Off and clamps at both ends', () => {
  const app = setup(); app.level('off'); const count = app.animations.length;
  app.timeline.rect = { left: 100, top: 100, width: 400, height: 1000 }; app.winEvents.scroll();
  assert.equal(app.timeline.style['--timeline-progress'], '0.42');
  app.timeline.rect.top = 900; app.winEvents.scroll(); assert.equal(app.timeline.style['--timeline-progress'], '0');
  app.timeline.rect.top = -1000; app.winEvents.scroll(); assert.equal(app.timeline.style['--timeline-progress'], '1');
  assert.equal(app.frames.size, 0); assert.equal(app.animations.length, count);
});

test('balloon drags bend the string, spring home and suppress only the resulting click', () => {
  const app = setup(), original = app.string.getAttribute('d');
  app.events.pointerdown(pointer(app.balloon));
  app.events.pointermove(pointer(app.balloon, 195, 165)); app.frame(0);
  assert.notEqual(app.balloon.style.translate, '');
  assert.notEqual(app.string.getAttribute('d'), original);
  assert.equal(app.balloon.style.transform, 'rotate(-7deg)');
  app.events.pointerup(pointer(app.balloon, 195, 165));
  let blocked = false;
  app.events.click({ target: app.balloon, preventDefault() { blocked = true; }, stopPropagation() {} });
  assert.ok(blocked);
  app.frame(0); app.frame(800);
  assert.equal(app.balloon.style.translate, ''); assert.equal(app.string.getAttribute('d'), original);
  blocked = false;
  app.events.pointerdown(pointer(app.balloon)); app.events.pointerup(pointer(app.balloon));
  app.events.click({ target: app.balloon, preventDefault() { blocked = true; }, stopPropagation() {} });
  assert.equal(blocked, false);
});

test('touch vertical gestures remain scrolling and editing disables drag, tilt and ripples', () => {
  const app = setup({ mobile: true });
  app.events.pointerdown(pointer(app.balloon, 150, 150, 'touch'));
  app.events.pointermove(pointer(app.balloon, 152, 200, 'touch')); app.frame();
  assert.equal(app.balloon.style.translate, '');
  app.body.classList.add('is-editing'); app.mutate();
  app.events.pointerdown(pointer(app.button)); app.events.pointermove(pointer(app.note)); app.frame();
  assert.equal(app.button.querySelector('.motion-ripple-surface'), null);
  assert.equal(app.note.style.rotate, undefined);
});

test('ink survives the edit-mode mutation, constellations and cloud openings clean up', async () => {
  const app = setup();
  app.body.classList.add('is-editing'); app.mutate();
  app.body.classList.remove('is-editing');
  app.api.savedText([app.button]); app.mutate();
  assert.ok(app.button.classList.contains('motion-ink'));
  for (const callback of [...app.timers.values()]) callback();
  assert.equal(app.button.classList.contains('motion-ink'), false);
  const container = app.element();
  app.api.constellation(container); app.api.dayOpening(container);
  assert.ok(container.querySelector('svg'));
  assert.ok(container.querySelector('.motion-day-opening'));
  app.animations.forEach(animation => animation.finish()); await flush();
  assert.equal(container.children.length, 0);
});

test('Off, reduced motion, album focus and hidden tabs stop and clean running effects', () => {
  for (const reason of ['off', 'reduced', 'album', 'hidden']) {
    const app = setup(); app.events.pointerdown(pointer(app.button));
    app.api.savedText([app.button]);
    if (reason === 'off') app.level('off');
    if (reason === 'reduced') { app.motion.matches = true; app.motion.change(); }
    if (reason === 'album') { app.root.dataset.albumFocus = 'true'; app.events['app-album-focus-change'](); }
    if (reason === 'hidden') { app.document.hidden = true; app.events.visibilitychange(); }
    assert.equal(app.root.dataset.enhancedMotion, 'off');
    assert.equal(app.button.querySelector('.motion-ripple-surface'), null);
    assert.equal(app.button.classList.contains('motion-ink'), false);
    assert.equal(app.frames.size, 0);
    assert.ok(app.animations.every(animation => animation.cancelled));
    const count = app.animations.length;
    app.api.constellation(app.body); app.events.pointerdown(pointer(app.button));
    assert.equal(app.animations.length, count);
  }
});

test('parallax combines with note tilt, wind runs once and editing resets depth', () => {
  const app = setup({ withHero: true });
  assert.ok(app.animations.some(animation => animation.options.delay === 0));
  const windCount = app.animations.length;
  app.hero.rect.top = -200; app.winEvents.scroll(); app.frame();
  assert.ok(parseFloat(app.photo.style['--parallax-y']) > 0);
  assert.ok(parseFloat(app.note.style['--parallax-y']) < 0);
  app.events.pointermove(pointer(app.note, 180, 170)); app.frame();
  assert.ok(app.note.style['--note-y']);
  assert.equal(app.animations.length, windCount);
  app.body.classList.add('is-editing'); app.mutate();
  assert.equal(app.photo.style['--parallax-y'], '0px');
  app.body.classList.remove('is-editing'); app.mutate();
  assert.equal(app.animations.length, windCount);
});

test('card entry draws one border trace and one reflection without modifying cover images', async () => {
  const app = setup();
  const cover = app.create('span', 'album-cover-stack'), image = app.create('img'); image.src = 'photo.jpg';
  cover.append(image); app.album.append(cover);
  app.events.pointerover({ ...pointer(app.album), relatedTarget: null });
  assert.ok(app.album.querySelector('.motion-frame-trace'));
  assert.ok(cover.querySelector('.motion-reflection-clip'));
  const count = app.animations.length;
  app.events.pointerover({ ...pointer(image), relatedTarget: cover });
  assert.equal(app.animations.length, count);
  assert.equal(image.src, 'photo.jpg');
  app.animations.forEach(animation => animation.finish()); await flush();
  assert.equal(app.album.querySelector('.motion-frame-trace'), null);
  assert.equal(cover.querySelector('.motion-reflection-clip'), null);
});

test('panels morph from the anchor and reopening cancels a stale close callback', async () => {
  const app = setup(), panel = app.element(), anchor = app.button;
  panel.rect = { left: 300, top: 200, width: 400, height: 300 };
  let closes = 0;
  app.api.panel(panel, anchor, true);
  const opening = app.animations.at(-1);
  assert.match(opening.keyframes[0].transform, /translate\(-300px, -200px\)/);
  opening.finish(); await flush();
  app.api.panel(panel, anchor, false, () => closes++);
  assert.equal(panel.inert, true);
  app.api.panel(panel, anchor, true);
  await flush();
  assert.equal(closes, 0);
  app.animations.at(-1).finish(); await flush();
  assert.equal(panel.inert, false);
  app.api.panel(panel, anchor, false, () => closes++);
  app.level('off'); await flush();
  assert.equal(closes, 1);
  assert.equal(panel.inert, false);
});

test('story thread draws from its source and is removed when motion stops', () => {
  const app = setup(), book = app.element();
  app.api.storyOpening(app.paper, book);
  assert.ok(book.querySelector('.motion-story-thread'));
  assert.ok(app.animations.some(animation => animation.keyframes.at(-1).strokeDashoffset === -1));
  app.level('off');
  assert.equal(book.querySelector('.motion-story-thread'), null);
});
