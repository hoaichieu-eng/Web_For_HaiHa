const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup({ level = 'full', reduced = false, blocked = false } = {}) {
  const animations = [], events = {}, classes = new Set(['gate-open']);
  let intersect, gates, tick;
  class Element {
    constructor(text = '') { this.textContent = text; this.attributes = {}; }
    set textContent(text) { this.text = text; this.children = []; }
    get textContent() { return this.text; }
    append(child) { this.children.push(child); }
    replaceChildren(...children) { this.children = children; }
    setAttribute(key, value) { this.attributes[key] = value; }
    getAttribute(key) { return this.attributes[key] ?? null; }
    removeAttribute(key) { delete this.attributes[key]; }
    animate(frames, options) {
      let finish, reject;
      const animation = { frames, options, finished: new Promise((yes, no) => { finish = yes; reject = no; }),
        finish() { finish(); }, cancel() { this.cancelled = true; reject(Error('cancelled')); } };
      animations.push(animation); return animation;
    }
  }
  const years = new Element('0'), days = new Element('0'), values = new Element();
  values.setAttribute('aria-live', 'polite');
  const motion = { matches: reduced, addEventListener(_, callback) { this.change = callback; } };
  const document = { hidden: false, body: { classList: { contains: name => classes.has(name) } },
    documentElement: { dataset: {} }, getElementById: id => id === 'years' ? years : days,
    querySelector: () => values, createElement: () => new Element(),
    addEventListener(name, callback) { events[name] = callback; } };
  const source = fs.readFileSync(path.join(__dirname, '../assets/js/script.js'), 'utf8');
  let now = '2026-11-10T12:00:00';
  class ClockDate extends Date { constructor(...args) { super(...(args.length ? args : [now])); } }
  const context = vm.createContext({ document, Date: ClockDate,
    localStorage: { getItem() { if (blocked) throw Error('blocked'); return level; } },
    window: { matchMedia: query => query.includes('reduce') ? motion : { matches: false }, setInterval(callback) { tick = callback; } },
    IntersectionObserver: class { constructor(callback) { intersect = callback; } observe() {} disconnect() {} },
    MutationObserver: class { constructor(callback) { gates = callback; } observe() {} disconnect() {} },
  });
  vm.runInContext(source.slice(source.indexOf('const startDate ='), source.indexOf('// ĐIỀU HƯỚNG:')), context);
  return { years, days, values, document, motion, events, animations,
    visible() { intersect([{ isIntersecting: true }]); },
    enter() { classes.clear(); gates(); },
    nextDay() { now = '2026-11-11T12:00:00'; tick(); } };
}

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

test('counter waits for welcome, rolls once, then restores exact values and live region', async () => {
  const app = setup();
  assert.equal(app.years.textContent, '3'); assert.equal(app.days.textContent, '297');
  app.visible(); assert.equal(app.animations.length, 0);
  app.enter(); assert.equal(app.animations.length, 4);
  assert.equal(app.values.getAttribute('aria-live'), 'off');
  assert.equal(app.days.children[0].textContent, '297');
  assert.equal(app.days.children[1].getAttribute('aria-hidden'), 'true');
  assert.equal(app.animations[0].options.duration, 1500);
  assert.equal(app.animations[0].frames[1].transform, 'translateY(-23em)');
  app.animations.forEach(animation => animation.finish()); await flush();
  assert.equal(app.days.textContent, '297'); assert.equal(app.days.children.length, 0);
  assert.equal(app.values.getAttribute('aria-live'), 'polite');
  app.visible(); assert.equal(app.animations.length, 4);
});

test('Light shortens reels; Off and reduced motion show final numbers immediately', async () => {
  for (const config of [{ level: 'light' }, { level: 'off' }, { reduced: true }, { blocked: true }]) {
    const app = setup(config); app.enter(); app.visible();
    if (config.level === 'off' || config.reduced) assert.equal(app.animations.length, 0);
    else {
      assert.equal(app.animations[0].options.duration, config.level === 'light' ? 700 : 1500);
      app.motion.matches = true; app.motion.change(); await flush();
      assert.ok(app.animations.every(animation => animation.cancelled));
    }
    assert.equal(app.days.textContent, '297');
    assert.equal(app.values.getAttribute('aria-live'), 'polite');
  }
});

test('turning effects off or updating the date cancels rolls without restoring a stale count', async () => {
  const app = setup(); app.enter(); app.visible();
  app.nextDay(); await flush();
  assert.equal(app.days.textContent, '298');
  assert.ok(app.animations.every(animation => animation.cancelled));
  const other = setup(); other.enter(); other.visible();
  other.document.documentElement.dataset.effectsLevel = 'off';
  other.events['app-effects-level-change'](); await flush();
  assert.equal(other.days.children.length, 0);
  assert.equal(other.values.getAttribute('aria-live'), 'polite');
});
