const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup() {
  class Element {
    constructor() { this.children = []; this.classes = new Set(); this.attributes = {}; this.textContent = ''; this.classList = { add: name => this.classes.add(name), toggle: (name, on) => on ? this.classes.add(name) : this.classes.delete(name) }; }
    setAttribute(name, value) { this.attributes[name] = value; }
    append(child) { if (child.parentElement) child.parentElement.children.splice(child.parentElement.children.indexOf(child), 1); this.children.push(child); child.parentElement = this; }
    prepend(child) { this.children.unshift(child); child.parentElement = this; }
  }
  const home = new Element(), values = new Element(), cake = new Element(), band = new Element(), emblem = new Element();
  values.textContent = '3 năm 200 ngày'; home.append(values);
  const links = Array.from({ length: 4 }, () => new Element());
  const topbarLinks = Array.from({ length: 6 }, (_, index) => {
    const link = new Element(); link.textContent = 'Chức năng ' + index; link.setAttribute('href', '#section-' + index); return link;
  });
  const cardTargets = [new Element(), new Element(), new Element()];
  const frameTargets = [...topbarLinks, ...cardTargets];
  const root = { dataset: { uiTheme: 'spring' } }, events = {};
  const document = { documentElement: root, createElement: () => new Element(),
    querySelectorAll: selector => selector === '.mobile-nav > a, .mobile-more > summary' ? links : selector === '.topbar .nav-links a' ? topbarLinks : cardTargets,
    querySelector: selector => selector === '.counter-values' ? values : selector.includes('cake-body') ? cake : band,
    getElementById: () => emblem, addEventListener: (name, callback) => { events[name] = callback; } };
  const source = fs.readFileSync(path.join(__dirname, '../assets/js/ui.js'), 'utf8');
  const start = source.indexOf('(() => {');
  vm.runInNewContext(source.slice(start, source.indexOf('})();', start) + 5), { document });
  return { home, values, cake, band, emblem, links, topbarLinks, cardTargets, frameTargets, root,
    change(theme) { root.dataset.uiTheme = theme; events['app-theme-change'](); } };
}

test('birthday moves the existing counter into the cake and restores it without duplication or data loss', () => {
  const app = setup();
  app.change('birthday');
  assert.equal(app.values.parentElement, app.cake);
  assert.ok(app.band.classes.has('counter-in-cake'));
  app.change('birthday'); assert.equal(app.cake.children.length, 1);
  app.change('winter');
  assert.equal(app.values.parentElement, app.home);
  assert.equal(app.cake.children.length, 0);
  assert.equal(app.values.textContent, '3 năm 200 ngày');
  assert.equal(app.band.classes.has('counter-in-cake'), false);
});

test('mobile navigation symbols stay unchanged across the full theme matrix', () => {
  const app = setup();
  for (const theme of ['spring', 'summer', 'autumn', 'winter', 'birthday', 'tet', 'anniversary']) {
    app.change(theme);
    assert.ok(app.emblem.textContent);
    assert.ok(app.links.every(link => link.children.length === 1 && link.children[0].textContent));
    assert.ok(app.links.every(link => link.children[0].attributes['aria-hidden'] === 'true'));
  }
  app.change('tet');
  assert.equal(app.links[0].children[0].textContent, '🏮');
  assert.equal(app.band.classes.has('counter-in-cake'), false);
  app.change('anniversary');
  assert.equal(app.links[0].children[0].textContent, '💞');
  assert.equal(app.values.parentElement, app.home);
  app.change('rose');
  assert.ok(app.links.every(link => link.children[0].textContent === ''));
  assert.equal(app.values.parentElement, app.home);
});

test('topbar and content keep one corner icon per frame without changing labels or links', () => {
  const app = setup();
  for (const theme of ['spring', 'summer', 'autumn', 'winter', 'birthday', 'tet', 'anniversary', 'summer']) {
    app.change(theme);
    assert.equal(app.root.dataset.cornerTheme, theme);
    app.topbarLinks.forEach((link, index) => {
      assert.equal(link.textContent, 'Chức năng ' + index);
      assert.equal(link.attributes.href, '#section-' + index);
      assert.equal(link.children.length, 1);
      assert.equal(link.children[0].className, 'theme-corner-icon');
      assert.equal(link.children[0].attributes['aria-hidden'], 'true');
      assert.equal(link.children[0].children.length, 0);
      assert.ok(link.children[0].textContent);
      assert.ok(link.classes.has('theme-corner-host'));
    });
    assert.ok(app.frameTargets.every(target => target.children.length === 1));
  }
  app.change('summer');
  assert.equal(app.topbarLinks[0].children[0].textContent, '🕶️');
  assert.ok(app.cardTargets.every(target => target.children[0].textContent === '☀️'));
  app.change('rose');
  assert.equal(app.root.dataset.cornerTheme, 'none');
  assert.ok(app.frameTargets.every(target => target.children[0].textContent === ''));
});

test('both SVG frame styles and their assets are removed', () => {
  const css = fs.readFileSync(path.join(__dirname, '../assets/css/themes.css'), 'utf8');
  for (const theme of ['spring', 'summer', 'autumn', 'winter', 'birthday', 'tet', 'anniversary']) {
    assert.equal(fs.existsSync(path.join(__dirname, '../assets/frames', theme + '.svg')), false);
  }
  assert.ok(!css.includes('--frame-corner'));
  assert.ok(!css.includes('--theme-motif'));
  assert.ok(!css.includes('.theme-surface-frame'));
  assert.ok(css.includes('.theme-corner-icon'));
});
