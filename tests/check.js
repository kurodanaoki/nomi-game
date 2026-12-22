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
function boot(saved = {}) {
  let now = 1e12, html = '', click;
  const input = { value: '' };
  const timers = [];
  const app = {
    set innerHTML(v) { html = v; }, get innerHTML() { return html; },
    addEventListener(type, f) { if (type === 'click') click = f; },
    querySelector: () => ({ focus() {}, classList: { toggle() {} } }),
  };
  class FakeDate extends Date { static now() { return now; } }
  vm.runInNewContext(read('contact.js') + read('odai.js') + read('art.js') + read('app.js'), {
    document: { body: { dataset: {} }, getElementById: id => id === 'app' ? app : id === 'new-odai' ? input : null },
    localStorage: { getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } },
    window: {}, navigator: {}, scrollTo() {}, Date: FakeDate, setInterval: f => timers.push(f),
  });
  return {
    html: () => html,
    type(text) { input.value = text; },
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
  for (let i = 0; i < 4; i++) { g.press('open'); words.push(g.html().match(/secret"><h1[^>]*>([^<]*)/)[1]); g.press('seen'); }
  const odd = words.findIndex(w => words.filter(x => x === w).length === 1);
  assert(odd >= 0 && new Set(words).size === 2, 'ウルフは1人');
  g.press('talk'); g.press('accuse'); g.press('accused', odd + 1); g.press('guess', 'no');
  assert.deepEqual(lost(g), [0, 1, 2, 3].map(i => +(i === odd)));
}
{ // ワードウルフの設定：6人なら2人にできる。分野を選ぶとその言葉だけが出る。同じ人ばかりにならない
  const g = boot({ 'nomi-game-v1': JSON.stringify({ players: [1, 2, 3, 4, 5, 6].map(id => ({ id, name: 'p' + id, lost: 0, sips: 0 })) }) });
  g.press('rules', 'wolf'); g.press('wolfN', 2); g.press('wolfCat', 'wolfFood'); g.press('wolfMin', 5);
  const times = Array(6).fill(0), food = ODAI.wolfFood.flat();
  for (let round = 0; round < 30; round++) {
    g.press('start');
    const words = [];
    for (let i = 0; i < 6; i++) { g.press('open'); words.push(g.html().match(/secret"><h1[^>]*>([^<]*)/)[1]); g.press('seen'); }
    const wolves = words.map((w, i) => i).filter(i => words.filter(x => x === words[i]).length === 2);
    assert.equal(wolves.length, 2); assert(words.every(w => food.includes(w)));
    wolves.forEach(i => times[i]++);
    g.press('talk'); g.wait(290000); assert(!g.html().includes('data-a="picked"'));
    if (round === 0) { g.press('accuse'); g.press('accused', wolves[1] + 1); g.press('guess', 'no'); assert.deepEqual(lost(g), [0, 1, 2, 3, 4, 5].map(i => +wolves.includes(i))); }
  }
  assert(Math.max(...times) - Math.min(...times) <= 8, 'ウルフが偏っている: ' + times);
}
for (const [game, who, expected] of [['itchi', [2, 3], [0, 1, 1, 0]], ['itchi', [], [0, 0, 0, 0]], ['itchi', [1, 2, 3, 4], [0, 0, 0, 0]], ['kashira', [4], [0, 0, 0, 1]]]) { // そろえて！と頭文字
  const g = boot();
  g.press('rules', game); g.press('start'); g.press('askChange'); g.press('ask'); g.wait(40000); g.press('askDone');
  who.forEach(id => g.press('pick', id)); if (who.length) { g.press('pick', who[0]); g.press('pick', who[0]); }   // 押し間違いは、もう一度押せば外れる
  g.press('picked'); assert.deepEqual(lost(g), expected, game);
  g.press('start'); assert(g.html().includes('data-a="ask"'));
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
// 全員がスマホを受け取って、同じ操作をする
const each = (g, work) => { for (let i = 0; i < 4; i++) work(i); };
{ // NGワード：自分の言葉だけは見えない。言った人が負け。見直しても自分の分は隠れる
  const g = boot();
  g.press('rules', 'ng'); g.press('start');
  each(g, i => { g.press('open'); const rows = [...g.html().matchAll(/class="pop">([^<]*)/g)].map(m => m[1]);
    assert.equal(rows.length, 4); assert(rows[i].includes('あなた') && rows.filter(r => r.includes('あなた')).length === 1); g.press('ngSeen'); });
  g.press('ngTalk'); g.press('ngPeek'); g.press('ngWho', 3); assert([...g.html().matchAll(/class="pop">([^<]*)/g)][2][1].includes('あなた')); g.press('ngSeen');
  g.press('ngSaid', 2); assert.deepEqual(lost(g), [0, 1, 0, 0]);
}
for (const [picks, expected] of [[[0, 0, 0, 1], [0, 0, 0, 1]], [[0, 0, 1, 1], [0, 0, 0, 0]], [[1, 1, 1, 1], [0, 0, 0, 0]]]) { // 多数派
  const g = boot();
  g.press('rules', 'majority'); g.press('start');
  each(g, i => { g.press('open'); g.press('choose', picks[i]); });
  g.press('majorityResult'); assert.deepEqual(lost(g), expected);
}
{ // ピタリ止め：目標から一番遠い人が負け（press は押すたびに1秒進む）
  const g = boot();
  g.press('rules', 'stop'); g.press('start');
  const target = +g.html().match(/(\d+)秒ちょうど/)[1];
  each(g, i => { g.press('stopStart'); g.wait((target - 1) * 1000 + [0, 300, -2500, 900][i]); g.press('stopNow'); });
  g.press('stopResult'); assert.deepEqual(lost(g), [0, 0, 1, 0]);
}
{ // ドクロ札：全部めくるまでに、必ず1人だけ負ける
  const g = boot();
  g.press('rules', 'card'); g.press('start');
  for (let i = 0; i < 9 && g.html().includes('data-a="flip"'); i++) g.press('flip');
  assert(g.html().includes('ドクロ！')); assert.equal(lost(g).reduce((a, b) => a + b), 1);
  g.press('home'); g.press('final'); assert(g.html().includes('1回遊んで'));
}
{ // 自分たちで足したお題：タグが混ざっても動かず、保存される
  const g = boot({ 'nomi-game-v1': JSON.stringify({ players: [{ id: 1, name: 'あ', lost: 0, sips: 0 }, { id: 2, name: 'い', lost: 0, sips: 0 }], used: { bakudan: ODAI.bakudan.map((_, i) => i) } }) });
  g.press('odai'); g.press('odaiKind', 'bakudan'); g.type('<img src=x>'); g.press('odaiAdd');
  assert(!g.html().includes('<img')); assert.deepEqual(g.state().custom.bakudan, ['<img src=x>']);
  g.press('home'); g.press('rules', 'bakudan'); g.press('start'); assert(g.html().includes('&#60;img') && !g.html().includes('<img'));
}
{ // おまかせ：2人なら、2人で遊べるゲームだけが選ばれる
  for (let i = 0; i < 30; i++) {
    const g = boot({ 'nomi-game-v1': JSON.stringify({ players: [{ id: 1, name: 'あ', lost: 0, sips: 0 }, { id: 2, name: 'い', lost: 0, sips: 0 }] }) });
    g.press('omakase'); assert(g.html().includes('2人ではじめる'));
  }
}
{ const g = boot(); g.press('about'); assert(g.html().includes('保存するもの')); g.press('home'); assert(g.html().includes('お酒は20歳から')); }
console.log(`OK お題 ${Object.values(ODAI).flat().length}件、ゲーム9本`);
