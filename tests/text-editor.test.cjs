const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../assets/js/text-editor.js'), 'utf8');

function setup(initial = [], stored = new Map()) {
  const events = {}, windowEvents = {}, classes = new Set(), writes = [], ink = [];
  let listener, records = initial, persist = async () => true;
  class Element {
    constructor(id, text = '') { this.dataset = id ? { editText: id } : {}; this.textContent = text; this.attributes = {}; this.events = {}; }
    setAttribute(name, value) { this.attributes[name] = value; }
    getAttribute(name) { return this.attributes[name] ?? null; }
    removeAttribute(name) { delete this.attributes[name]; }
    addEventListener(name, callback) { this.events[name] = callback; }
    closest(selector) { return selector === 'a, button' ? this.interactive : this.dataset.editText ? this : null; }
    contains() { return false; }
    blur() { this.events.blur?.(); }
  }
  const heading = new Element('title', 'Original title'), copy = new Element('copy', 'Original copy');
  heading.setAttribute('tabindex', '-1');
  const menu = new Element('menu', 'Home'); menu.interactive = true;
  const fields = [heading, copy, menu], toggle = new Element(), body = { append(element) { this.status = element; }, classList: {
    toggle(name, active) { active ? classes.add(name) : classes.delete(name); } } };
  const document = { body, getElementById: () => toggle, querySelectorAll: () => fields,
    createElement: () => new Element(), addEventListener(name, callback) { events[name] = callback; }, dispatchEvent() {} };
  const appWindow = { appAnimations: { savedText: elements => ink.push(elements) }, appCloud: { get: () => records,
    subscribe(key, callback) { listener = callback; callback(records); },
    async set(key, value) {
      writes.push(JSON.parse(JSON.stringify(value)));
      const previous = records; records = value; listener(records);
      const saved = await persist();
      if (!saved) { records = previous; listener(records); }
      return saved;
    } }, addEventListener(name, callback) { windowEvents[name] = callback; }, getSelection: () => null };
  vm.runInNewContext(source, { document, window: appWindow,
    CustomEvent: class { constructor(type) { this.type = type; } },
    localStorage: { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key) } });
  return { heading, copy, menu, fields, toggle, body, classes, events, windowEvents, writes, stored, document, ink,
    click: () => appWindow.appTextEditor.toggle(),
    editor: appWindow.appTextEditor,
    register: container => appWindow.appTextEditor.register(container),
    unregister: container => appWindow.appTextEditor.unregister(container),
    input(element, text) { element.textContent = text; element.events.input(); },
    remote(value) { records = value; listener(value); },
    persist(fn) { persist = fn; } };
}

test('editing saves only changed text, preserves other records and returns to read mode', async () => {
  const app = setup([{ id: 'copy', text: 'Shared copy' }, { id: 'future-id', text: 'Keep this' }]);
  assert.equal(app.copy.textContent, 'Shared copy');
  app.click();
  assert.equal(app.heading.attributes.contenteditable, 'plaintext-only');
  assert.equal(app.heading.attributes.tabindex, '0');
  app.input(app.heading, 'New title');
  app.remote([{ id: 'copy', text: 'Remote copy' }, { id: 'future-id', text: 'Keep this' }]);
  assert.equal(app.heading.textContent, 'New title');
  assert.equal(app.copy.textContent, 'Remote copy');
  await app.click();
  assert.deepEqual(app.writes[0], [{ id: 'copy', text: 'Remote copy' }, { id: 'future-id', text: 'Keep this' }, { id: 'title', text: 'New title' }]);
  assert.equal(app.heading.attributes.contenteditable, undefined);
  assert.equal(app.heading.attributes.tabindex, '-1');
  assert.equal(app.copy.attributes.tabindex, undefined);
  assert.equal(app.classes.has('is-editing'), false);
  assert.equal(app.stored.has('site-text-draft'), false);
  assert.equal(app.ink.length, 1);
  assert.equal(app.ink[0].length, 1);
  assert.equal(app.ink[0][0], app.heading);
});

test('failed saving keeps drafts, blocks duplicate writes and restores them after reload', async () => {
  const app = setup(); app.click(); app.input(app.copy, 'Unsaved copy');
  let finish;
  app.persist(() => new Promise(resolve => { finish = resolve; }));
  const pending = app.click(); app.click();
  assert.equal(app.writes.length, 1); assert.equal(app.toggle.disabled, true);
  finish(false); await pending;
  assert.equal(app.ink.length, 0);
  assert.equal(app.copy.textContent, 'Unsaved copy');
  assert.equal(app.classes.has('is-editing'), true);
  const reloaded = setup([], app.stored); reloaded.click();
  assert.equal(reloaded.copy.textContent, 'Unsaved copy');
  await reloaded.click();
  assert.equal(reloaded.classes.has('is-editing'), false);
});

test('a conflicting remote edit requires explicit retry and preserves the local draft', async () => {
  const app = setup(); app.click(); app.input(app.heading, 'Local title');
  app.remote([{ id: 'title', text: 'Remote title' }]);
  await app.click();
  assert.equal(app.writes.length, 0);
  assert.equal(app.heading.textContent, 'Local title');
  assert.equal(app.editor.state().conflicts.length, 1);
  await app.click();
  assert.equal(app.writes.length, 0);
  app.editor.resolve('title', false);
  await app.click();
  assert.equal(app.writes.length, 1);
  assert.equal(app.heading.textContent, 'Local title');
});

test('plain paste is literal text and clicks do not navigate while editing', async () => {
  const app = setup(); app.click();
  let prevented = false, stopped = false;
  app.heading.events.paste({ preventDefault() { prevented = true; }, clipboardData: { getData: () => '<img src=x onerror=alert(1)>' } });
  assert.ok(prevented);
  assert.equal(app.heading.textContent, 'Original title<img src=x onerror=alert(1)>');
  app.events.click({ target: app.heading, preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
  assert.ok(stopped);
  app.input(app.menu, ''); await app.click();
  assert.equal(app.writes.length, 0);
  assert.equal(app.classes.has('is-editing'), true);
});

test('cancel discards drafts and resetting defaults stays a draft until explicitly saved', async () => {
  const app = setup([{ id: 'title', text: 'Shared title' }]); app.click(); app.input(app.heading, 'Draft');
  assert.equal(app.editor.state().count, 1); app.editor.cancel(); assert.equal(app.heading.textContent, 'Shared title'); assert.equal(app.writes.length, 0);
  app.click(); app.editor.resetDefaults(); assert.equal(app.heading.textContent, 'Original title'); assert.equal(app.writes.length, 0);
  await app.editor.save(); assert.equal(app.writes[0].find(row => row.id === 'title').text, 'Original title');
});

test('logout clears drafts and ignores a late response from the previous session', async () => {
  const app = setup(); app.click(); app.input(app.heading, 'Private draft');
  let finish;
  app.persist(() => new Promise(resolve => { finish = resolve; }));
  const pending = app.click();
  app.windowEvents['app-cloud-locked']();
  app.remote([{ id: 'title', text: 'Late private text' }]);
  finish(true); await pending;
  assert.equal(app.heading.textContent, 'Original title');
  assert.equal(app.toggle.disabled, false);
  assert.equal(app.body.status.hidden, true);
  assert.equal(app.stored.has('site-text-draft'), false);
  app.click(); assert.equal(app.classes.has('is-editing'), false);
});

test('marked regions are unique and exclude counters, live status, quiz results and editable data lists', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const ids = [...html.matchAll(/data-edit-text="([^"]+)"/g)].map(match => match[1]);
  assert.ok(ids.length > 100); assert.equal(ids.length, new Set(ids).size);
  for (const id of ['years', 'days', 'quiz-question', 'quiz-score', 'result-title', 'shared-dream-status', 'wheel-storage-status']) {
    const tag = html.match(new RegExp('<[^>]*id="' + id + '"[^>]*>'))[0];
    assert.equal(tag.includes('data-edit-text'), false);
  }
  assert.match(html, /<em data-edit-text=/);
  assert.match(html, /class="moment-detail"[^>]*data-edit-text=/);
});

test('new story fields join direct editing and removing a story drops only its unsaved drafts', async () => {
  const app = setup(); app.click();
  const field = new app.heading.constructor('story-new-title', 'A new story');
  field.interactive = true;
  const row = { querySelectorAll: () => [field] };
  app.register(row);
  assert.equal(field.attributes.contenteditable, 'plaintext-only');
  app.input(field, 'Edited story');
  await app.click();
  assert.deepEqual(app.writes[0], [{ id: 'story-new-title', text: 'Edited story' }]);
  app.click(); app.input(field, ''); app.input(app.copy, 'Keep my other draft');
  app.unregister(row);
  assert.equal(field.attributes.contenteditable, undefined);
  await app.click();
  assert.equal(app.classes.has('is-editing'), false);
  assert.ok(app.writes[1].some(record => record.id === 'copy' && record.text === 'Keep my other draft'));
});
