const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
test('homepage loads one chosen cover per album and preserves it across unchanged updates', async () => {
  const boxes = [], requests = [], events = {}, signed = new Map(); let refresh, covers = [{ id: 'cute', coverId: 'b' }];
  class Element {
    constructor() { this.children = []; this.dataset = {}; this.classList = { toggle() {} }; }
    append(child) { this.children.push(child); }
    prepend(child) { this.children.unshift(child); }
    replaceChildren(...children) { this.children = children; }
    setAttribute() {}
    addEventListener() {}
    querySelector() { return this.children.find(child => child.className === 'album-cover-stack'); }
  }
  for (const album of ['cute', 'outing']) { const box = new Element(); box.dataset.album = album; boxes.push(box); }
  const photos = ['a', 'b', 'c', 'd'].map(id => ({ dataset: { album: 'cute', cloudPhoto: id, cloudPath: `${id}.jpg` } }));
  photos.push({ dataset: { album: 'outing', cloudPhoto: 'trip', cloudPath: 'trip.jpg' } });
  const container = { querySelectorAll: () => photos };
  const source = fs.readFileSync(path.join(__dirname, '../assets/js/ui.js'), 'utf8');
  const begin = source.indexOf('// Dùng cùng nguồn ảnh'), end = source.indexOf('// Chỉ hiện nút', begin);
  vm.runInNewContext('(() => {\n' + source.slice(begin, end), {
    document: { querySelector: () => container, querySelectorAll: () => boxes, createElement: () => new Element() },
    window: { addEventListener: (name, callback) => events[name] = callback, appCloud: {
      get: () => covers, subscribe() {}, async imageUrl(image) { if (!signed.has(image)) { requests.push(image); signed.set(image, `signed:${image}`); } return signed.get(image); },
    } }, MutationObserver: class { constructor(callback) { refresh = callback; } observe() {} },
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(requests, ['b.jpg', 'trip.jpg']);
  const preview = boxes[0].querySelector(), original = preview.children[0];
  assert.equal(preview.children.length, 1); assert.equal(original.src, 'signed:b.jpg');
  refresh(); events.focus(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(preview.children[0], original); assert.equal(requests.length, 2);
  covers = [{ id: 'cute', coverId: 'a' }]; refresh(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(preview.children.length, 1); assert.equal(preview.children[0].src, 'signed:a.jpg'); assert.equal(requests.length, 3);
});
