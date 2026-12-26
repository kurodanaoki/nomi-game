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
// saved = 端末に残っている記録。broken を付けると、記録を残せないブラウザになる
function boot(saved = {}, broken = false) {
  let now = saved.now || 1e12, html = '';
  const on = {}, hear = (type, f) => { on[type] = f; };
  const input = { value: '' };
  const timers = [];
  const app = {
    set innerHTML(v) { html = v; }, get innerHTML() { return html; },
    addEventListener: hear, querySelectorAll: () => [],
    querySelector: () => ({ focus() {}, classList: { toggle() {} } }),
  };
  class FakeDate extends Date { static now() { return now; } }
  vm.runInNewContext(read('contact.js') + read('odai.js') + read('art.js') + read('app.js'), {
    document: { body: { dataset: {} }, addEventListener: hear, getElementById: id => id === 'app' ? app : id === 'new-odai' ? input : null },
    localStorage: { getItem: k => saved[k] ?? null, setItem(k, v) { if (broken) throw new Error('いっぱい'); saved[k] = v; } },
    history: { state: null, pushState(s) { this.state = s; }, back() { this.state = null; on.popstate(); } },
    window: {}, navigator: {}, console, scrollTo() {}, Date: FakeDate, addEventListener: hear,
    setInterval: f => timers.push(f), setTimeout() {}, clearTimeout() {},
  });
  return {
    html: () => html,
    type(text) { input.value = text; },
    state: () => JSON.parse(saved['nomi-game-v1']),
    wait(ms) { now += ms; timers.forEach(f => f()); },
    goBack() { on.popstate(); },                                 // スマホの「戻る」
    returnTo() { on.visibilitychange(); },                       // ほかのアプリから戻る
    reopen(ms = 0) { return boot({ ...saved, now: now + ms }); }, // 閉じて、ms ミリ秒後に開き直す
    // 画面に実際にあるボタンだけを押せる
    press(action, value, gap = 1300) {
      const found = [...html.matchAll(/data-a="([^"]*)" data-v="([^"]*)"|data-a="([^"]*)"/g)]
        .map(m => ({ a: m[1] ?? m[3], v: m[2] ?? '' })).find(b => b.a === action && (value === undefined || b.v === String(value)));
      assert(found, `ボタン ${action} ${value ?? ''} が画面にない`);
      now += gap;
      on.click({ target: { closest: () => ({ dataset: found }) } });
    },
  };
}
const lost = g => g.state().players.map(p => p.lost);
const people = n => ({ 'nomi-game-v1': JSON.stringify({ players: Array.from({ length: n }, (_, i) => ({ id: i + 1, name: 'p' + (i + 1), lost: 0, sips: 0 })) }) });

{ // 自覚ある？：1〜3番が4番に、4番が1番に投票。1位は4番
  const g = boot();
  g.press('rules', 'jikaku'); g.press('start');
  for (const [to, me] of [[4, 'no'], [4, 'yes'], [4, 'no'], [1, 'no']]) { g.press('open'); g.press('vote', to); g.press('predict', me); }
  g.press('jikakuResult');
  assert.deepEqual(lost(g), [0, 1, 0, 1], '予想を外した2番と4番だけが負け');
  g.press('undo');
  assert.deepEqual(lost(g), [0, 0, 0, 0], '取り消すと元に戻る'); assert.equal(g.state().log.length, 0);
  assert(g.html().includes('自覚なし'), '取り消しても、結果は見えたまま');
  g.press('undo'); assert.deepEqual(lost(g), [0, 1, 0, 1], 'もう一度押すと、記録が戻る'); assert.equal(g.state().log.length, 1);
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
    if (round) g.press('pause'); else { g.press('accuse'); g.press('accused', wolves[1] + 1); g.press('guess', 'no'); assert.deepEqual(lost(g), [0, 1, 2, 3, 4, 5].map(i => +wolves.includes(i))); }
  }
  assert(Math.max(...times) - Math.min(...times) <= 8, 'ウルフが偏っている: ' + times);
}
for (const [game, who, expected] of [['itchi', [2, 3], [0, 1, 1, 0]], ['itchi', [], [0, 0, 0, 0]], ['itchi', [1, 2, 3, 4], [0, 0, 0, 0]], ['kashira', [4], [0, 0, 0, 1]]]) { // そろえて！と頭文字
  const g = boot();
  g.press('rules', game); g.press('start'); assert(!g.html().includes('といえば'), 'お題は、秒読みと同時に出す');
  g.press('ask');
  const until = g.state().now.g.until; g.wait(9000); g.press('ask'); assert(g.state().now.g.until > until + 9000, 'お題を変えたら数え直す'); g.wait(40000); g.press('askDone');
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
    g.press('home');
  }
}
// 全員がスマホを受け取って、同じ操作をする
const each = (g, work) => { for (let i = 0; i < 4; i++) work(i); };
{ // NGワード：自分の言葉だけは見えない。言った人が負け。見直しても自分の分は隠れる
  const g = boot();
  g.press('rules', 'ng'); g.press('start');
  each(g, i => { g.press('open'); const rows = [...g.html().matchAll(/class="pop">([^<]*)/g)].map(m => m[1]);
    assert.equal(rows.length, 4); assert(rows[i].includes('あなた') && rows.filter(r => r.includes('あなた')).length === 1); g.press('seen'); });
  g.press('ngTalk'); g.press('peek'); g.press('who', 3); assert([...g.html().matchAll(/class="pop">([^<]*)/g)][2][1].includes('あなた')); g.press('seen');
  g.press('ngSaid', 2); assert(g.html().includes('ngTalk') || g.html().includes('id="clock"'), '1人が言っても、会話は続く');
  g.press('ngSaid', 1); g.press('ngSaid', 1); g.press('ngSaid', 4);          // 押し間違いは、もう一度押せば外れる
  g.press('ngEnd'); assert.deepEqual(lost(g), [0, 1, 0, 1]);
}
{ // NGワード：12人で遊んでも、同じ回に同じ言葉は配られない
  const g = boot(people(12));
  g.press('rules', 'ng');
  for (let round = 0; round < 40; round++) { g.press('start'); const words = g.state().now.g.words.map(w => w.word); assert.equal(new Set(words).size, 12); g.press('pause'); }
}
{ // ワードウルフ：見直すと自分の言葉が出て、話し合いに戻る。同数は1回目だけ話し直し、2回目でウルフの勝ち
  const g = boot();
  g.press('rules', 'wolf'); g.press('start');
  const words = [], word = () => g.html().match(/secret"><h1[^>]*>([^<]*)/)[1];
  each(g, () => { g.press('open'); words.push(word()); g.press('seen'); });
  g.press('talk'); g.press('peek'); g.press('who', 3); assert.equal(word(), words[2]); g.press('seen');
  g.press('accuse'); g.press('talkBack'); g.press('accuse'); g.press('accused', 'tie'); assert(g.html().includes('id="clock"')); assert.deepEqual(lost(g), [0, 0, 0, 0]);
  g.press('accuse'); g.press('accused', 'tie'); assert.equal(lost(g).reduce((a, b) => a + b), 3);
}
for (const [answer, expected] of [['same', [0, 0]], ['differ', [1, 1]]]) { // そろえて！を2人で：ずれたら2人とも負け
  const g = boot(people(2));
  g.press('rules', 'itchi'); g.press('start'); g.press('ask'); g.press('askDone'); g.press('pair', answer); assert.deepEqual(lost(g), expected);
}
// ---------- 記録の守り ----------
{ // ゆっくり二度押ししても、次の人の秘密の画面や、結果を見ないままの次の回へ進まない
  const g = boot();
  g.press('rules', 'wolf'); g.press('start'); g.press('open'); g.press('seen');
  g.press('open', '', 450); assert(g.html().includes('渡してください')); g.press('open', '', 500); assert(g.html().includes('の言葉'));
  const m = boot(); m.press('rules', 'majority'); m.press('start'); each(m, i => { m.press('open'); m.press('choose', 0); m.press('chosen'); });
  m.press('majorityResult'); m.press('start', '', 600); assert(m.html().includes('全員一致'));
}
{ // ×と「戻る」では、確かめてからやめる。続けると、秘密の画面は本人に渡し直す
  const g = boot();
  g.press('rules', 'wolf'); g.press('start'); g.press('open'); g.press('pause'); assert(g.html().includes('途中です') && !g.html().includes('secret'));
  g.press('resume'); assert(g.html().includes('渡してください')); g.press('open'); g.goBack(); assert(g.html().includes('途中です')); g.press('home'); assert(g.html().includes('お酒は20歳から'));
  g.press('rules', 'wolf'); g.goBack(); assert(g.html().includes('お酒は20歳から'));
}
{ // 閉じて開き直しても、30分以内なら続きから。止めていた時間は数えない
  let g = boot();
  g.press('rules', 'wolf'); g.press('start'); each(g, () => { g.press('open'); g.press('seen'); }); g.press('talk');
  const { common } = g.state().now.g;
  const late = g.reopen(31 * 60000); assert(late.html().includes('お酒は20歳から'), '30分たっていたらホーム');
  g = g.reopen(60000); assert(g.html().includes('途中です')); g.press('resume'); assert(g.html().includes('id="clock"')); assert.equal(g.state().now.g.common, common);
  const left = g.state().now.g.until; g.press('pause'); g.wait(100000); g.press('resume'); assert(g.state().now.g.until - left >= 100000);
  g.press('accuse'); g.press('accused', 'tie'); g.press('accuse'); g.press('accused', 'tie'); const log = g.state().log.length;
  g = g.reopen(1000); assert(g.html().includes('みんなの言葉'), '結果はもう一度見られる'); assert.equal(g.state().log.length, log);
}
{ // お題爆弾：止めている間は爆発しない。開き直したら点火からやり直す
  const g = boot();
  g.press('rules', 'bakudan'); g.press('start'); g.press('light'); g.press('pause'); g.wait(300000); assert(g.html().includes('途中です'));
  const again = g.reopen(1000); again.press('resume'); assert(again.html().includes('passBomb'));
  const g2 = boot(); g2.press('rules', 'bakudan'); g2.press('start'); g2.press('light'); const r = g2.reopen(1000); r.press('resume'); assert(r.html().includes('点火する'));
}
{ // 壊れた記録でも開けて、遊べる。使える部分は残す
  const ok = { id: 1, name: 'ゆうき', lost: 2, sips: 1 };
  const bad = [null, 5, 'あ', [], { players: null }, { players: [] }, { players: {} }, { players: [null, ok] }, { log: null }, { log: [null, { game: 'なし', losers: [1] }, { game: 'card' }] }, { used: null }, { used: { ng: 3 } }, { custom: null }, { custom: { jikaku: 'あ' } },
    { wolf: null }, { wolf: { min: 'x', cat: 'なし' } }, { wolfed: null }, { rounds: 'x' }, { penalty: 'なし' }, { now: 1 }, { now: { screen: 'なし', g: {}, at: 1e12 } }, { now: { screen: 'talk', g: { game: 'wolf' }, at: 1e12 } }, { now: { screen: 'pause', g: { game: 'ng', back: 'なし' }, at: 1e12 } }];
  for (const text of ['{', ...bad.map(v => JSON.stringify(v))]) {
    const g = boot({ 'nomi-game-v1': text });
    assert(g.html().includes('お酒は20歳から'), '開けない: ' + text);
    g.press('edit'); g.press('add'); g.press('doneEdit'); g.press('rules', 'bakudan'); g.press('start'); g.press('light'); g.wait(120000); assert(g.html().includes('ドカーン')); g.press('home'); g.press('final');
  }
  const g = boot({ 'nomi-game-v1': JSON.stringify({ players: [ok, { id: 2, name: 'みさき' }], log: null, penalty: 'neta' }) });
  g.press('edit'); assert.deepEqual(g.state().players, [ok, { id: 2, name: 'みさき', lost: 0, sips: 0 }]); assert.equal(g.state().penalty, 'neta');
}
{ // 前に遊んでから12時間たったら、開いたままでも負けの数を0から始める
  const g = boot();
  g.press('rules', 'card'); g.press('start'); while (g.html().includes('data-a="flip"')) g.press('flip');
  g.press('home'); g.wait(11 * 3600000); g.returnTo(); assert(g.html().includes('負け1</i>')); g.wait(2 * 3600000); g.returnTo(); assert(!g.html().includes('負け1</i>'));
  g.press('rules', 'card'); g.press('start'); while (g.html().includes('data-a="flip"')) g.press('flip');
  g.wait(20 * 3600000); g.press('start'); assert.equal(g.state().log.length, 0, '次の日の最初の回から数え直す');
}
{ // 別のタブで遊んだ記録を、開いたままの古い画面が上書きしない
  const saved = {}, a = boot(saved), b = boot(saved);
  a.press('about'); b.press('rules', 'card'); b.press('start'); while (b.html().includes('data-a="flip"')) b.press('flip');
  b.press('home'); a.returnTo(); a.press('home'); assert.equal(a.state().log.length, 1); assert(a.html().includes('負け1</i>'));
}
{ // 参加者：外す、0に戻す、並べ替えるは、その場で元に戻せる。人数が足りなくて来たら、選んだゲームへ戻る
  const g = boot({ 'nomi-game-v1': JSON.stringify({ players: [{ id: 1, name: 'あ', lost: 3, sips: 0 }, { id: 2, name: 'い', lost: 1, sips: 0 }, { id: 3, name: 'う', lost: 0, sips: 0 }], rounds: 4 }) });
  g.press('edit'); g.press('reset'); assert.deepEqual(lost(g), [0, 0, 0]); g.press('restore'); assert.deepEqual(lost(g), [3, 1, 0]); assert.equal(g.state().rounds, 4);
  g.press('remove', 1); assert.equal(g.state().players.length, 2); g.press('restore'); assert.deepEqual(lost(g), [3, 1, 0]);
  g.press('up', 3); assert.deepEqual(g.state().players.map(p => p.id), [1, 3, 2]); g.press('remove', 3); g.press('doneEdit');
  g.press('rules', 'wolf'); g.press('edit'); g.press('add'); g.press('doneEdit'); assert(g.html().includes('3人ではじめる'));
}
{ // お題を足せなかったら理由を出し、文字は欄に残す。消しても元に戻せる
  const g = boot();
  g.press('odai'); g.type('寝坊しそう'); g.press('odaiAdd'); g.press('odaiAdd'); assert(g.html().includes('同じお題が') && g.html().includes('value="寝坊しそう"')); assert.equal(g.state().custom.jikaku.length, 1);
  g.press('odaiRemove', 0); assert.equal(g.state().custom.jikaku.length, 0); g.press('restore'); assert.deepEqual(g.state().custom.jikaku, ['寝坊しそう']);
  for (let i = 0; i < 50; i++) { g.type('お題' + i); g.press('odaiAdd'); } assert(g.html().includes('50個まで')); assert.equal(g.state().custom.jikaku.length, 50);
}
{ // 記録を残せないブラウザでは、そのことを伝える
  const g = boot({}, true); g.press('about'); g.press('home'); assert(g.html().includes('記録を残せません'));
  const old = boot(people(4), true);                // 前の記録は読めるが、新しく残せないとき
  old.press('rules', 'card'); old.press('start'); while (old.html().includes('data-a="flip"')) old.press('flip');
  old.press('home'); old.returnTo(); assert(old.html().includes('負け1</i>'), '離れて戻っても、今日の負けが消えない');
}
{ // 同じ回に、同じひとネタは2人に出ない
  const g = boot(people(12)); g.press('penalty', 'neta'); g.press('rules', 'kashira');
  for (let i = 0; i < 20; i++) { g.press('start'); g.press('ask'); g.press('askDone'); for (let id = 1; id <= 8; id++) g.press('pick', id); g.press('picked'); const texts = g.state().now.g.losers.map(l => l.text); assert.equal(new Set(texts).size, 8); }
}
for (const [picks, expected] of [[[0, 0, 0, 1], [0, 0, 0, 1]], [[0, 0, 1, 1], [0, 0, 0, 0]], [[1, 1, 1, 1], [0, 0, 0, 0]]]) { // 多数派
  const g = boot();
  g.press('rules', 'majority'); g.press('start');
  each(g, i => { g.press('open'); g.press('choose', 1 - picks[i]); g.press('choose', picks[i]); g.press('chosen'); });
  g.press('majorityResult'); assert.deepEqual(lost(g), expected);
}
{ // ピタリ止め：目標から一番遠い人が負け（press は押すたびに1.3秒進む）
  const g = boot();
  g.press('rules', 'stop'); g.press('start');
  const target = +g.html().match(/(\d+)秒ちょうど/)[1];
  each(g, i => { g.press('stopStart'); g.wait(target * 1000 - 1300 + [0, 300, -2500, 900][i]); g.press('stopNow'); });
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
