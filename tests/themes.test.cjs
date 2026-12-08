const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const script = read('assets/js/theme.js');
const colors = { rose: '#fbf5ef', sage: '#f5f7f1', lavender: '#f8f5fc', ocean: '#f2f8fb', caramel: '#faf4eb' };
Object.assign(colors, { spring: '#fff0f5', summer: '#fff2b3', autumn: '#fdf5e6', winter: '#f0f8ff',
  'birthday-me': '#fff9e6', 'birthday-her': '#fff9e6', anniversary: '#fbf1eb', tet: '#fff6e5', night: '#0d1428', day: '#ffffff' });

function setup(stored, blocked = false, now = '2026-11-06T05:00:00Z', overrideDate = '', savedMode = '') {
  let clock = now;
  class ClockDate extends Date { constructor(value) { super(value === undefined ? clock : value); } }
  const events = {}, writes = [];
  const inputs = Object.keys(colors).map(value => ({ value, checked: false, addEventListener(event, callback) { this[event] = callback; } }));
  const summary = { focused: false, focus() { this.focused = true; }, addEventListener(name, callback) { this[name] = callback; } };
  const picker = { open: true, querySelector: () => summary, querySelectorAll: () => inputs, contains: target => target === summary,
    addEventListener(event, callback) { this[event] = callback; } };
  const meta = {};
  const note = {}, anniversary = {};
  const auto = { attributes: {}, setAttribute(key, value) { this.attributes[key] = value; }, addEventListener(event, callback) { this[event] = callback; } };
  const autoDay = { attributes: {}, setAttribute(key, value) { this.attributes[key] = value; }, addEventListener(event, callback) { this[event] = callback; } };
  const doc = { documentElement: { dataset: {} }, querySelector: () => meta,
    getElementById: id => id === 'theme-picker' ? picker : id === 'theme-auto' ? auto : id === 'theme-auto-day-night' ? autoDay : id === 'theme-occasion-note' ? note : id === 'theme-anniversary-label' ? anniversary : null,
    dispatchEvent() {},
    addEventListener: (event, callback) => { events[event] = callback; } };
  const storage = { getItem(key) { if (blocked) throw Error('Storage blocked'); return key === 'site-theme' ? stored : key === 'site-theme-mode' ? savedMode : overrideDate; },
    setItem(key, value) { if (blocked) throw Error('Storage blocked'); writes.push([key, value]); } };
  let tick;
  const win = { setInterval(callback) { tick = callback; }, addEventListener() {} };
  const context = vm.createContext({ window: win, document: doc, localStorage: storage, Date: ClockDate,
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } } });
  vm.runInContext(read('assets/js/occasions.js'), context);
  vm.runInContext(script, context);
  return { doc, win, meta, events, inputs, picker, summary, writes, note, anniversary, auto, autoDay,
    setTime(value) { clock = value; },
    changeTime(value) { clock = value; tick(); } };
}

test('all saved palettes restore before DOMContentLoaded without rewriting preferences', () => {
  for (const [theme, background] of Object.entries(colors)) {
    const app = setup(theme);
    assert.equal(app.doc.documentElement.dataset.theme, theme);
    assert.equal(app.meta.content, background);
    assert.equal(app.writes.length, 0);
    app.events.DOMContentLoaded();
    assert.equal(app.inputs.filter(input => input.checked).length, 1);
    assert.equal(app.inputs.find(input => input.checked).value, theme);
  }
});

test('configured priorities select season, day/night or holiday while keeping a manual choice for today', () => {
  const app = setup('rose', false, '2026-06-22T05:00:00Z', '', 'day-night');
  const dates = app.win.appOccasions.dates;
  let priority = 'season'; app.win.appFeatureTools = { settings: () => ({ themePriority: priority }), dates: () => dates };
  app.events.DOMContentLoaded();
  app.changeTime('2026-06-22T05:00:00Z'); assert.equal(app.doc.documentElement.dataset.theme, 'summer');
  priority = 'holidays'; app.changeTime('2026-06-22T05:00:00Z'); assert.equal(app.doc.documentElement.dataset.theme, 'birthday-me');
  priority = 'day-night'; app.changeTime('2026-06-22T12:00:00Z'); assert.equal(app.doc.documentElement.dataset.theme, 'night');
  const spring = app.inputs.find(input => input.value === 'spring'); spring.checked = true; spring.change();
  priority = 'season'; app.changeTime('2026-06-22T12:00:00Z'); assert.equal(app.doc.documentElement.dataset.theme, 'spring');
});

test('automatic day/night restores before paint and switches at 06:00 and 18:00 Vietnam time', () => {
  const app = setup('winter', false, '2026-11-09T22:59:59Z', '', 'day-night');
  assert.equal(app.doc.documentElement.dataset.theme, 'night');
  app.events.DOMContentLoaded();
  assert.equal(app.autoDay.attributes['aria-pressed'], 'true');
  assert.equal(app.auto.attributes['aria-pressed'], 'false');
  app.changeTime('2026-11-09T23:00:00Z');
  assert.equal(app.doc.documentElement.dataset.theme, 'day');
  assert.equal(app.meta.content, colors.day);
  app.changeTime('2026-11-10T10:59:59Z');
  assert.equal(app.doc.documentElement.dataset.theme, 'day');
  app.doc.documentElement.dataset.effectsLevel = 'off';
  app.changeTime('2026-11-10T11:00:00Z');
  assert.equal(app.doc.documentElement.dataset.theme, 'night');
  assert.equal(app.doc.documentElement.dataset.animateTheme, 'false');
  app.setTime('2026-11-11T06:00:00+07:00');
  app.events.visibilitychange();
  assert.equal(app.doc.documentElement.dataset.theme, 'day');
  assert.equal(app.writes.length, 0);
  assert.match(app.note.textContent, /06:00/);
});

test('day/night scheduling is independent from seasonal auto and manual themes remain selectable', () => {
  const app = setup('winter', false, '2026-06-22T05:00:00Z');
  app.events.DOMContentLoaded();
  assert.equal(app.doc.documentElement.dataset.theme, 'birthday-me');
  app.autoDay.click();
  assert.equal(app.doc.documentElement.dataset.theme, 'day');
  assert.ok(app.writes.some(([key, value]) => key === 'site-theme-mode' && value === 'day-night'));
  assert.equal(app.writes.some(([key]) => key === 'site-theme'), false);
  app.changeTime('2026-06-22T12:00:00Z');
  assert.equal(app.doc.documentElement.dataset.theme, 'night');
  const spring = app.inputs.find(input => input.value === 'spring');
  spring.checked = true; spring.change();
  assert.equal(app.doc.documentElement.dataset.theme, 'spring');
  assert.equal(app.autoDay.attributes['aria-pressed'], 'false');
  app.changeTime('2026-06-22T23:00:00Z');
  assert.equal(app.doc.documentElement.dataset.theme, 'spring');
  app.auto.click();
  assert.equal(app.doc.documentElement.dataset.theme, 'summer');
  assert.equal(app.auto.attributes['aria-pressed'], 'true');
});

test('day/night scheduling still switches when preference storage is blocked', () => {
  const app = setup(null, true, '2026-11-10T05:00:00Z');
  app.events.DOMContentLoaded(); app.autoDay.click();
  assert.equal(app.doc.documentElement.dataset.theme, 'day');
  app.changeTime('2026-11-10T12:00:00Z');
  assert.equal(app.doc.documentElement.dataset.theme, 'night');
});

test('selecting a palette updates colors, persists preference and returns keyboard focus', () => {
  const app = setup('rose');
  app.events.DOMContentLoaded();
  for (const input of app.inputs) {
    input.checked = true;
    app.picker.open = true;
    input.change();
    assert.equal(app.doc.documentElement.dataset.theme, input.value);
    assert.equal(app.meta.content, colors[input.value]);
    assert.equal(app.writes.filter(([key]) => key === 'site-theme').at(-1)[1], input.value);
    assert.equal(app.picker.open, false);
    assert.equal(app.summary.focused, true);
  }
});

test('invalid or blocked saved preferences fall back safely and switching still works', () => {
  for (const value of [null, 'unknown', '__proto__']) {
    assert.equal(setup(value).doc.documentElement.dataset.theme, 'autumn');
  }
  const app = setup(null, true);
  app.events.DOMContentLoaded();
  app.inputs[1].checked = true;
  app.inputs[1].change();
  assert.equal(app.doc.documentElement.dataset.theme, 'sage');
});

test('outside click and Escape close the palette picker', () => {
  const app = setup('rose');
  app.events.DOMContentLoaded();
  app.events.click({ target: app.summary });
  assert.equal(app.picker.open, true);
  app.events.click({ target: {} });
  assert.equal(app.picker.open, false);
  app.picker.open = true;
  let prevented = false;
  app.picker.keydown({ key: 'Escape', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(app.picker.open, false);
  assert.equal(app.summary.focused, true);
});

test('palette morph waits for closing and reopening preserves a pending theme selection', () => {
  const app = setup('rose'), requests = [];
  app.win.appAnimations = { panel(element, anchor, opening, done) { requests.push({ opening, done }); } };
  app.events.DOMContentLoaded();
  const event = { preventDefault() {} };
  app.picker.open = false; app.summary.click(event);
  assert.equal(app.picker.open, true); assert.equal(requests.at(-1).opening, true);
  app.summary.click(event);
  assert.equal(app.picker.open, true); assert.equal(requests.at(-1).opening, false);
  app.summary.click(event);
  assert.equal(requests.at(-1).opening, true);
  const winter = app.inputs.find(input => input.value === 'winter');
  winter.checked = true; winter.change();
  assert.equal(app.doc.documentElement.dataset.theme, 'rose');
  const close = requests.at(-1);
  app.summary.click(event);
  assert.equal(app.doc.documentElement.dataset.theme, 'winter');
  assert.equal(app.picker.open, true);
  close.done();
  assert.equal(app.picker.open, true);
});

function enableWipe(app, level = 'full', reduced = false) {
  const transitions = [], animations = [];
  app.doc.documentElement.dataset.effectsLevel = level;
  app.win.innerWidth = 1200; app.win.innerHeight = 800;
  app.win.matchMedia = () => ({ matches: reduced, addEventListener() {} });
  app.doc.documentElement.animate = (frames, options) => { animations.push({ frames, options }); };
  app.doc.startViewTransition = update => {
    let ready, finish;
    const transition = { ready: new Promise(resolve => { ready = resolve; }),
      finished: new Promise(resolve => { finish = resolve; }), readyNow: () => ready(),
      finish: () => finish(), skipTransition() { this.skipped = true; ready(); finish(); } };
    update(); transitions.push(transition); return transition;
  };
  return { transitions, animations };
}

test('theme wipe expands from the selected button and cleans up without changing persistence', async () => {
  const app = setup('spring');
  const wipe = enableWipe(app);
  app.events.DOMContentLoaded();
  const winter = app.inputs.find(input => input.value === 'winter');
  winter.getBoundingClientRect = () => ({ left: 900, top: 100, width: 40, height: 40 });
  winter.checked = true; winter.change();
  assert.equal(app.doc.documentElement.dataset.theme, 'winter');
  assert.equal(app.doc.documentElement.dataset.animateTheme, 'false');
  assert.equal(app.picker.open, false);
  wipe.transitions[0].readyNow(); await Promise.resolve();
  const animation = wipe.animations[0];
  assert.equal(animation.frames.clipPath[0], 'circle(0px at 920px 120px)');
  assert.ok(Number(animation.frames.clipPath[1].match(/circle\(([^p]+)/)[1]) >= Math.hypot(920, 680));
  assert.equal(animation.options.pseudoElement, '::view-transition-new(root)');
  assert.equal(animation.options.duration, 1200);
  wipe.transitions[0].finish();
  for (let i = 0; i < 5; i++) await Promise.resolve();
  assert.equal(app.doc.documentElement.dataset.themeWipe, 'false');
  assert.equal(app.writes.find(([key]) => key === 'site-theme')[1], 'winter');
});

test('rapid theme changes skip stale wipes; Light is shorter and Off/reduced motion bypass them', async () => {
  const app = setup('spring');
  const wipe = enableWipe(app, 'light');
  app.events.DOMContentLoaded();
  app.inputs[1].checked = true; app.inputs[1].change();
  app.inputs[2].checked = true; app.inputs[2].change();
  wipe.transitions[1].readyNow();
  for (let i = 0; i < 5; i++) await Promise.resolve();
  assert.ok(wipe.transitions[0].skipped);
  assert.equal(wipe.animations.length, 1);
  assert.equal(wipe.animations[0].options.duration, 450);
  assert.equal(app.doc.documentElement.dataset.themeWipe, 'true');
  app.doc.documentElement.dataset.effectsLevel = 'off';
  app.events['app-effects-level-change']();
  assert.ok(wipe.transitions[1].skipped);
  app.inputs[3].checked = true; app.inputs[3].change();
  assert.equal(wipe.transitions.length, 2);
  assert.equal(app.doc.documentElement.dataset.animateTheme, 'false');
  const reduced = setup('spring');
  const other = enableWipe(reduced, 'full', true);
  reduced.events.DOMContentLoaded();
  reduced.inputs[1].checked = true; reduced.inputs[1].change();
  assert.equal(other.transitions.length, 0);
  assert.equal(reduced.doc.documentElement.dataset.theme, 'sage');
});

test('each palette resolves color roles for page, story, album and wheel without cycles', () => {
  const css = read('assets/css/themes.css');
  const parse = block => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(match => [match[1], match[2].trim()]));
  const original = parse(read('assets/css/style.css').match(/:root\s*\{([^}]+)\}/)[1]);
  const defaults = parse(css.match(/:root\s*\{([^}]+)\}/)[1]);
  const shared = parse(css.match(/:root\[data-theme\]:not\(\[data-theme="rose"\]\)\s*\{([^}]+)\}/)[1]);
  for (const [theme, background] of Object.entries(colors)) {
    const specific = theme === 'rose' ? {} : Object.assign({}, ...[...css.matchAll(new RegExp(':root\\[data-theme="' + theme + '"\\]\\s*\\{([^}]+)\\}', 'g'))].map(match => parse(match[1])));
    const variables = { ...original, ...defaults, ...specific, ...(theme === 'rose' ? {} : shared) };
    function resolve(name, chain = []) {
      assert.ok(!chain.includes(name), 'Cyclic color variable: ' + name);
      assert.ok(variables[name], 'Missing color variable: ' + name);
      return variables[name].replace(/var\((--[\w-]+)\)/g, (_, next) => resolve(next, [...chain, name]));
    }
    assert.equal(resolve('--paper'), background);
    for (const name of ['--ink', '--muted', '--rose', '--rose-dark', '--section', '--book-page', '--book-photo', '--stage-start', '--stage-end', '--dialog-mid', '--counter-surface', '--closing-text', '--wheel-1', '--wheel-6']) {
      assert.match(resolve(name), /^#[0-9a-f]{6}$/);
    }
  }
});

test('theme script loads before styles and radio controls have unique valid options', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('src="assets/js/theme.js"') < html.indexOf('href="assets/css/style.css"'));
  assert.ok(html.indexOf('src="assets/js/occasions.js"') < html.indexOf('src="assets/js/theme.js"'));
  assert.deepEqual([...html.matchAll(/name="site-theme" value="([^"]+)"/g)].map(match => match[1]),
    ['spring', 'summer', 'autumn', 'winter', 'day', 'night', 'birthday-me', 'birthday-her', 'anniversary', 'tet']);
  assert.equal((html.match(/class="season-selector (?:day-night|occasion)-selector"/g) || []).length, 2);
  assert.ok(html.includes('id="theme-auto"'));
  assert.equal((html.match(/class="season-choice"/g) || []).length, 4);
  assert.ok(!html.includes('Màu sắc · Ngày thường'));
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
});

test('special dates override the saved palette without overwriting it, then restore it after midnight', () => {
  const app = setup('sage', false, '2026-06-21T17:00:00Z');
  assert.equal(app.doc.documentElement.dataset.theme, 'birthday-me');
  assert.equal(app.writes.length, 0);
  app.events.DOMContentLoaded();
  app.changeTime('2026-06-22T17:00:00Z');
  assert.equal(app.doc.documentElement.dataset.theme, 'sage');
});

test('manual choice overrides an automatic occasion for today, including reload, and future dates still work', () => {
  const app = setup('sage', false, '2026-03-07T05:00:00Z');
  app.events.DOMContentLoaded();
  assert.equal(app.doc.documentElement.dataset.theme, 'birthday-her');
  app.inputs[3].checked = true;
  app.inputs[3].change();
  assert.equal(app.doc.documentElement.dataset.theme, 'ocean');
  const reload = setup('ocean', false, '2026-03-07T08:00:00Z', '2026-03-07');
  assert.equal(reload.doc.documentElement.dataset.theme, 'ocean');
  app.changeTime('2026-06-22T05:00:00Z');
  assert.equal(app.doc.documentElement.dataset.theme, 'birthday-me');
});

test('anniversary label includes the actual anniversary count and all themes have matching effects', () => {
  const app = setup('rose', false, '2027-01-17T05:00:00Z');
  app.events.DOMContentLoaded();
  assert.equal(app.doc.documentElement.dataset.theme, 'anniversary');
  assert.match(app.anniversary.textContent, /4 năm/);
  for (const input of app.inputs) {
    input.checked = true; input.change();
    assert.ok(app.doc.documentElement.dataset.effect);
  }
});

test('auto season changes at Vietnam month boundaries while manual choice persists until Auto is selected', () => {
  const app = setup(null, false, '2026-02-28T16:59:59Z');
  app.events.DOMContentLoaded();
  assert.equal(app.doc.documentElement.dataset.theme, 'winter');
  assert.equal(app.auto.attributes['aria-pressed'], 'true');
  app.changeTime('2026-02-28T17:00:00Z');
  assert.equal(app.doc.documentElement.dataset.theme, 'spring');
  const autumn = app.inputs.find(input => input.value === 'autumn');
  autumn.checked = true; autumn.change();
  app.changeTime('2026-05-31T17:00:00Z');
  assert.equal(app.doc.documentElement.dataset.theme, 'autumn');
  assert.equal(app.auto.attributes['aria-pressed'], 'false');
  app.auto.click();
  assert.equal(app.doc.documentElement.dataset.theme, 'summer');
  assert.equal(app.auto.attributes['aria-pressed'], 'true');
});

test('auto mode survives reload and special dates override the season, then return to the current season', () => {
  const app = setup('spring', false, '2026-06-22T05:00:00Z', '', 'auto');
  app.events.DOMContentLoaded();
  assert.equal(app.doc.documentElement.dataset.theme, 'birthday-me');
  app.changeTime('2026-06-23T05:00:00Z');
  assert.equal(app.doc.documentElement.dataset.theme, 'summer');
  app.changeTime('2026-12-01T05:00:00Z');
  assert.equal(app.doc.documentElement.dataset.theme, 'winter');
});

test('visual theme and completion symbols follow all seasons and both birthdays', () => {
  const app = setup('spring'); app.events.DOMContentLoaded();
  const expected = { spring: '🌸', summer: '✈️', autumn: '🍂', winter: '⛄', 'birthday-me': '🎁', 'birthday-her': '🎁' };
  for (const [theme, symbol] of Object.entries(expected)) {
    const input = app.inputs.find(item => item.value === theme); input.checked = true; input.change();
    assert.equal(app.doc.documentElement.dataset.uiTheme, theme.startsWith('birthday-') ? 'birthday' : theme);
    assert.equal(app.doc.documentElement.dataset.uiDecorated, 'true');
    assert.equal(app.doc.documentElement.dataset.completionSymbol, symbol);
  }
});
