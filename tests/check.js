// お題の検査と、ゲームの進行の自動テスト。実行: node tests/check.js
// 本物の app.js を、画面の代わりになる小さな部品の上で動かす
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');

// ---------- お題 ----------
const ODAI = vm.runInNewContext(read('odai.js') + ';ODAI');
for (const [name, list] of Object.entries(ODAI)) {
  const keys = list.map(v => Array.isArray(v) ? [...v].sort().join('/') : v);
  assert.equal(new Set(keys).size, keys.length, name + ' に同じお題がある');
  for (const text of list.flat()) assert(text && text.length <= 40 && !/[<>&"]/.test(text), '使えないお題: ' + text);
}

// ---------- ゲームを動かす ----------
function boot() {
  let now = 1e12, html = '', click, saved = {};
  const timers = [];
  const app = {
    set innerHTML(v) { html = v; }, get innerHTML() { return html; },
    addEventListener(type, f) { if (type === 'click') click = f; },
    querySelector: () => ({ focus() {}, classList: { toggle() {} } }),
  };
  class FakeDate extends Date { static now() { return now; } }
  vm.runInNewContext(read('contact.js') + read('odai.js') + read('app.js'), {
    document: { getElementById: id => id === 'app' ? app : null },
    localStorage: { getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } },
    window: {}, navigator: {}, scrollTo() {}, Date: FakeDate, setInterval: f => timers.push(f),
  });
  return {
    html: () => html,
    state: () => JSON.parse(saved['nomi-game-v1']),
    wait(ms) { now += ms; timers.forEach(f => f()); },
    // 画面に実際にあるボタンだけを押せる
    press(action, value) {
      const found = [...html.matchAll(/data-a="([^"]*)" data-v="([^"]*)"|data-a="([^"]*)"/g)]
        .map(m => ({ a: m[1] ?? m[3], v: m[2] ?? '' })).find(b => b.a === action && (value === undefined || b.v === String(value)));
      assert(found, `ボタン ${action} ${value ?? ''} が画面にない`);
      now += 1000;
      click({ target: { closest: () => ({ dataset: found }) } });
    },
  };
}
const lost = g => g.state().players.map(p => p.lost);

{ // 自覚ある？：1〜3番が4番に、4番が1番に投票。1位は4番
  const g = boot();
  g.press('rules', 'jikaku'); g.press('start');
  for (const [to, me] of [[4, 'no'], [4, 'yes'], [4, 'no'], [1, 'no']]) { g.press('open'); g.press('vote', to); g.press('predict', me); }
  g.press('jikakuResult');
  assert.deepEqual(lost(g), [0, 1, 0, 1], '予想を外した2番と4番だけが負け');
  g.press('undo');
  assert.deepEqual(lost(g), [0, 0, 0, 0], '取り消すと元に戻る');
}
{ // お題爆弾：時間が来たら、持っている1人だけが負ける
  const g = boot();
  g.press('rules', 'bakudan'); g.press('start'); g.press('light'); g.press('passBomb');
  g.wait(14000); assert(g.html().includes('passBomb'), '15秒より前には爆発しない');
  g.wait(60000); assert(g.html().includes('ドカーン'));
  assert.equal(lost(g).reduce((a, b) => a + b), 1);
}
{ // ワードウルフ：1人だけ違う言葉を持ち、当てられたらウルフの負け
  const g = boot();
  g.press('rules', 'wolf'); g.press('start');
  const words = [];
  for (let i = 0; i < 4; i++) { g.press('open'); words.push(g.html().match(/font-size:40px">([^<]*)/)[1]); g.press('seen'); }
  const odd = words.findIndex(w => words.filter(x => x === w).length === 1);
  assert(odd >= 0 && new Set(words).size === 2, 'ウルフは1人');
  g.press('talk'); g.press('accuse'); g.press('accused', odd + 1); g.press('guess', 'no');
  assert.deepEqual(lost(g), [0, 1, 2, 3].map(i => +(i === odd)));
}
{ // 一口が3回続くことはない
  const g = boot();
  g.press('penalty', 'sip');
  for (let i = 0; i < 40; i++) {
    g.press('rules', 'bakudan'); g.press('start'); g.press('light'); g.wait(120000);
    assert(g.state().players.every(p => p.sips <= 2));
    assert.equal(g.html().includes('お冷タイム'), (i + 1) % 4 === 0);
    g.wait(2000); g.press('home');
  }
}
{ const g = boot(); g.press('about'); assert(g.html().includes('保存するもの')); g.press('home'); assert(g.html().includes('お酒は20歳から')); }
console.log(`OK お題 ${Object.values(ODAI).flat().length}件、ゲーム3本`);
