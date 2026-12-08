const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup(theme, options = {}) {
  const elements = new Map(), events = {}, calls = [];
  class Element {
    constructor() { this.hidden = false; this.textContent = ''; this.value = ''; this.disabled = false; this.attributes = {}; this.events = {}; this.classes = new Set();
      this.classList = { add: value => this.classes.add(value), remove: value => this.classes.delete(value), contains: value => this.classes.has(value),
        toggle: (value, enabled) => enabled ? this.classes.add(value) : this.classes.delete(value) }; }
    setAttribute(key, value) { this.attributes[key] = value; }
    addEventListener(key, callback) { this.events[key] = callback; }
    setCustomValidity(value) { this.invalid = value; }
    reportValidity() { return !get('tet-wish-input').invalid; }
  }
  const get = id => { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); };
  const body = new Element();
  if (options.blocked) { body.classes.add('gate-open'); body.classes.add('auth-open'); }
  const state = { dateKey: '2026-01-17', year: 2026, occasion: theme, anniversaryYears: 3, relationshipYears: 3, relationshipDays: 1096, ...options.state };
  const document = { body, hidden: false, documentElement: { dataset: { theme } }, getElementById: get,
    querySelector: () => get('counter-band'), addEventListener: (key, callback) => { events[key] = callback; } };
  const session = options.session || new Map();
  let observe, tick;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/celebrations.js'), 'utf8'), {
    document, sessionStorage: { getItem: key => session.get(key), setItem: (key, value) => session.set(key, value) },
    MutationObserver: class { constructor(callback) { observe = callback; } observe() {} },
    window: { appOccasions: { getState: () => state }, appThemeEffects: { celebrate: type => calls.push(type), cancelCelebration() {} },
      setInterval(callback) { tick = callback; }, addEventListener() {} },
  });
  return { get, body, document, state, events, calls, session, observe: () => observe(), tick: () => tick() };
}

test('opening celebration waits for login and welcome, then runs once per date and session', () => {
  const app = setup('anniversary', { blocked: true });
  assert.equal(app.calls.length, 0);
  app.body.classes.delete('auth-open'); app.observe();
  assert.equal(app.calls.length, 0);
  app.body.classes.delete('gate-open'); app.observe();
  assert.deepEqual(app.calls, ['anniversary']);
  assert.match(app.get('anniversary-counter-message').textContent, /1\.096 ngày/);
  assert.match(app.get('occasion-title').textContent, /3 năm/);
  app.tick(); app.events['app-theme-change']();
  assert.equal(app.calls.length, 1);
  const reload = setup('anniversary', { session: app.session });
  assert.equal(reload.calls.length, 0);
});

test('birthday cake turns off candles once, announces the correct name and resets for the other birthday', () => {
  const app = setup('birthday-me');
  assert.match(app.get('occasion-title').textContent, /Chiều/);
  const button = app.get('blow-candles');
  button.events.click();
  assert.equal(button.disabled, true);
  assert.ok(app.get('birthday-cake').classes.has('candles-out'));
  assert.match(app.get('birthday-wish').textContent, /Chiều/);
  app.document.documentElement.dataset.theme = 'birthday-her';
  app.events['app-theme-change']();
  assert.equal(button.disabled, false);
  assert.match(app.get('occasion-title').textContent, /Hải Hà/);
  assert.equal(app.get('birthday-cake').classes.has('candles-out'), false);
});

test('manual preview shows occasion UI without automatically replaying opening fireworks', () => {
  const app = setup('anniversary', { state: { occasion: null } });
  assert.equal(app.get('occasion-card').hidden, false);
  assert.equal(app.calls.length, 0);
  app.document.documentElement.dataset.theme = 'summer'; app.events['app-theme-change']();
  assert.equal(app.get('occasion-card').hidden, true);
  assert.equal(app.get('anniversary-counter-message').hidden, true);
});

test('Tet wishes validate blank text and display user text safely without storing or submitting it', () => {
  const app = setup('tet');
  const input = app.get('tet-wish-input'), form = app.get('tet-wish-form');
  input.value = '  '; form.events.submit({ preventDefault() {} });
  assert.ok(input.invalid);
  input.value = '<img src=x onerror=alert(1)> Chúc mừng năm mới';
  input.events.input(); form.events.submit({ preventDefault() {} });
  assert.equal(app.get('tet-wish-preview').textContent, input.value);
  assert.equal(app.get('tet-wish-preview').hidden, false);
});
