const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = name => fs.readFileSync(require('node:path').join(__dirname, '../assets/js', name), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
function setup(initial = {}) {
  const records = new Map(Object.entries(initial)), stored = new Map(), nodes = [], ids = new Map(), listeners = new Map(), uploads = [], deleted = [];
  class Element {
    constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {}; this.events = {}; this._value = ''; this.textContent = ''; this.className = ''; this.files = []; this.classList = { add: name => this.className += ' ' + name }; nodes.push(this); }
    append(...children) { children.forEach(child => { child.parentElement = this; this.children.push(child); }); }
    prepend(...children) { this.children.unshift(...children); }
    replaceChildren(...children) { this.children = []; this._value = ''; this.append(...children); }
    set value(value) { this._value = String(value); }
    get value() { return this.tagName === 'select' ? this._value || this.children[0]?.value || '' : this._value; }
    get options() { return this.children; }
    setAttribute() {}
    addEventListener(type, callback) { this.events[type] = callback; }
    click() { return this.events.click?.({}); }
    showModal() { this.open = true; }
    close() { this.open = false; }
    querySelector() { return new Element('div'); }
  }
  const get = id => { if (!ids.has(id)) ids.set(id, new Element('div')); return ids.get(id); };
  const events = {}, winEvents = {};
  const document = { body: get('body'), createElement: tag => new Element(tag), getElementById: get, querySelector: get, addEventListener: (type, callback) => events[type] = callback, dispatchEvent: event => events[event.type]?.(event) };
  const cloud = { get: key => plain(records.get(key) || []), subscribe(key, callback) { if (!listeners.has(key)) listeners.set(key, []); listeners.get(key).push(callback); callback(this.get(key)); }, async set(key, value) { records.set(key, plain(value)); listeners.get(key)?.forEach(callback => callback(this.get(key))); return true; }, imageUrl: async path => path, uploadImage: async (path, file) => uploads.push({ path, file }), deleteImages: async paths => deleted.push(...paths) };
  const context = { document, navigator: { onLine: true }, CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } }, window: { appCloud: cloud, confirm: () => true, addEventListener: (type, callback) => winEvents[type] = callback, crypto: { randomUUID: () => 'new-id' } }, localStorage: { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) }, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} } };
  ['management-core.js', 'management-ui.js'].forEach(name => vm.runInNewContext(read(name), context));
  return { ...context, records, nodes, uploads, deleted, events, winEvents, get, load: name => vm.runInNewContext(read(name), context), button: text => nodes.find(node => node.tagName === 'button' && node.textContent === text), field: label => nodes.find(node => node.tagName === 'label' && node.textContent === label)?.children[0] };
}
test('date settings validate leap years and drive real anniversary calculations', () => {
  const app = setup(), core = app.window.appFeatureTools;
  assert.equal(core.validDate('2024-02-29'), true); assert.equal(core.validDate('2023-02-29'), false);
  app.localStorage.setItem('love-settings', JSON.stringify([{ id: 'preferences', relationship: '2020-11-12', birthdayMe: '2000-04-08', themePriority: 'season' }]));
  app.load('occasions.js');
  const state = app.window.appOccasions.getState(new Date('2026-11-12T05:00:00Z'));
  assert.equal(state.occasion, 'anniversary'); assert.equal(state.relationshipYears, 6); assert.equal(core.settings().themePriority, 'season');
  assert.equal(core.settings([{ id: 'preferences', relationship: 'invalid' }]).relationship, core.defaults.relationship);
});
test('explicit conflict resolution preserves remote additions and untouched fields', () => {
  const core = setup().window.appFeatureTools;
  assert.deepEqual(plain(core.rebase([{ id: 'one', name: 'old', note: 'old' }], [{ id: 'one', name: 'mine', note: 'old' }], [{ id: 'one', name: 'remote', note: 'new note' }, { id: 'two', name: 'keep' }])), [{ id: 'one', name: 'mine', note: 'new note' }, { id: 'two', name: 'keep' }]);
});
test('wheel repeat avoidance handles duplicate choices and all-identical entries', () => {
  const core = setup().window.appFeatureTools;
  assert.equal(core.winner(['A', 'A', 'B'], 'A', true, 0), 2);
  assert.equal(core.winner(['A', 'A'], 'A', true, .9), 1);
  assert.equal(core.duplicate({ name: 'a', size: 100 }, [{ name: 'a', fileSize: 100, deleted: true }]), false);
});
test('question manager edits fixed questions and rejects invalid answers', async () => {
  const app = setup(); let applied = [];
  app.window.appQuiz = { packs: () => ({ personal: { title: 'Personal', questions: [{ id: 'personal:0', question: 'Old', options: ['A', 'B'], answer: 0 }] }, compatibility: { title: 'Match', questions: [{ id: 'compatibility:0', question: 'Match', options: ['A', 'B'] }] } }), apply: rows => applied = rows };
  app.load('games-management.js');
  const item = app.field('Câu hỏi'); item.value = 'personal:0'; item.events.change();
  app.field('Nội dung câu hỏi').value = 'Changed'; app.field('Số thứ tự đáp án đúng').value = '3';
  await app.button('Lưu câu hỏi').click(); assert.equal(applied.length, 0);
  app.field('Số thứ tự đáp án đúng').value = '2'; await app.button('Lưu câu hỏi').click(); assert.equal(applied[0].question, 'Changed'); assert.equal(applied[0].answer, 1);
});
test('album manager persists captions, covers, order and restoration without deleting files', async () => {
  const app = setup({ 'album:outing': [{ id: 'a', name: 'a.jpg', path: 'a' }, { id: 'b', name: 'b.jpg', path: 'b', deleted: true }] });
  app.window.appDreams = { filter() {} }; app.load('media-management.js'); app.button('Quản lý ảnh và khôi phục').click();
  app.field('Chú thích').value = 'Our trip'; await app.button('Lưu chú thích').click();
  assert.equal(app.records.get('album:outing')[0].caption, 'Our trip');
  await app.button('Đặt làm ảnh bìa').click(); assert.equal(app.records.get('album-options')[0].coverId, 'a');
  app.field('Hiển thị').value = 'trash'; app.field('Hiển thị').events.change(); await app.button('Khôi phục ảnh').click(); assert.equal(app.records.get('album:outing')[1].deleted, false); assert.equal(app.deleted.length, 0);
});
