const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup(reduced = false, narrow = false, animated = false, saved = null) {
  const animations = [];
  class Element {
    constructor() { this.children = []; this.dataset = {}; this.events = {}; this.style = { setProperty(key, value) { this[key] = value; } }; }
    get childElementCount() { return this.children.length; }
    setAttribute() {}
    addEventListener(event, callback) { this.events[event] = callback; }
    append(child) { this.children.push(child); child.parent = this; }
    replaceChildren() { this.children = []; }
    remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); }
  }
  if (animated) Element.prototype.animate = function (frames, options) {
    let resolve, reject;
    const animation = { frames, options, finished: new Promise((yes, no) => { resolve = yes; reject = no; }),
      finish() { resolve(); }, cancel() { reject(Error('cancelled')); } };
    animations.push(animation);
    return animation;
  };
  const body = new Element(), events = {}, eventOptions = {}, timers = new Map(), timeouts = new Map();
  const motion = { matches: reduced, addEventListener(_, callback) { this.change = callback; } };
  const mobile = { matches: narrow, addEventListener(_, callback) { this.change = callback; } };
  let id = 0;
  const inputs = ['off', 'light', 'full'].map(value => Object.assign(new Element(), { value }));
  const writes = [], note = {};
  const document = { body, hidden: false, documentElement: { dataset: { effect: 'hearts' } },
    querySelectorAll: () => inputs, getElementById: () => note,
    dispatchEvent(event) { events[event.type]?.(event); },
    createElement: () => new Element(), addEventListener: (name, callback, options) => { events[name] = callback; eventOptions[name] = options; } };
  const runtime = {
    document, CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    localStorage: { getItem: () => saved, setItem: (...args) => writes.push(args) },
    window: { matchMedia: query => query.includes('reduce') ? motion : mobile,
      getComputedStyle: element => ({ backgroundColor: element.backgroundColor || 'rgba(0, 0, 0, 0)', backgroundImage: element.backgroundImage || 'none' }),
      setInterval(callback, delay) { timers.set(++id, { callback, delay }); return id; },
      setTimeout(callback, delay) { timeouts.set(++id, { callback, delay }); return id; },
      clearTimeout(key) { timeouts.delete(key); },
      clearInterval(key) { timers.delete(key); } },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/effects.js'), 'utf8'), runtime);
  return { document, layer: body.children[0], events, eventOptions, timers, motion, mobile, animations, timeouts, inputs, writes, note, api: runtime.window.appThemeEffects };
}

test('changing themes removes old particles and keeps exactly one timer and effect layer', () => {
  const app = setup();
  assert.equal(app.document.body.children.length, 1);
  const old = app.layer.children[0];
  app.document.documentElement.dataset.effect = 'leaves';
  app.events['app-theme-change']();
  assert.equal(app.layer.children.includes(old), false);
  assert.match(app.layer.children[0].className, /particle-leaf/);
  assert.equal(app.timers.size, 1);
  app.layer.children[0].events.animationend();
  assert.equal(app.layer.childElementCount, 0);
});

test('reduced motion and background tabs clear particles and stop their timers', () => {
  const app = setup(true);
  assert.equal(app.timers.size, 0);
  assert.equal(app.layer.childElementCount, 0);
  app.motion.matches = false; app.motion.change();
  assert.equal(app.timers.size, 1);
  app.document.hidden = true; app.events.visibilitychange();
  assert.equal(app.layer.childElementCount, 0);
  assert.equal(app.timers.size, 0);
  app.document.hidden = false; app.events.visibilitychange();
  assert.equal(app.timers.size, 1);
});

test('mobile limits particle count and uses a slower spawn interval', () => {
  const app = setup(false, true);
  const timer = [...app.timers.values()][0];
  assert.equal(timer.delay, 2600);
  for (let i = 0; i < 100; i++) timer.callback();
  assert.equal(app.layer.childElementCount, 4);
  app.mobile.matches = false; app.mobile.change();
  assert.equal([...app.timers.values()][0].delay, 2200);
});

const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

test('effect preferences persist separately from theme and Off stops all emissions', () => {
  const app = setup(false, false, false, 'off');
  assert.equal(app.api.getLevel(), 'off');
  assert.equal(app.inputs[0].checked, true);
  assert.equal(app.timers.size, 0);
  app.api.celebrate('anniversary');
  assert.equal(app.document.body.children.length, 1);
  app.inputs[1].checked = true; app.inputs[1].events.change();
  assert.equal(app.api.getLevel(), 'light');
  assert.deepEqual(app.writes, [['site-effects-level', 'light']]);
  assert.equal(app.document.documentElement.dataset.effect, 'hearts');
  assert.equal(app.timers.size, 1);
  app.api.setLevel('invalid');
  assert.equal(app.api.getLevel(), 'light');
  app.api.setLevel('off');
  assert.equal(app.layer.childElementCount, 0);
  assert.equal(app.timers.size, 0);
});

test('album focus pauses particles and celebrations then restores the saved level', async () => {
  const app = setup(false, false, true, 'light');
  app.events['app-theme-change']();
  app.document.documentElement.dataset.albumFocus = 'true';
  app.events['app-album-focus-change'](); await flush();
  app.api.celebrate('anniversary');
  assert.equal(app.layer.childElementCount, 0);
  assert.equal(app.timers.size, 0);
  assert.equal(app.document.body.children.length, 1);
  app.document.documentElement.dataset.albumFocus = 'false';
  app.events['app-album-focus-change']();
  assert.equal(app.api.getLevel(), 'light');
  assert.equal([...app.timers.values()][0].delay, 2200);
  assert.equal(app.writes.length, 0);
  app.motion.matches = true; app.motion.change();
  assert.equal(app.api.getLevel(), 'light');
  assert.equal(app.timers.size, 0);
});

test('old effects fade out before the new scene fades in, totaling one second', async () => {
  const app = setup(false, false, true);
  const old = app.layer.children[0];
  app.document.documentElement.dataset.effect = 'leaves';
  app.events['app-theme-change']();
  assert.equal(app.timers.size, 0);
  assert.ok(app.layer.children.includes(old));
  assert.equal(app.animations[0].options.duration, 400);
  app.animations[0].finish(); await flush();
  assert.equal(app.layer.children.includes(old), false);
  assert.match(app.layer.children[0].className, /particle-leaf/);
  assert.equal(app.animations[1].options.duration, 600);
  assert.equal(app.timers.size, 1);
  app.animations[1].finish(); await flush();
});

test('rapid season changes and reduced-motion changes cancel stale transitions without duplicate timers', async () => {
  const app = setup(false, false, true);
  app.document.documentElement.dataset.effect = 'leaves'; app.events['app-theme-change']();
  app.document.documentElement.dataset.effect = 'snow'; app.events['app-theme-change']();
  app.animations[1].finish(); await flush();
  assert.equal(app.layer.dataset.effect, 'snow');
  assert.match(app.layer.children[0].className, /particle-snow/);
  assert.equal(app.timers.size, 1);
  app.motion.matches = true; app.motion.change(); await flush();
  assert.equal(app.layer.childElementCount, 0);
  assert.equal(app.timers.size, 0);
});

test('anniversary opening includes many hearts, lasts four seconds and cleans up', () => {
  const app = setup();
  app.api.celebrate('anniversary');
  const burst = app.document.body.children[1];
  assert.ok(burst.children.filter(child => child.className.includes('celebration-heart')).length >= 100);
  assert.equal([...app.timeouts.values()][0].delay, 4000);
  [...app.timeouts.values()][0].callback();
  assert.equal(app.document.body.children.length, 1);
  assert.equal(app.timeouts.size, 0);
});

test('mobile celebration is smaller, changing theme cancels it, and reduced motion skips it', () => {
  const app = setup(false, true);
  app.api.celebrate('anniversary');
  assert.ok(app.document.body.children[1].children.length < 100);
  app.events['app-theme-change']();
  assert.equal(app.document.body.children.length, 1);
  assert.equal(app.timeouts.size, 0);
  app.motion.matches = true; app.motion.change();
  app.api.celebrate('anniversary');
  assert.equal(app.document.body.children.length, 1);
  assert.equal(app.timeouts.size, 0);
});

test('Tet periodically adds corner fireworks, and birthday particles include rising balloons', () => {
  const app = setup();
  app.document.documentElement.dataset.effect = 'tet'; app.events['app-theme-change']();
  for (let i = 0; i < 7; i++) [...app.timers.values()][0].callback();
  assert.ok(app.layer.children.some(child => child.className === 'holiday-firework'));
  app.document.documentElement.dataset.effect = 'birthday-me'; app.events['app-theme-change']();
  for (let i = 0; i < 16; i++) [...app.timers.values()][0].callback();
  assert.ok(app.layer.children.some(child => child.className.includes('particle-balloon')));
});

const pointer = (x, timeStamp, pointerType = 'mouse', pointerId = 1) => ({ clientX: x, clientY: 80, timeStamp, pointerType, pointerId, isPrimary: true });
const cursorTrail = app => app.document.body.children.find(child => child.className === 'love-cursor-trail');

test('each theme has a distinct cursor motif and ordinary palettes use dust instead of hearts', () => {
  const motifs = { spring: ['petal', 'dust'], summer: ['sunray', 'spark'], autumn: ['leaf', 'leaf'], winter: ['snow', 'snow'],
    day: ['spark', 'dust'], 'birthday-me': ['confetti', 'party-star'], 'birthday-her': ['confetti', 'party-star'],
    tet: ['flower', 'petal'], anniversary: ['ring', 'spark'] };
  for (const [theme, shapes] of Object.entries(motifs)) {
    const app = setup();
    app.document.documentElement.dataset.theme = theme;
    app.events.pointermove(pointer(100, 0));
    const particles = cursorTrail(app).children;
    assert.equal(particles[0].className, `love-trail-particle love-trail-${shapes[0]}`);
    assert.equal(particles[1].className, `love-trail-particle love-trail-${shapes[1]}`);
    assert.ok(particles.every(particle => particle.textContent !== '♥'));
  }
  for (const theme of ['rose', 'sage', 'lavender', 'ocean', 'caramel', 'unknown', '__proto__']) {
    const app = setup(); app.document.documentElement.dataset.theme = theme;
    app.events.pointermove(pointer(100, 0));
    assert.ok(cursorTrail(app).children.every(particle => particle.className.endsWith('love-trail-dust')));
  }
});

test('seasonal palettes choose stronger contrast against light and dark surfaces', () => {
  for (const theme of ['spring', 'summer', 'autumn', 'winter', 'day', 'birthday-me', 'birthday-her', 'tet', 'anniversary']) {
    const colors = [];
    for (const backgroundColor of ['rgb(255, 255, 255)', 'rgb(15, 20, 35)']) {
      const app = setup(); app.document.documentElement.dataset.theme = theme;
      app.events.pointermove({ ...pointer(100, 0), target: { backgroundColor } });
      colors.push(cursorTrail(app).children[0].style['--trail-color']);
    }
    assert.notEqual(colors[0], colors[1], theme);
  }
  const party = setup(); party.document.documentElement.dataset.theme = 'birthday-me';
  party.events.pointermove(pointer(100, 0));
  assert.equal(new Set(cursorTrail(party).children.map(particle => particle.style['--trail-color'])).size, 3);
});

test('Night uses glowing stars for mouse and touch trails; changing to Summer switches to sunshine', () => {
  const app = setup();
  app.document.documentElement.dataset.theme = 'night';
  app.document.documentElement.dataset.effect = 'stars'; app.events['app-theme-change']();
  app.events.pointermove(pointer(100, 0));
  assert.equal(cursorTrail(app).childElementCount, 3);
  assert.ok(cursorTrail(app).children.every(particle => particle.className.includes('love-trail-star') && particle.textContent === '✦'));
  assert.ok(cursorTrail(app).children.every(particle => ['#f8fcff', '#b9e2ff'].includes(particle.style['--trail-color'])));
  assert.ok(cursorTrail(app).children.every(particle => particle.style['--trail-halo'] === '#205ca0'));
  app.document.documentElement.dataset.theme = 'summer';
  app.events['app-theme-change']();
  assert.equal(cursorTrail(app), undefined);
  app.events.pointermove(pointer(200, 80));
  assert.ok(cursorTrail(app).children.some(particle => particle.className.includes('love-trail-sunray')));
  const touch = setup(false, true);
  touch.document.documentElement.dataset.theme = 'night';
  touch.events.pointerdown(pointer(100, 0, 'touch'));
  assert.ok(cursorTrail(touch).children.every(particle => particle.className.includes('love-trail-star')));
  touch.api.setLevel('off');
  assert.equal(cursorTrail(touch), undefined);
});

test('night delegates the starfield without spawning undefined falling particles or an idle timer', () => {
  const app = setup();
  app.document.documentElement.dataset.effect = 'stars';
  app.events['app-theme-change']();
  assert.equal(app.layer.childElementCount, 0);
  assert.equal(app.timers.size, 0);
  app.events.pointermove(pointer(100, 0));
  assert.equal(cursorTrail(app).childElementCount, 3);
  app.document.documentElement.dataset.effect = 'leaves';
  app.events['app-theme-change']();
  assert.equal(app.timers.size, 1);
  assert.match(app.layer.children[0].className, /particle-leaf/);
});

test('trail colors contrast with the actual surface, including transparent children and dark gradients', () => {
  for (const [target, expected, halo] of [
    [{ backgroundColor: 'rgb(255, 242, 179)' }, '#b01464', '#ffffff'],
    [{ backgroundColor: 'rgb(38, 24, 41)' }, '#ff91cf', '#3b164f'],
    [{ parentElement: { backgroundColor: 'rgb(38, 24, 41)' } }, '#ff91cf', '#3b164f'],
    [{ backgroundColor: 'rgba(255, 255, 255, 0.05)', parentElement: { backgroundColor: 'rgb(38, 24, 41)' } }, '#ff91cf', '#3b164f'],
    [{ backgroundImage: 'linear-gradient(rgb(38, 24, 41), rgb(100, 30, 60))', backgroundColor: 'rgb(255, 255, 255)' }, '#ff91cf', '#3b164f'],
  ]) {
    const app = setup();
    app.document.documentElement.dataset.theme = 'sage';
    app.events.pointermove({ ...pointer(100, 0), target });
    const heart = cursorTrail(app).children[0];
    assert.equal(heart.style['--trail-color'], expected);
    assert.equal(heart.style['--trail-halo'], halo);
    assert.equal(heart.style['--trail-duration'], '1200ms');
    assert.ok(Math.abs(parseFloat(heart.style['--trail-x'])) <= 6);
    assert.ok(parseFloat(heart.style['--trail-rise']) <= 28);
    assert.equal([...app.timeouts.values()][0].delay, 1300);
  }
  const light = setup(false, false, false, 'light');
  light.events.pointermove(pointer(100, 0));
  assert.equal(cursorTrail(light).children[0].style['--trail-duration'], '900ms');
});

test('cursor trail follows viewport coordinates, throttles movement, caps particles and cleans up', () => {
  const app = setup();
  assert.equal(cursorTrail(app), undefined);
  app.events.pointermove(pointer(100, 0));
  const trail = cursorTrail(app);
  assert.equal(trail.childElementCount, 3);
  assert.equal(trail.children[0].style.left, '100px');
  assert.equal(trail.children[0].style.top, '80px');
  assert.ok(trail.children.every(child => child.textContent !== '♥' && !child.className.includes('heart')));
  assert.ok(trail.children.some(child => child.className.includes('dust')));
  app.events.pointermove(pointer(150, 5));
  assert.equal(trail.childElementCount, 3);
  for (let i = 1; i < 100; i++) app.events.pointermove(pointer(100 + i * 10, i * 40));
  assert.equal(trail.childElementCount, 36);
  assert.equal(app.timeouts.size, 36);
  trail.children[0].events.animationend();
  assert.equal(trail.childElementCount, 35);
  for (const timeout of [...app.timeouts.values()]) timeout.callback();
  assert.equal(app.timeouts.size, 0);
  assert.equal(cursorTrail(app), undefined);
});

test('touch trail starts only on primary contact and passive listeners preserve scrolling', () => {
  const app = setup(false, true);
  app.events.pointermove(pointer(100, 0, 'touch'));
  assert.equal(cursorTrail(app), undefined);
  app.events.pointerdown({ ...pointer(100, 10, 'touch'), isPrimary: false });
  assert.equal(cursorTrail(app), undefined);
  app.events.pointerdown(pointer(100, 20, 'touch'));
  assert.equal(cursorTrail(app).childElementCount, 1);
  app.events.pointermove(pointer(150, 100, 'touch', 2));
  assert.equal(cursorTrail(app).childElementCount, 1);
  app.events.pointermove(pointer(150, 110, 'touch'));
  assert.equal(cursorTrail(app).childElementCount, 2);
  app.events.pointerup(pointer(150, 120, 'touch'));
  app.events.pointermove(pointer(200, 200, 'touch'));
  assert.equal(cursorTrail(app).childElementCount, 2);
  assert.equal(app.eventOptions.pointerdown.passive, true);
  assert.equal(app.eventOptions.pointermove.passive, true);
  app.events.pointercancel();
  assert.equal(cursorTrail(app), undefined);
  assert.equal(app.timeouts.size, 0);
});

test('Light limits trails and theme changes, focus, Off, hidden tabs and reduced motion clear them', () => {
  const app = setup(false, false, false, 'light');
  for (let i = 0; i < 40; i++) app.events.pointermove(pointer(100 + i * 10, i * 80));
  assert.equal(cursorTrail(app).childElementCount, 12);
  app.events['app-theme-change']();
  assert.equal(cursorTrail(app), undefined);
  assert.equal(app.timeouts.size, 0);
  app.events.pointermove(pointer(100, 4000));
  app.document.documentElement.dataset.albumFocus = 'true';
  app.events['app-album-focus-change']();
  app.events.pointermove(pointer(200, 4100));
  assert.equal(cursorTrail(app), undefined);
  app.document.documentElement.dataset.albumFocus = 'false'; app.events['app-album-focus-change']();
  app.events.pointermove(pointer(100, 4200));
  app.api.setLevel('off'); app.events.pointermove(pointer(200, 4300));
  assert.equal(cursorTrail(app), undefined);
  app.api.setLevel('full'); app.events.pointermove(pointer(100, 4400));
  app.document.hidden = true; app.events.visibilitychange();
  app.events.pointermove(pointer(200, 4500));
  assert.equal(cursorTrail(app), undefined);
  app.document.hidden = false; app.events.visibilitychange();
  app.events.pointermove(pointer(100, 4600));
  app.motion.matches = true; app.motion.change();
  app.events.pointermove(pointer(200, 4700));
  assert.equal(cursorTrail(app), undefined);
  assert.equal(app.timeouts.size, 0);
});
