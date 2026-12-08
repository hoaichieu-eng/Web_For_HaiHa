const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '../assets/js', name), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));

function setup(initial = [], animationAPI) {
  const elements = new Map(), events = {}, winEvents = {}, writes = [], uploads = [], cleaned = [], registered = [], unregistered = [];
  const classes = new Set(['is-editing']);
  let listener, records = clone(initial), persist = async () => true, upload = async () => {}, nextId = 0;
  class Element {
    constructor(tag = 'div', cls = '', text = '') { this.tag = tag; this.className = cls; this.children = []; this.dataset = {}; this.events = {}; this.attributes = {}; this.hidden = false; this.value = ''; this.files = []; this._text = text; }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
    set textContent(value) { this._text = String(value); this.children = []; }
    append(...nodes) { nodes.forEach(node => { if (node.parent) node.parent.children = node.parent.children.filter(child => child !== node); node.parent = this; this.children.push(node); }); }
    setAttribute(name, value) { this.attributes[name] = value; }
    focus() { this.focused = true; }
    addEventListener(name, callback) { this.events[name] = callback; }
    showModal() { this.open = true; }
    close() { this.open = false; this.events.close?.(); }
    matches(selector) {
      return selector.split(',').some(raw => {
        const part = raw.trim();
        if (part === '.moment-card img') return this.tag === 'img' && this.parent?.className === 'moment-card';
        if (part === '.timeline > .moment') return this.className === 'moment' && this.parent?.className === 'timeline';
        if (part.startsWith('.')) return this.className.split(' ').includes(part.slice(1));
        if (part === '[data-story-image]') return 'storyImage' in this.dataset;
        return part === this.tag;
      });
    }
    querySelectorAll(selector) { return this.children.flatMap(child => [child, ...child.querySelectorAll('*')]).filter(child => selector === '*' || child.matches(selector)); }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    closest(selector) { for (let element = this; element; element = element.parent) if (element.matches(selector)) return element; return null; }
    click() { return this.events.click?.(); }
  }
  const body = new Element('body'); body.classList = { contains: name => classes.has(name) };
  const timeline = new Element('div', 'timeline'); body.append(timeline);
  const get = id => { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); };
  for (let index = 1; index <= 4; index++) {
    const row = new Element('article', 'moment'), card = new Element('div', 'moment-card'), copy = new Element('div', 'moment-copy');
    const image = new Element('img'); image.src = `legacy-${index}.jpg`;
    const trigger = new Element('button', 'moment-trigger', `Original ${index}`);
    copy.append(new Element('p', 'moment-period', 'Old period'), trigger, new Element('div', 'moment-detail', 'Old content'));
    card.append(image, copy); row.append(card); timeline.append(row);
  }
  ['story-period-input', 'story-title-input', 'story-content-input', 'story-image-input'].forEach(id => get('story-create-form').append(get(id)));
  get('story-create-form').reset = () => ['story-period-input', 'story-title-input', 'story-content-input', 'story-image-input'].forEach(id => { get(id).value = ''; get(id).files = []; });
  get('story-book').append(new Element('button', 'story-book-close'));
  const document = { body, hidden: false, getElementById: get, querySelector: selector => body.querySelector(selector), querySelectorAll: selector => body.querySelectorAll(selector),
    createElement: tag => new Element(tag), addEventListener(name, callback) { (events[name] ||= []).push(callback); },
    dispatchEvent(event) { events[event.type]?.forEach(callback => callback(event)); } };
  const appWindow = { appAnimations: animationAPI, crypto: { randomUUID: () => `id-${++nextId}` },
    appTextEditor: { register: row => registered.push(row), unregister: row => unregistered.push(row) },
    appCloud: { get: () => records, subscribe(key, callback) { listener = callback; callback(records); },
      async set(key, next) { writes.push(clone(next)); const previous = records; records = clone(next); listener(records);
        const saved = await persist(); if (!saved) { records = previous; listener(records); } return saved; },
      async uploadImage(path, file) { uploads.push({ path, file }); await upload(); },
      imageUrl: async path => `signed:${path}`, deleteImages: async paths => { cleaned.push(...paths); } },
    addEventListener(name, callback) { winEvents[name] = callback; } };
  const runtime = vm.createContext({ document, window: appWindow, CustomEvent: class { constructor(type) { this.type = type; } },
    MutationObserver: class { observe() {} } });
  const script = read('script.js');
  vm.runInContext(script.slice(script.indexOf('// CÂU CHUYỆN:'), script.indexOf('// GIẢI TRÍ:')), runtime);
  vm.runInContext(read('stories.js'), runtime);
  return { get, timeline, writes, uploads, cleaned, registered, unregistered, winEvents,
    rows: () => timeline.querySelectorAll('.moment'),
    visible: () => timeline.querySelectorAll('.moment').filter(row => !row.hidden),
    remote(value) { records = clone(value); listener(records); },
    persist(fn) { persist = fn; }, upload(fn) { upload = fn; },
    open: () => get('story-add').click(),
    submit(name = 'New story', text = 'Our memory', date = 'Summer') {
      get('story-title-input').value = name; get('story-content-input').value = text; get('story-period-input').value = date;
      return get('story-create-form').events.submit({ preventDefault() {} });
    },
    askDelete(row) { return row.querySelector('.story-delete').click(); },
    preview(row) { timeline.events.click({ target: row.querySelector('.moment-trigger') }); },
  };
}

test('new stories have stable IDs, register text fields and open in the existing story book', async () => {
  const app = setup(); app.open(); await app.submit('<b>Our trip</b>', 'Plain <script>text</script>');
  assert.equal(app.visible().length, 5);
  const row = app.visible()[4];
  assert.equal(row.dataset.storyId, 'story-id-1');
  assert.equal(row.dataset.storyLayout, 'odd');
  assert.ok(app.registered.includes(row));
  assert.equal(row.querySelector('.moment-trigger').textContent, '<b>Our trip</b>');
  app.preview(row);
  assert.equal(app.get('story-book').open, true);
  assert.equal(app.get('story-book-title').textContent, '<b>Our trip</b>');
  assert.equal(app.get('story-book-content').textContent, 'Plain <script>text</script>');
  assert.equal(app.writes[0][0].id, row.dataset.storyId);
});

test('deleting a legacy story waits for confirmation, preserves image slots and fixes alternating layout', async () => {
  const app = setup(), originals = app.rows();
  app.askDelete(originals[1]);
  assert.equal(app.writes.length, 0);
  app.get('story-delete-cancel').click();
  assert.equal(app.visible().length, 4);
  app.askDelete(originals[1]); await app.get('story-delete-confirm').click();
  assert.equal(originals[1].hidden, true);
  assert.deepEqual(app.writes[0], [{ id: 'legacy-2', deleted: true }]);
  assert.deepEqual(app.visible().map(row => row.dataset.storyId), ['legacy-1', 'legacy-3', 'legacy-4']);
  assert.equal(originals[2].querySelector('img').src, 'legacy-3.jpg');
  assert.equal(originals[2].dataset.storyLayout, 'even');
  assert.ok(app.unregistered.includes(originals[1]));
});

test('failed creation keeps the draft; duplicate saves are blocked and temporary uploads are cleaned', async () => {
  const app = setup(); app.open();
  app.get('story-image-input').files = [{ type: 'image/png', size: 100, name: 'memory.png' }];
  let finish; app.persist(() => new Promise(resolve => { finish = resolve; }));
  const pending = app.submit(); await app.submit();
  for (let i = 0; i < 6; i++) await Promise.resolve();
  assert.equal(app.writes.length, 1);
  finish(false); await pending;
  assert.equal(app.visible().length, 4);
  assert.equal(app.get('story-create-dialog').open, true);
  assert.equal(app.get('story-title-input').value, 'New story');
  assert.equal(app.get('story-image-input').files.length, 1);
  assert.equal(app.cleaned.length, 1);
});

test('failed deletion keeps the story and confirmation open; a remote deletion closes its preview', async () => {
  const app = setup(); const row = app.visible()[0];
  app.persist(async () => false); app.askDelete(row); await app.get('story-delete-confirm').click();
  assert.equal(row.hidden, false); assert.equal(app.get('story-delete-dialog').open, true);
  app.get('story-delete-cancel').click(); app.preview(row);
  app.remote([{ id: 'legacy-1', deleted: true }]);
  assert.equal(row.hidden, true); assert.equal(app.get('story-book').open, false);
});

test('remote stories and image changes render without overwriting the existing cards', async () => {
  const app = setup();
  const record = { id: 'story-remote', title: 'Remote memory', period: 'Yesterday', content: 'Our day', imagePath: 'stories/remote/a.jpg' };
  app.remote([record]); await Promise.resolve(); await Promise.resolve();
  const row = app.visible()[4]; app.preview(row);
  app.remote([{ ...record, imagePath: 'stories/remote/b.jpg' }]);
  for (let i = 0; i < 6; i++) await Promise.resolve();
  assert.equal(app.visible()[4], row);
  assert.equal(app.get('story-book-image').src, 'signed:stories/remote/b.jpg');
  assert.equal(app.visible()[0].querySelector('img').src, 'legacy-1.jpg');
});

test('image validation preserves input and logout ignores in-flight results', async () => {
  const app = setup(); app.open();
  app.get('story-image-input').files = [{ type: 'image/png', size: 21 * 1024 * 1024 }];
  await app.submit();
  assert.equal(app.writes.length, 0); assert.equal(app.get('story-create-dialog').open, true);
  app.get('story-image-input').files = [];
  let finish; app.persist(() => new Promise(resolve => { finish = resolve; }));
  const pending = app.submit(); app.winEvents['app-cloud-locked']();
  finish(true); await pending;
  assert.equal(app.get('story-create-dialog').open, false);
  assert.equal(app.get('story-title-input').value, '');
  assert.equal(app.get('story-status').textContent, '');
});

