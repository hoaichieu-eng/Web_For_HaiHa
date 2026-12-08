const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup() {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const source = fs.readFileSync(path.join(__dirname, '../assets/js/script.js'), 'utf8');
  const mobile = html.slice(html.indexOf('<nav class="mobile-nav"'), html.indexOf('<dialog class="notification-dialog"'));
  const items = [...mobile.matchAll(/data-nav-sections="([^"]+)"/g)].map(match => {
    const attributes = {};
    return { dataset: { navSections: match[1] }, classList: { toggle() {} },
      setAttribute(key, value) { attributes[key] = value; },
      removeAttribute(key) { delete attributes[key]; }, attributes };
  });
  const sections = ['home', 'profiles', 'story', 'album', 'entertainment', 'quiz', 'dreams']
    .map((id, index) => ({ id, top: index * 1000, getBoundingClientRect() { return { top: this.top }; } }));
  const listeners = {}, frames = [];
  const context = vm.createContext({
    document: {
      querySelectorAll(selector) {
        if (selector === 'main > section[id]') return sections;
        if (selector.includes('data-nav-sections')) return items;
        return [];
      },
      querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 100 }) }),
    },
    window: { addEventListener(name, callback) { listeners[name] = callback; },
      requestAnimationFrame(callback) { frames.push(callback); return frames.length; } },
  });
  const start = source.indexOf('const sectionNavLinks');
  vm.runInContext(source.slice(start, source.lastIndexOf('// ', source.indexOf('const storyBook ='))), context);
  return { items, sections, listeners, frames, context };
}

test('every content section activates exactly one mobile destination, including grouped sections', () => {
  const app = setup();
  assert.equal(app.items.length, 4);
  for (const [id, expected] of Object.entries({ home: 0, profiles: 0, story: 1, album: 1, dreams: 2, entertainment: 3, quiz: 3 })) {
    vm.runInContext(`updateSectionNavigation('${id}')`, app.context);
    assert.deepEqual(app.items.map(item => item.attributes['aria-current'] === 'location'),
      app.items.map((_, index) => index === expected));
  }
});

test('scroll tracking follows document order and keeps the last section active below its heading', () => {
  const app = setup();
  assert.equal(app.items[0].attributes['aria-current'], 'location');
  app.sections.forEach(section => { section.top -= 3200; });
  app.listeners.scroll();
  app.listeners.scroll();
  assert.equal(app.frames.length, 1);
  app.frames.shift()();
  assert.equal(app.items[1].attributes['aria-current'], 'location');
  app.sections.forEach(section => { section.top -= 4000; });
  app.listeners.resize();
  app.frames.shift()();
  assert.equal(app.items[2].attributes['aria-current'], 'location');
});
