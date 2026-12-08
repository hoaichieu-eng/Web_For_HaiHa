const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../assets/js/cloud.js'), 'utf8');
function storage() {
  const values = new Map();
  return { values, get length() { return values.size; }, key: index => [...values.keys()][index], getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}
function app(session = storage(), user = 'one', project = 'https://project.supabase.co') {
  let now = Date.now(), fail = false, pending;
  const calls = [], client = { storage: { from: () => ({
    createSignedUrl: async image => { calls.push(image); if (pending) await pending; return fail ? { error: Error('Offline') } : { data: { signedUrl: `${project}/signed/${image}?token=${user}-${calls.length}` } }; },
    upload: async () => ({ error: null }), remove: async () => ({ error: null }),
  }) } };
  class Clock extends Date { static now() { return now; } }
  const win = { sessionStorage: session, APP_CONFIG: { supabaseUrl: project }, dispatchEvent() {}, clearTimeout() {}, setTimeout() {} };
  const context = vm.createContext({ window: win, Date: Clock, injectedClient: client, injectedUser: user,
    CustomEvent: class {}, document: { getElementById: () => ({ focus() {} }), body: { classList: { add() {} } } }, localStorage: storage(), console });
  const code = source.slice(0, source.indexOf('  async function initialize()')).replace('let client;', 'let client = injectedClient;').replace('let activeUserId = "";', 'let activeUserId = injectedUser;');
  vm.runInContext(code + '\nwindow.lockForTest = lockApp; window.userForTest = value => { activeUserId = value; };\n})();', context);
  return { api: win.appCloud, calls, session, lock: win.lockForTest, user: win.userForTest, advance: ms => now += ms, fail: value => fail = value, wait: promise => pending = promise };
}
test('valid signed image URLs survive page reload in the same tab and expire safely', async () => {
  const first = app(), url = await first.api.imageUrl('cover.jpg'); assert.equal(first.calls.length, 1);
  const reload = app(first.session); assert.equal(await reload.api.imageUrl('cover.jpg'), url); assert.equal(reload.calls.length, 0);
  assert.equal(reload.api.isImageUrlCurrent('cover.jpg', url), true);
  reload.advance(51 * 60 * 1000); await reload.api.imageUrl('cover.jpg'); assert.equal(reload.calls.length, 1);
});
test('image cache separates accounts/projects and logout clears only the current account', async () => {
  const first = app(); await first.api.imageUrl('cover.jpg');
  const other = app(first.session, 'two'); await other.api.imageUrl('cover.jpg'); assert.equal(other.calls.length, 1);
  const project = app(first.session, 'one', 'https://other.supabase.co'); await project.api.imageUrl('cover.jpg'); assert.equal(project.calls.length, 1);
  first.lock(); assert.equal(first.session.values.size, 2);
  await assert.rejects(first.api.imageUrl('cover.jpg'));
  const reload = app(first.session); await reload.api.imageUrl('cover.jpg'); assert.equal(reload.calls.length, 1);
  reload.user('two'); const result = await reload.api.imageUrl('cover.jpg'); assert.match(result, /token=two/);
});
test('failed signing and blocked session storage remain retryable and concurrent calls share a request', async () => {
  const item = app({ getItem() { throw Error('Blocked'); }, setItem() { throw Error('Blocked'); } });
  item.fail(true); await assert.rejects(item.api.imageUrl('photo.jpg')); item.fail(false);
  const urls = await Promise.all([item.api.imageUrl('photo.jpg'), item.api.imageUrl('photo.jpg')]);
  assert.equal(urls[0], urls[1]); assert.equal(item.calls.length, 2);
});
test('upload/delete invalidate cached URLs and a late response cannot survive logout', async () => {
  const item = app(); await item.api.imageUrl('photo.jpg'); await item.api.uploadImage('photo.jpg', { type: 'image/jpeg' });
  assert.equal(item.session.values.size, 0); await item.api.imageUrl('photo.jpg'); assert.equal(item.calls.length, 2);
  await item.api.deleteImages(['photo.jpg']); assert.equal(item.session.values.size, 0);
  let finish; item.wait(new Promise(resolve => finish = resolve)); const pending = item.api.imageUrl('late.jpg'); item.lock(); finish();
  await assert.rejects(pending); assert.equal(item.session.values.size, 0);
});
