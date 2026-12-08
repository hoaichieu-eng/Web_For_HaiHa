const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../assets/js/script.js'), 'utf8');
const start = source.indexOf('const quizPacks =');
const end = source.indexOf('const wheelEntriesInput');

function game(options = {}) {
  class Element {
    constructor() { this.hidden = false; this.style = {}; this.children = []; this.events = {}; this.textContent = ''; this.classes = new Set(); this.classList = { add: value => this.classes.add(value), remove: value => this.classes.delete(value) }; }
    addEventListener(name, callback) { this.events[name] = callback; }
    click() { this.events.click?.(); }
    focus() { this.focused = true; }
    replaceChildren() { this.children = []; }
    append(child) { this.children.push(child); }
    querySelectorAll() { return this.children; }
  }
  const elements = new Map();
  const get = id => { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); };
  const animations = [];
  const giftCard = get('gift-card');
  giftCard.animate = (frames, settings) => { animations.push({ frames, settings }); };
  const packs = ['personal', 'interests', 'compatibility'].map(id => {
    const button = new Element();
    button.dataset = { quizPack: id };
    button.querySelector = () => get(`count-${id}`);
    return button;
  });
  const changeButtons = [new Element(), new Element(), new Element()];
  const context = vm.createContext({ window: { matchMedia: () => ({ matches: Boolean(options.reduced) }) }, document: {
    documentElement: { dataset: { uiTheme: options.birthday ? 'birthday' : 'spring' } },
    getElementById: get,
    createElement: () => new Element(),
    querySelectorAll: selector => selector === '[data-quiz-pack]' ? packs : changeButtons,
    querySelector: selector => selector === '.quiz-card' ? giftCard : packs.find(button => selector.includes(`"${button.dataset.quizPack}"`)),
  } });
  vm.runInContext(source.slice(start, end), context);
  return { get, packs, changeButtons, animations, run: code => vm.runInContext(code, context) };
}

test('birthday opens the gift only once after a correct answer and resets on the next question', () => {
  for (const reduced of [false, true]) {
    const app = game({ birthday: true, reduced });
    app.packs[0].click();
    const answer = app.run('questions[0].answer');
    app.get('quiz-options').children[answer].click();
    app.get('quiz-options').children[answer].click();
    assert.ok(app.get('gift-card').classes.has('gift-opened'));
    assert.equal(app.animations.length, reduced ? 0 : 1);
    assert.equal(app.run('score'), 1);
    app.get('quiz-next').click();
    assert.equal(app.get('gift-card').classes.has('gift-opened'), false);
  }
});

test('each topic has valid questions and its own count', () => {
  const app = game();
  for (const id of ['personal', 'interests']) {
    assert.equal(app.run(`quizPacks.${id}.questions.every(q => q.options.length >= 2 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length)`), true);
    const count = app.run(`quizPacks.${id}.questions.length`);
    assert.ok(count > 0);
    assert.ok(app.get(`count-${id}`).textContent.startsWith(String(count)));
  }
});

test('switching packs mid-game resets score, question and progress', () => {
  const app = game();
  app.packs[0].click();
  app.get('quiz-options').children[0].click();
  assert.equal(app.run('score'), 1);
  app.changeButtons[0].click();
  assert.equal(app.get('quiz-pack-picker').hidden, false);
  assert.equal(app.get('quiz-play').hidden, true);
  assert.equal(app.packs[0].focused, true);
  app.packs[1].click();
  assert.equal(app.run('score'), 0);
  assert.equal(app.run('questionIndex'), 0);
  assert.equal(app.get('quiz-progress').style.width, '0%');
  assert.equal(app.get('quiz-count').textContent, 'Câu 1 / 3');
});

test('answering cannot score twice or skip unanswered questions; replay retains chosen pack', () => {
  const app = game();
  app.packs[1].click();
  app.get('quiz-next').click();
  assert.equal(app.run('questionIndex'), 0);
  for (let i = 0; i < 3; i++) {
    const correct = app.run('questions[questionIndex].answer');
    const answer = app.get('quiz-options').children[correct];
    answer.click(); answer.click();
    app.get('quiz-next').click();
  }
  assert.equal(app.run('score'), 3);
  assert.equal(app.get('quiz-play').hidden, true);
  assert.equal(app.get('quiz-result').hidden, false);
  assert.equal(app.get('result-title').textContent, '3 / 3 câu đúng');
  assert.equal(app.get('quiz-progress').style.width, '100%');
  app.get('quiz-restart').click();
  assert.equal(app.run('activeQuizPack'), 'interests');
  assert.equal(app.run('score'), 0);
  assert.equal(app.get('quiz-result').hidden, true);
  assert.equal(app.get('quiz-play').hidden, false);
});

function answerRound(app, choices) {
  for (const choice of choices) {
    app.get('quiz-options').children[choice].click();
    app.get('quiz-next').click();
  }
}

test('matching keeps the first round hidden, blocks skipping and requires an explicit handoff', () => {
  const app = game();
  app.packs[2].click();
  app.get('quiz-second-start').click();
  app.get('quiz-next').click();
  assert.equal(app.run('matchPlayer'), 0);
  assert.equal(app.run('questionIndex'), 0);
  const button = app.get('quiz-options').children[2];
  button.click(); button.click();
  assert.equal(app.run('matchAnswers[0].length'), 1);
  assert.ok(button.classes.has('selected'));
  assert.equal(button.classes.has('correct'), false);
  assert.equal(app.get('quiz-comparison').hidden, true);
  app.get('quiz-next').click();
  answerRound(app, [1, 0, 3, 2, 1]);
  assert.equal(app.get('quiz-play').hidden, true);
  assert.equal(app.get('quiz-handoff').hidden, false);
  assert.equal(app.get('quiz-result').hidden, true);
  assert.equal(app.get('quiz-options').children.length, 0);
  assert.equal(app.get('quiz-question').textContent, '');
  assert.equal(app.get('quiz-progress').style.width, '50%');
  app.get('quiz-next').click();
  assert.equal(app.run('questionIndex'), 6);
  app.get('quiz-second-start').click();
  app.get('quiz-second-start').click();
  assert.equal(app.run('matchPlayer'), 1);
  assert.equal(app.run('questionIndex'), 0);
  assert.equal(app.get('quiz-handoff').hidden, true);
  assert.equal(app.get('quiz-comparison').hidden, true);
  assert.ok(app.get('quiz-options').children.every(option => !option.classes.has('selected')));
});

test('matching calculates zero, partial and full agreement and compares each pair of answers', () => {
  for (const matched of [0, 3, 6]) {
    const app = game();
    app.packs[2].click();
    answerRound(app, [0, 0, 0, 0, 0, 0]);
    app.get('quiz-second-start').click();
    answerRound(app, Array.from({ length: 6 }, (_, i) => i < matched ? 0 : 1));
    assert.ok(app.get('result-title').textContent.startsWith(`${matched / 6 * 100}%`));
    assert.equal(app.get('quiz-result').hidden, false);
    assert.equal(app.get('quiz-comparison').hidden, false);
    assert.equal(app.get('quiz-comparison').children.length, 6);
    assert.equal(app.get('quiz-progress').style.width, '100%');
    const firstRow = app.get('quiz-comparison').children[0];
    assert.ok(firstRow.children[1].textContent.endsWith(app.run('questions[0].options[0]')));
    assert.ok(firstRow.children[2].textContent.endsWith(app.run(`questions[0].options[${matched ? 0 : 1}]`)));
    app.get('quiz-next').click();
    assert.equal(app.get('quiz-comparison').children.length, 6);
    app.get('quiz-restart').click();
    assert.equal(app.run('matchAnswers.flat().length'), 0);
    assert.equal(app.run('matchPlayer'), 0);
    assert.equal(app.get('quiz-comparison').hidden, true);
    assert.equal(app.get('quiz-comparison').children.length, 0);
  }
});

test('leaving matching during handoff discards answers and restores the original quiz', () => {
  const app = game();
  app.packs[2].click();
  answerRound(app, [0, 0, 0, 0, 0, 0]);
  app.changeButtons[2].click();
  assert.equal(app.get('quiz-handoff').hidden, true);
  assert.equal(app.get('quiz-pack-picker').hidden, false);
  assert.equal(app.packs[2].focused, true);
  assert.equal(app.run('matchAnswers.flat().length'), 0);
  app.get('quiz-second-start').click();
  assert.equal(app.get('quiz-play').hidden, true);
  app.packs[0].click();
  app.get('quiz-options').children[0].click();
  assert.equal(app.run('score'), 1);
  assert.ok(app.get('quiz-options').children[0].classes.has('correct'));
});
