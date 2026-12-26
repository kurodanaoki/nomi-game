// 飲みゲーまとめ：画面とゲームの進行
// 仕組みは3段階のくり返し。
//   1. ボタンを押す → 2. actions の関数が状態 S を書き換える → 3. render() が S を見て画面を描き直す
// 「今どうなっているか」を S だけにまとめると、画面とデータが食い違いにくくなる。
{
  const app = document.getElementById('app');
  const { sign, face, ico } = ART;            // 絵の部品は art.js にある
  const SAVE_KEY = 'nomi-game-v1';

  let S = {
    screen: 'home',                       // 今の画面の名前（下の screens のどれか）
    players: ['1番さん', '2番さん', '3番さん', '4番さん'].map((name, i) => ({ id: i + 1, name, lost: 0, sips: 0 })),
    penalty: 'sip',                       // 罰ゲーム：sip=一口 / neta=ひとネタ / mix=おまかせ
    sound: true,
    rounds: 0,                            // 遊んだ回数。お冷タイムの判定に使う
    used: {},                             // 出したお題の番号。同じお題が続くのを防ぐ
    custom: { jikaku: [], bakudan: [] },  // 自分たちで足したお題
    log: [],                              // 今日の記録 [{ game, losers: [id] }]。結果発表で使う
    wolf: { min: 3, n: 1, cat: 'all' },   // ワードウルフの設定：話し合いの分数、ウルフの人数、言葉の分野
    wolfed: {},                           // だれが何回ウルフになったか。同じ人に偏らないようにするため
    kind: 'jikaku',                       // お題を足す画面で、どちらのゲームを開いているか
    g: null,                              // 遊んでいるゲームの途中経過
    nosave: false,                        // 記録を残せないブラウザなら true
    back: null,                           // 直前に消したもの。「元に戻す」で使う
    message: '', draft: ''                // 画面に1回だけ出す知らせと、書きかけのお題
  };

  const GAMES = {
    itchi: { title: 'そろえて！', min: 2, info: '2人から|1分', rules: [
      '「おでんの具といえば」のようなお題が出ます。相談はなしです。',
      '10秒たったら、「せーの」で全員同時に答えを言います。',
      '目標は全員一致。ほかの人とずれた答えを言った人が負けです。'] },
    kashira: { title: '頭文字', min: 3, info: '3人から|3分', rules: [
      '「か」から始まる「もらってうれしいもの」のように、頭文字とお題が出ます。',
      '30秒で1つ考え、順番に発表します。ひねった答えも大歓迎です。',
      '「せーの」で一番いいと思った答えの人を指さします。1票も入らなかった人が負けです。'] },
    jikaku: { title: '自覚ある？', min: 3, info: '3人から|3分', rules: [
      '「この中で一番〇〇なのは？」に、1人ずつ隠れて投票します。',
      '続けて「自分が1位になるか」も予想します。',
      '予想を外した人、つまり自覚がなかった人が負けです。1位でも予想が当たれば助かります。'] },
    bakudan: { title: 'お題爆弾', min: 2, info: '2人から|1分', rules: [
      'お題に合う答えを1つ言ったら、ボタンを押して次の人にスマホを渡します。',
      '爆発までの時間は毎回変わり、画面には出ません。',
      '爆発したときに持っていた人が負けです。前の人と同じ答えは使えません。'] },
    wolf: { title: 'ワードウルフ', min: 3, info: '3人から|5分', rules: [
      '1人ずつ言葉を見ます。少しだけ違う言葉を持つ「ウルフ」が混ざっています。',
      '自分がウルフかどうかは分かりません。言葉について話して探ります。',
      '多数決でウルフを当てます。見つかったウルフも、みんなの言葉を当てれば逆転勝ちです。'] },
    ng: { title: 'NGワード', min: 3, info: '3人から|5分', rules: [
      '1人に1つずつ、言ってはいけない言葉があります。自分の言葉だけは見られません。',
      'スマホを回して、ほかの人の言葉を確かめてから、5分間ふつうに話します。',
      '自分のNGワードを言った人はアウトです。残りの人で最後まで続け、アウトの人が全員負けになります。'] },
    majority: { title: '多数派', min: 3, info: '3人から|2分', rules: [
      '二択のどちらかを、1人ずつ隠れて選びます。',
      '自分の好みではなく「みんながどちらを選ぶか」を考えるのがこつです。',
      '少なかった方を選んだ人が負けです。同数か全員一致なら、だれも負けません。'] },
    stop: { title: 'ピタリ止め', min: 2, info: '2人から|2分', rules: [
      '決められた秒数ちょうどだと思ったところで、ボタンを押して止めます。',
      '時計は画面に出ません。結果は全員が終わってから発表します。',
      '一番ずれていた人が負けです。待っている人は、話しかけて邪魔してもかまいません。'] },
    card: { title: 'ドクロ札', min: 2, info: '2人から|1分', rules: [
      '伏せた札を、順番に1枚ずつめくります。',
      '1枚だけドクロが混ざっています。',
      'ドクロをめくった人が負けです。考えることがないので、疲れてきたころに向いています。'] }
  };

  // ---------- 小さな道具 ----------
  const rand = n => Math.floor(Math.random() * n);
  // 名前に < などが入っても、HTMLとして解釈させない
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const playerById = id => S.players.find(p => p.id === id);
  const nameOf = id => esc(playerById(id).name);

  // まだ出していないお題を1つ選ぶ。全部出し切ったら最初に戻る。now には、同じ回で配り終えたものを渡す（2人に同じものを配らないため）
  function draw(kind, now = []) {
    const list = ODAI[kind].concat(S.custom[kind] || []);
    const pick = () => list.map((_, i) => i).filter(i => !S.used[kind].includes(i) && !now.includes(list[i]));
    S.used[kind] = S.used[kind] || [];
    let rest = pick();
    if (!rest.length) { S.used[kind] = []; rest = pick(); }
    const i = rest[rand(rest.length)];
    S.used[kind].push(i);
    return list[i];
  }

  // ワードウルフの言葉の分野。「おまかせ」は、言葉の多い分野ほど選ばれやすくする
  const WOLF_CATS = { wolfFood: '食べもの', wolfPlace: '場所', wolfLife: '暮らし', wolfEvent: '行事と遊び' };
  function drawWolf() {
    if (S.wolf.cat !== 'all') return draw(S.wolf.cat);
    const pool = Object.keys(WOLF_CATS).flatMap(k => ODAI[k].map(() => k));
    return draw(pool[rand(pool.length)]);
  }
  // ウルフを選ぶ。なった回数が多い人ほど当たりにくいが、0にはならないので「さっきやったから違う」とは言い切れない
  const wolfCount = () => (S.wolf.n === 2 && S.players.length >= 6 ? 2 : 1);
  function pickWolves() {
    const rest = [...S.players], got = [];
    while (got.length < wolfCount()) {
      const weight = rest.map(p => 1 / (1 + (S.wolfed[p.id] || 0)) ** 2);
      let r = Math.random() * weight.reduce((a, b) => a + b);
      const i = Math.max(0, weight.findIndex(w => (r -= w) < 0));
      got.push(rest.splice(i, 1)[0].id);
    }
    got.forEach(id => { S.wolfed[id] = (S.wolfed[id] || 0) + 1; });
    return got;
  }
  // 頭文字。答えが見つかりにくい「ぬ」「る」などは入れない
  const KANA = [...'あいうえおかきくけこさしすせそたちつてとなにのはひふほまみむめもやゆよらりれわ'];

  // ---------- 記録 ----------
  // 名前と設定、遊んでいる途中のゲーム（now）を端末に残す。保存できない環境でも遊べるように try で囲む
  function save() {
    const { players, penalty, sound, used, rounds, custom, log, playedAt, wolf, wolfed } = S;
    const now = S.g && { screen: S.screen, g: S.g, at: Date.now() };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ players, penalty, sound, used, rounds, custom, log, playedAt, wolf, wolfed, now }));
      S.nosave = false;
    } catch { S.nosave = true; }
  }
  // 記録を読む。前の版のものや、壊れたものもありえるので、形の合うところだけを使う。合わなければ最初の値のままにする
  function load() {
    let kept = null;
    try { kept = localStorage.getItem(SAVE_KEY); } catch { S.nosave = true; }
    try { kept = JSON.parse(kept); } catch {}
    const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), array = v => Array.isArray(v) ? v : [];
    if (!isObj(kept)) return null;
    const players = array(kept.players).filter(p => isObj(p) && p.id > 0)
      .map(p => ({ id: +p.id, name: String(p.name || '').trim() || p.id + '番さん', lost: +p.lost || 0, sips: +p.sips || 0 }));
    if (players.length) S.players = players;
    S.log = array(kept.log).filter(l => isObj(l) && GAMES[l.game] && Array.isArray(l.losers));
    for (const kind in S.custom) S.custom[kind] = array(kept.custom?.[kind]).filter(t => t && typeof t === 'string');
    for (const kind in ODAI) S.used[kind] = array(kept.used?.[kind]);
    for (const p of S.players) S.wolfed[p.id] = +kept.wolfed?.[p.id] || 0;
    S.rounds = +kept.rounds || 0;
    S.playedAt = +kept.playedAt || 0;
    if (['sip', 'neta', 'mix'].includes(kept.penalty)) S.penalty = kept.penalty;
    if (typeof kept.sound === 'boolean') S.sound = kept.sound;
    if (kept.wolf?.min > 0) S.wolf.min = +kept.wolf.min;
    if (kept.wolf?.n > 0) S.wolf.n = +kept.wolf.n;
    if (WOLF_CATS[kept.wolf?.cat]) S.wolf.cat = kept.wolf.cat;
    return kept.now;
  }
  // 消す前や負けを数える前の控え。「元に戻す」「記録を取り消す」はこれを書き戻す
  const copy = (text = '') => JSON.parse(JSON.stringify({ text, players: S.players, rounds: S.rounds, log: S.log, wolfed: S.wolfed, custom: S.custom }));
  function putBack({ players, rounds, log, wolfed, custom }) {
    players.forEach(p => { p.name = playerById(p.id)?.name || p.name; });   // 控えた後に直した名前は残す
    Object.assign(S, { players, rounds, log, wolfed, custom });
  }
  function clearNight() { S.players.forEach(p => { p.lost = 0; p.sips = 0; }); S.rounds = 0; S.log = []; S.wolfed = {}; }
  // 前に遊んでから12時間たっていたら別の日とみなし、負けた回数を0から始める
  function newNight() { if (S.playedAt && Date.now() - S.playedAt > 12 * 3600000) { clearNight(); S.playedAt = 0; } }

  // 音はファイルを使わず、その場で波形を作って鳴らす
  let audio;
  function unlockAudio() { // ブラウザの決まりで、最初の音はボタン操作の中で準備する必要がある
    try { audio = audio || new AudioContext(); audio.resume().catch(() => {}); } catch {}
  }
  function beep(freq, sec, type = 'square') {
    if (!S.sound || !audio) return;
    const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    v.gain.setValueAtTime(.2, t); v.gain.exponentialRampToValueAtTime(.001, t + sec);
    o.connect(v).connect(audio.destination); o.start(t); o.stop(t + sec);
  }

  // 遊んでいる間に画面が暗くならないようにする。対応していない端末では何もしない
  let awake = null;
  async function keepAwake(on) {
    try {
      if (on && !awake) { awake = await navigator.wakeLock.request('screen'); awake.addEventListener('release', () => { awake = null; }); }
      if (!on && awake) awake.release();
    } catch {}
  }

  // ---------- 勝敗と罰ゲーム ----------
  // 負けた人のidの配列を受け取り、罰を決めて結果画面へ進む
  function finish(losers) {
    S.g.before = copy();                  // 取り消し用
    S.rounds++;
    const neta = [];
    S.g.losers = losers.map(id => {
      const p = playerById(id);
      let kind = S.penalty === 'mix' ? (rand(2) ? 'sip' : 'neta') : S.penalty;
      if (p.sips >= 2) kind = 'neta';     // 一口が2回続いた人は、次は飲まない罰にする
      p.lost++;
      p.sips = kind === 'sip' ? p.sips + 1 : 0;
      if (kind === 'neta') neta.push(draw('hitoneta', neta));
      return { id, text: kind === 'sip' ? '好きな飲みものを一口' : neta.at(-1) };
    });
    // 負けなかった人は「続けて一口」の数を0に戻す
    S.players.forEach(p => { if (!losers.includes(p.id)) p.sips = 0; });
    S.log.push({ game: S.g.game, losers });
    S.playedAt = Date.now();
    S.g.water = S.rounds % 4 === 0;
    S.g.fresh = true;                     // 爆発の演出を1回だけ出すための印
    S.screen = 'result';
  }

  // ---------- 途中でやめる・続ける ----------
  // まだだれも何もしていない画面と、終わった画面では、確かめずにやめてよい
  const nothingToLose = () => ['rules', 'askReady', 'bombReady', 'result'].includes(S.screen);
  // 続けるときに、元の画面ではなくこちらへ戻す。秘密の画面は本人に渡し直し、数えている途中の時計は数え直す
  const RETURN = { vote: 'pass', predict: 'pass', word: 'pass', ngShow: 'pass', choose: 'pass', stopRun: 'stopReady' };
  const TALK = { wolf: 'talk', ng: 'ngTalk' };   // 会話の画面。言葉を見直した人は、ここへ戻る

  // ---------- ボタンを押したときの処理 ----------
  const actions = {
    home() { S.screen = 'home'; S.g = null; newNight(); },
    pause() { S.g.back = S.screen; S.g.pausedAt = Date.now(); S.screen = 'pause'; },
    resume() {
      const g = S.g, stopped = Date.now() - g.pausedAt;
      if (g.until) { g.until += stopped; g.from += stopped; }   // 止めていた分だけ、終わる時刻を延ばす
      S.screen = g.peek || g.back === 'who' ? TALK[g.game] : RETURN[g.back] || g.back;
      g.peek = null;
    },
    restore() { putBack(S.back); S.back = null; },
    edit() { S.screen = 'edit'; },
    about() { S.screen = 'about'; },
    final() { S.screen = 'final'; },
    async share() {
      const text = finalText();
      try {
        if (navigator.share) return await navigator.share({ text });
        await navigator.clipboard.writeText(text);
        S.message = 'コピーしました。LINEなどに貼り付けて送れます。';
      } catch (e) {
        if (e.name === 'AbortError') return;       // 送る先を選ばずに閉じただけ
        S.message = '送れませんでした。この画面を撮って送ってください。';
      }
      if (S.screen === 'final') show(false, 'share', '');
    },

    // 自分たちのお題
    odai() { S.screen = 'odai'; S.draft = ''; },
    odaiKind(v) { S.kind = v; },
    odaiAdd() {
      const text = document.getElementById('new-odai').value.trim().slice(0, 30), list = S.custom[S.kind];
      S.draft = text;                       // 足せなかったときは、書いた文字を欄に残す
      if (!text) S.message = 'お題を入れてから押してください。';
      else if (list.length >= 50) S.message = 'お題は50個までです。どれかを消すと足せます。';
      else if (list.includes(text) || ODAI[S.kind].includes(text)) S.message = '同じお題がもうあります。';
      else { list.push(text); S.draft = ''; }
    },
    odaiRemove(i) {
      S.back = copy(`「${S.custom[S.kind][i]}」を消しました`);
      S.custom[S.kind].splice(+i, 1); S.used[S.kind] = [];
    },

    // 参加人数で遊べるゲームから、直前と違うものを1つ選ぶ
    omakase() {
      const last = S.log.at(-1)?.game;
      const able = Object.keys(GAMES).filter(k => S.players.length >= GAMES[k].min && k !== last);
      actions.rules(able[rand(able.length)]);
    },
    penalty(v) { S.penalty = v; },
    sound() { S.sound = !S.sound; unlockAudio(); },
    add() {
      const id = Math.max(0, ...S.players.map(p => p.id), ...S.log.flatMap(l => l.losers)) + 1; // 外した人の番号は使い回さない
      S.players.push({ id, name: id + '番さん', lost: 0, sips: 0 });
    },
    remove(id) {
      if (S.players.length <= 2) return;
      S.back = copy(`${playerById(+id).name}を外しました`);
      S.players = S.players.filter(p => p.id !== +id);
    },
    up(id) { const i = S.players.findIndex(p => p.id === +id); S.players.splice(i - 1, 0, ...S.players.splice(i, 1)); },
    reset() { S.back = copy('負けた回数を0にしました'); clearNight(); },
    wolfMin(v) { S.wolf.min = +v; },
    wolfN(v) { S.wolf.n = +v; },
    wolfCat(v) { S.wolf.cat = v; },
    doneEdit() { S.screen = S.g ? 'rules' : 'home'; },   // 人数が足りなくて来たときは、選んだゲームへ戻る
    rules(game) { S.screen = 'rules'; S.g = { game }; },
    start() {
      const game = S.g.game;
      newNight();
      S.g = { game, turn: 0 };            // turn = 今スマホを持つ人が何番目か
      if (game === 'jikaku') { S.g.q = esc(draw('jikaku')); S.g.votes = []; S.screen = 'pass'; }
      if (game === 'bakudan') { S.g.q = esc(draw('bakudan')); S.g.turn = rand(S.players.length); S.screen = 'bombReady'; }
      if (game === 'wolf') {
        const pair = drawWolf(), swap = rand(2);   // どちらの言葉がウルフ側になるかも毎回変える
        S.g.common = pair[swap]; S.g.odd = pair[1 - swap];
        S.g.wolves = pickWolves();
        S.screen = 'pass';
      }
      if (game === 'itchi' || game === 'kashira') S.screen = 'askReady';
      if (game === 'ng') {
        const words = [];
        S.players.forEach(() => words.push(draw('ng', words)));
        S.g.words = S.players.map((p, i) => ({ id: p.id, word: words[i] }));
        S.g.out = [];                       // 言ってしまった人
        S.screen = 'pass';
      }
      if (game === 'majority') { S.g.pair = draw('futataku'); S.g.picks = []; S.screen = 'pass'; }
      if (game === 'stop') { S.g.target = 5 + rand(8); S.g.times = []; S.screen = 'stopReady'; }
      if (game === 'card') {
        const n = Math.min(12, S.players.length * 2 + 1);
        S.g.cards = Array(n).fill(false); S.g.skull = rand(n); S.g.turn = rand(S.players.length); S.screen = 'cards';
      }
    },
    open() { S.screen = { jikaku: 'vote', wolf: 'word', ng: 'ngShow', majority: 'choose' }[S.g.game]; },

    // そろえて！と頭文字。どちらも「考える → 一斉に言う → 負けた人を選ぶ」の順に進む
    ask() {                                 // お題と秒読みを同時に出す。先に見えると、時間の決まりが意味を持たない
      S.g.q = draw(S.g.game);
      if (S.g.game === 'kashira') S.g.kana = KANA[rand(KANA.length)];
      S.g.until = Date.now() + (S.g.kana ? 30000 : 10000);
      S.g.picked = [];
      S.screen = 'think';
    },
    askDone() { S.screen = 'pick'; },
    pick(id) { toggle(S.g.picked, +id); },
    pair(v) { finish(v === 'same' ? [] : S.players.map(p => p.id)); },   // 2人なら「ずれた人」は選べないので、2人とも負け
    picked() {
      S.g.all = S.g.picked.length === S.players.length;   // 全員ばらばらなら、だれか1人のせいではないので引き分け
      finish(S.g.all ? [] : S.g.picked);
    },

    // 言葉を覚える（ワードウルフとNGワード）。会話が始まってからも、自分の分を見直せる
    seen() { if (S.g.peek) { S.g.peek = null; S.screen = TALK[S.g.game]; } else nextPerson(S.g.game === 'ng' ? 'ngReady' : 'talkReady'); },
    peek() { S.screen = 'who'; },
    who(id) { S.g.peek = +id; actions.open(); },

    // NGワード
    ngTalk() { S.g.until = Date.now() + 300000; S.screen = 'ngTalk'; },
    ngSaid(id) { toggle(S.g.out, +id); },
    ngEnd() { finish(S.g.out); },

    // 多数派
    choose(v) { S.g.pick = +v; },
    chosen() { S.g.picks.push({ id: S.players[S.g.turn].id, v: S.g.pick }); S.g.pick = null; nextPerson('majorityReady'); },
    majorityResult() {
      const side = v => S.g.picks.filter(p => p.v === v).map(p => p.id);
      const [a, b] = [side(0), side(1)];
      finish(a.length === b.length ? [] : a.length < b.length ? a : b);   // 全員一致なら、少ない方は0人
    },

    // ピタリ止め
    stopStart() { S.g.from = Date.now(); S.screen = 'stopRun'; },
    stopNow() {
      S.g.times.push({ id: S.players[S.g.turn].id, ms: Date.now() - S.g.from });
      S.g.turn++;
      S.screen = S.g.turn < S.players.length ? 'stopReady' : 'stopDone';
    },
    stopResult() {
      const gap = t => Math.abs(t.ms - S.g.target * 1000);
      S.g.times.sort((a, b) => gap(a) - gap(b));
      const worst = gap(S.g.times.at(-1));
      finish(S.g.times.filter(t => gap(t) === worst).map(t => t.id));
    },

    // ドクロ札
    flip(i) {
      if (S.g.cards[i]) return;
      S.g.cards[i] = true;
      if (+i === S.g.skull) { beep(70, 1, 'sawtooth'); try { navigator.vibrate?.(400); } catch {} finish([S.players[S.g.turn].id]); }
      else { beep(660, .08, 'triangle'); S.g.turn = (S.g.turn + 1) % S.players.length; }
    },

    // 自覚ある？
    vote(id) { S.g.pick = +id; S.screen = 'predict'; },
    revote() { S.screen = 'vote'; },
    predict(v) {
      S.g.votes.push({ by: S.players[S.g.turn].id, to: S.g.pick, me: v === 'yes' });
      nextPerson('jikakuReady');
    },
    jikakuResult() {
      const count = id => S.g.votes.filter(v => v.to === id).length;
      const max = Math.max(...S.players.map(p => count(p.id)));
      S.g.counts = S.players.map(p => ({ id: p.id, n: count(p.id) })).sort((a, b) => b.n - a.n);
      S.g.tops = S.g.counts.filter(c => c.n === max).map(c => c.id);   // 同数なら全員1位
      // 「1位になる」という予想と、実際に1位かどうかが食い違った人が負け
      finish(S.g.votes.filter(v => v.me !== S.g.tops.includes(v.by)).map(v => v.by));
    },

    // お題爆弾
    redraw() { S.g.q = esc(draw('bakudan')); },
    light() {
      S.g.from = Date.now();
      S.g.until = S.g.from + (15 + S.players.length * 3 + rand(25)) * 1000;
      S.screen = 'bomb';
    },
    passBomb() { S.g.turn = (S.g.turn + 1) % S.players.length; },

    // ワードウルフ
    talk() { S.g.until = Date.now() + S.wolf.min * 60000; S.screen = 'talk'; },
    more() { S.g.until = Math.max(S.g.until, Date.now()) + 60000; },
    accuse() { S.screen = 'accuse'; },
    talkBack() { S.screen = 'talk'; },
    accused(id) {
      if (id === 'tie' && !S.g.tied) { S.g.tied = true; S.g.until = Date.now() + 60000; S.screen = 'talk'; }   // 1回目の同数は、話して投票し直す
      else if (S.g.wolves.includes(+id)) { S.g.caught = +id; S.screen = 'chance'; }
      else { S.g.note = id === 'tie' ? '票が割れたので、ウルフの勝ち' : nameOf(+id) + 'はウルフではありませんでした'; wolfWins(); }
    },
    guess(v) {
      if (v === 'yes') { S.g.note = 'ウルフの逆転勝ち'; wolfWins(); }
      else { S.g.note = 'みんなの勝ち'; finish(S.g.wolves); }
    },

    // 結果の画面で、この回の記録を取り消す。もう一度押すと元に戻る
    undo() { const now = copy(); putBack(S.g.before); S.g.before = now; S.g.undone = !S.g.undone; }
  };
  function toggle(list, id) { const at = list.indexOf(id); at < 0 ? list.push(id) : list.splice(at, 1); }
  function wolfWins() { finish(S.players.map(p => p.id).filter(id => !S.g.wolves.includes(id))); }
  // 次の人へ回す。全員が終わったら、指定した画面へ進む
  function nextPerson(after) {
    S.g.turn++;
    S.screen = S.g.turn < S.players.length ? 'pass' : after;
  }

  // ---------- 画面の部品 ----------
  const btn = (text, action, value = '', cls = '') =>
    `<button class="btn ${cls}" data-a="${action}" data-v="${value}">${text}</button>`;
  const bar = (title, action, icon, label) => `<div class="bar-top"><button data-a="${action}" data-v="" aria-label="${label}">${ico(icon)}</button>${title}</div>`;
  const head = () => bar(`<b>${GAMES[S.g.game].title}</b>`, nothingToLose() ? 'home' : 'pause', 'close', 'やめる'); // 遊んでいる間の上の帯
  const page = title => bar(`<h1 tabindex="-1">${title}</h1>`, 'home', 'back', '戻る');       // 設定などの上の帯
  // 名前のボタン。picked を渡すと、選んだ人に色が付く
  const names = (action, list, picked) => `<div class="grid faces">${list.map(p => `<button class="btn" data-a="${action}" data-v="${p.id}" ${picked ? `aria-pressed="${picked.includes(p.id)}"` : ''}>${face(p.id)}<span>${esc(p.name)}</span></button>`).join('')}</div>`;
  const told = () => `<p class="told" role="status">${esc(S.message)}</p>`;
  const restore = () => S.back ? `<div class="paper back" role="status"><span>${esc(S.back.text)}</span>${btn('元に戻す', 'restore')}</div>` : '';
  const who = (id, small = '') => `<span class="who">${face(id)}<span>${nameOf(id)}${small && `<span class="small">${small}</span>`}</span></span>`;
  const turn = () => S.players[S.g.turn];
  const fact = g => { const [n, t] = g.info.split('|'); return `<p class="fact">${ico('people')}${n}${ico('clock')}約${t}</p>`; };
  // 負けた回数を「正」の字で表す。1画ずつの線を、回数の分だけ描く
  const STROKES = ['M3 3H17', 'M10 3V17', 'M10 10H16', 'M5 9V17', 'M2 17H18'];
  function tally(n) {
    let html = '';
    for (let left = n; left > 0; left -= 5)
      html += `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${STROKES.slice(0, left).join('')}"/></svg>`;
    return `<span class="tally" role="img" aria-label="負け${n}回">${html || '<span class="small">負けなし</span>'}</span>`;
  }
  const seg = (action, now, items) => `<div class="seg">${items.map(([v, t]) =>
    `<button data-a="${action}" data-v="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;

  const wolfSettings = () => `<section class="paper settings"><p class="label">言葉の分野</p>
        <div class="chips">${[['all', 'おまかせ'], ...Object.entries(WOLF_CATS)].map(([k, t]) => `<button data-a="wolfCat" data-v="${k}" aria-pressed="${S.wolf.cat === k}">${t}</button>`).join('')}</div>
        <p class="label">話し合い</p>${seg('wolfMin', String(S.wolf.min), [['2', '2分'], ['3', '3分'], ['5', '5分']])}
        ${S.players.length >= 6 ? `<p class="label">ウルフの人数</p>${seg('wolfN', String(wolfCount()), [['1', '1人'], ['2', '2人']])}` : ''}</section>`;
  const topic = () => `<div class="paper topic">${S.g.kana ? `<b class="kana">${S.g.kana}</b><p>から始まる</p>` : ''}<h1 tabindex="-1" class="big">${S.g.q}</h1></div>`;

  // ---------- 画面ごとのHTML ----------
  const screens = {
    home: () => `
      <div class="bar-top home"><h1 tabindex="-1">飲みゲーまとめ</h1>
        <button data-a="sound" data-v="" aria-label="${S.sound ? '音を消す' : '音を出す'}">${ico(S.sound ? 'sound' : 'mute')}</button>
        <button data-a="about" data-v="" aria-label="使い方と記録の扱い">${ico('help')}</button></div>
      <div class="crew">${S.players.map(p => `<button data-a="edit" data-v="" aria-label="${esc(p.name)}、負け${p.lost}回。参加者を編集">${face(p.id)}<span>${esc(p.name)}</span><i>${p.lost ? `負け${p.lost}` : ''}</i></button>`).join('')}
        <button class="edit-crew" data-a="edit" data-v=""><i class="add">${ico('pen')}</i><span>編集</span></button></div>
      ${S.nosave ? '<p class="age">このブラウザには記録を残せません。閉じると、名前と負けた回数は消えます。</p>' : ''}
      <p class="age">お酒は20歳から。ソフトドリンクでも遊べます。</p>
      <div class="games">${Object.entries(GAMES).map(([k, g]) => `<button data-a="rules" data-v="${k}" aria-label="${g.title}">${sign(k)}${fact(g)}</button>`).join('')}
        <button data-a="omakase" data-v="" aria-label="おまかせ">${sign('omakase')}<p class="fact">${ico('people')}人数に合わせて選ぶ</p></button></div>
      <section class="paper"><p class="label" style="margin-bottom:8px">負けた人の罰ゲーム</p>
        ${seg('penalty', S.penalty, [['sip', '一口'], ['neta', 'ひとネタ'], ['mix', 'おまかせ']])}
        <p class="small" style="margin-top:8px">「一口」は好きな飲みもので。飲めない人にすすめない、一気飲みはしない、飲んだら運転しない。</p></section>
      <div class="paper list">
        ${S.log.length ? `<button data-a="final" data-v="">${ico('cup')}今日の結果発表${ico('go')}</button>` : ''}
        <button data-a="odai" data-v="">${ico('plus')}お題を足す${ico('go')}</button></div>`,

    about: () => `
      ${page('使い方と記録の扱い')}
      <section class="paper"><h2>お酒について</h2><p>20歳未満の飲酒は法律で禁止されています。妊娠中や授乳中の人、薬を飲んでいる人、運転する人も、お酒なしで遊んでください。具合の悪い人がいたら、すぐにゲームをやめてください。</p></section>
      <section class="paper"><h2>保存するもの</h2><p>参加者の名前、負けた回数、設定、自分たちで足したお題、遊んだゲームの記録と途中経過を、このスマホのブラウザの中だけに保存します。作った人にも、ほかの人にも送られません。ブラウザのサイトデータを消すと、記録も消えます。</p></section>
      <section class="paper"><h2>外部との通信</h2><p>ページの配信にGitHub PagesまたはCloudflare、題字の表示にGoogle Fontsを使っています。そのとき、IPアドレスなどの接続情報がそれぞれの会社に届きます。</p></section>
      <section class="paper"><h2>音が鳴らないとき</h2><p>iPhoneは、本体の消音モードを解除して音量を上げてください。</p></section>
      ${/^https:\/\//.test(CONTACT_URL) ? `<p><a href="${esc(CONTACT_URL)}" target="_blank" rel="noopener">問い合わせ</a></p>` : ''}
`,

    odai() {
      const list = S.custom[S.kind];
      return `${page('お題を足す')}
        ${seg('odaiKind', S.kind, [['jikaku', '自覚ある？'], ['bakudan', 'お題爆弾']])}
        <section class="paper"><p>${S.kind === 'jikaku' ? '「この中で一番、〇〇なのは？」の〇〇に入る言葉' : '1人1つずつ答えられるお題'}</p>
          <div class="edit" style="margin-top:8px"><input id="new-odai" maxlength="30" aria-label="新しいお題" value="${esc(S.draft)}" placeholder="${S.kind === 'jikaku' ? '例：ゼミに遅刻しそう' : '例：大学にあるもの'}" autocomplete="off" enterkeyhint="done">${btn('足す', 'odaiAdd')}</div>${told()}
          ${list.map((t, i) => `<div class="row"><b>${esc(t)}</b>${btn('消す', 'odaiRemove', i)}</div>`).join('') || '<p class="small">まだありません。50個まで足せます。</p>'}</section>${restore()}
        <p class="small">人の見た目や、言われて傷つくことは避けてください。</p>`;
    },

    final() {
      const rank = ranking(), most = rank[0].lost;
      return `${page('今日の結果発表')}
        <section class="paper" style="text-align:center"><p>${S.log.length}回遊んで、一番負けたのは</p>
          <div style="display:flex;justify-content:center;margin:12px 0 6px">${rank.filter(p => p.lost === most && most).slice(0, 4).map(p => face(p.id).replace('class="face"', 'class="face" style="width:72px;height:72px;margin:0 -4px"')).join('')}</div>
          <p class="big">${rank.filter(p => p.lost === most && most).map(p => esc(p.name)).join('、') || 'いません'}</p></section>
        <section class="paper">${rank.map(p => `<div class="row">${who(p.id, title(p, rank))}${tally(p.lost)}</div>`).join('')}</section>
        <p class="water">${ico('glass')}帰る前に、全員で水を1杯どうぞ</p>
        ${told()}${btn('結果を送る', 'share', '', 'main')}`;
    },

    edit: () => `${bar('<h1 tabindex="-1">参加者</h1>', 'doneEdit', 'back', '戻る')}
      <section class="paper"><div class="label">人数<div class="count">
          <button class="btn" data-a="remove" data-v="${S.players.at(-1).id}" aria-label="1人減らす" ${S.players.length > 2 ? '' : 'disabled'}>−</button><b>${S.players.length}人</b>
          <button class="btn" data-a="add" data-v="" aria-label="1人増やす" ${S.players.length < 12 ? '' : 'disabled'}>＋</button></div></div></section>
      ${restore()}<section class="paper">${S.players.map((p, i) => `<div class="edit">${face(p.id)}
        <input id="name-${p.id}" data-id="${p.id}" value="${p.name === p.id + '番さん' ? '' : esc(p.name)}" placeholder="${p.id}番さん" maxlength="10" aria-label="${i + 1}人目の名前" autocomplete="off" enterkeyhint="next">
        ${i ? `<button class="out" data-a="up" data-v="${p.id}" aria-label="${esc(p.name)}を1つ上へ">${ico('up')}</button>` : '<i class="out"></i>'}
        ${S.players.length > 2 ? `<button class="out" data-a="remove" data-v="${p.id}" aria-label="${esc(p.name)}を外す">${ico('close')}</button>` : ''}</div>`).join('')}
        <p class="small">上から座っている順に並べてください。「お題爆弾」はこの順に回ります。</p></section>
      ${btn('決定', 'doneEdit', '', 'main')}<div class="links"><button class="link" data-a="reset" data-v="">負けた回数を0に戻す</button></div>`,

    rules() {
      const g = GAMES[S.g.game], enough = S.players.length >= g.min;
      return `${bar(`<h1 tabindex="-1">${g.title}</h1>`, 'home', 'back', '戻る')}<div class="rules" style="flex:1;display:grid;gap:14px;align-content:start">${sign(S.g.game)}
        ${fact(g)}<div class="paper" style="padding-block:4px"><ol>${g.rules.map(r => `<li>${r}</li>`).join('')}</ol></div>${S.g.game === 'wolf' ? wolfSettings() : ''}</div>
        ${enough ? btn(`${S.players.length}人ではじめる`, 'start', '', 'main')
          : `<p>このゲームは${g.min}人から遊べます。</p>${btn('参加者を追加', 'edit', '', 'main')}`}`;
    },

    // ×や「戻る」を押したときと、途中で閉じてから開き直したときの画面
    pause: () => `<div class="bar-top"><b>${GAMES[S.g.game].title}</b></div><div class="mid"><h1 tabindex="-1">ゲームの途中です</h1><p>やめると、この回は記録に残りません。</p></div>
      <div class="links"><button class="link" data-a="home" data-v="">やめる</button><button class="link" data-a="start" data-v="">新しく始め直す</button></div>${btn('続ける', 'resume', '', 'main')}`,

    // 秘密の画面の前に必ずはさみ、前の人に中身が見えないようにする
    pass: () => `${head()}<div class="mid pass">${face(turn().id)}<div><h1 tabindex="-1">${esc(turn().name)}</h1><p>にスマホを渡してください</p></div>
      <p class="small">${S.g.turn + 1}人目／${S.players.length}人　ほかの人は画面を見ないでください</p></div>${btn('受け取った', 'open', '', 'main')}`,

    vote: () => `${head()}<div class="mid"><div class="paper"><p>この中で一番</p><h1 tabindex="-1" class="big">${S.g.q}</h1><p>なのは？</p></div>
      ${names('vote', S.players.filter((_, i) => i !== S.g.turn))}</div>`,
    predict: () => `${head()}<div class="mid"><p>「${S.g.q}」で</p><h1 tabindex="-1">自分が1位に選ばれると思う？</h1>
      <div class="grid">${btn('選ばれる', 'predict', 'yes')}${btn('選ばれない', 'predict', 'no')}</div></div><div class="links"><button class="link" data-a="revote" data-v="">投票をやり直す</button></div>`,
    jikakuReady: () => `${head()}<div class="mid"><h1 tabindex="-1">全員の投票が終わりました</h1><p>スマホを真ん中に置いて、みんなで見てください。</p></div>
      ${btn('結果を見る', 'jikakuResult', '', 'main')}`,

    ngShow() {
      const me = S.g.peek || S.players[S.g.turn].id;
      return `${head()}<div class="mid"><h1 tabindex="-1">ほかの人のNGワード</h1><div class="paper">${S.g.words.map(w =>
        `<div class="row">${who(w.id)}<span class="pop">${w.id === me ? '？（あなた）' : esc(w.word)}</span></div>`).join('')}</div>
        <p>声に出さないでください。後で見直せます。</p></div>${btn('隠す', 'seen', '', 'main')}`;
    },
    ngReady: () => `${head()}<div class="mid"><h1 tabindex="-1">全員が確かめました</h1><p>ここから5分間、ふつうに話します。</p></div>${btn('会話をはじめる', 'ngTalk', '', 'main')}`,
    ngTalk() {
      const { out, words } = S.g, left = S.players.length - out.length;
      return `${head()}<div class="mid"><h1 tabindex="-1">${left === 1 ? '残り1人！' : '言った人の名前を押す'}</h1><div class="clock" id="clock"></div>
      ${names('ngSaid', S.players, out)}
      <p role="status">${out.length ? 'アウト：' + out.map(id => `${nameOf(id)}「${words.find(w => w.id === id).word}」`).join('、') : ''}</p></div>
      ${btn('言葉を見直す', 'peek')}${btn(out.length ? `${out.length}人アウトで終わる` : 'だれも言わずに終わった', 'ngEnd', '', out.length ? 'main' : '')}`;
    },
    who: () => `${head()}<div class="mid"><h1 tabindex="-1">見るのはだれ？</h1><p>自分の名前を押してください。ほかの人は画面を見ないでください。</p>${names('who', S.players)}</div>`,

    choose: () => `${head()}<div class="mid"><h1 tabindex="-1">多そうなのは、どっち？</h1>
      <div class="versus">${S.g.pair.map((t, i) => `<button data-a="choose" data-v="${i}" aria-pressed="${S.g.pick === i}">${t}</button>`).join('')}</div></div>
      <button class="btn main" data-a="chosen" data-v="" ${S.g.pick == null ? 'disabled' : ''}>これで決定</button>`,
    majorityReady: () => `${head()}<div class="mid"><h1 tabindex="-1">全員が選びました</h1><p>スマホを真ん中に置いて、みんなで見てください。</p></div>${btn('結果を見る', 'majorityResult', '', 'main')}`,

    stopReady: () => `${head()}<div class="mid"><div class="paper"><p>目標</p><h1 tabindex="-1" class="big">${S.g.target}秒ちょうど</h1></div><p><span class="turn">${face(turn().id)}次は${esc(turn().name)}</span></p><p class="small">画面が変わった瞬間から数えます。</p></div>${btn('数えはじめる', 'stopStart', '', 'main')}`,
    stopRun: () => `${head()}<div class="mid"><p class="turn">${face(turn().id)}${esc(turn().name)}</p><h1 tabindex="-1">${S.g.target}秒だと思ったら</h1>
      <button class="stop-btn pop" data-a="stopNow" data-v="">止める</button></div>`,
    stopDone: () => `${head()}<div class="mid"><h1 tabindex="-1">全員が終わりました</h1></div>${btn('結果を見る', 'stopResult', '', 'main')}`,

    cards: () => `${head()}<div class="mid"><h1 tabindex="-1" class="turn">${face(turn().id)}${esc(turn().name)}がめくる</h1>
      <div class="deck">${S.g.cards.map((open, i) => open ? `<div class="card open" role="img" aria-label="安全な札">${ico('check')}</div>`
        : `<button class="card" data-a="flip" data-v="${i}" aria-label="${i + 1}枚目の札"></button>`).join('')}</div>
      <p class="small">残り${S.g.cards.filter(c => !c).length}枚のうち、1枚がドクロ</p></div>`,

    askReady: () => `${head()}<div class="mid">${S.g.game === 'kashira' ? '<h1 tabindex="-1">30秒で答えを1つ考える</h1><p>頭文字とお題が出ます。答えは口に出さないでください。</p>'
      : '<h1 tabindex="-1">10秒後に「せーの」で言う</h1><p>お題が出ます。相談はなし。みんなが言いそうな答えを考えます。</p>'}</div>
      ${btn('はじめる', 'ask', '', 'main')}`,
    think: () => `${head()}<div class="mid">${topic()}<div class="clock" id="clock" data-end="${S.g.kana ? '発表！' : 'せーの！'}"></div></div>
      ${btn(S.g.kana ? '全員、発表した' : '全員、言った', 'askDone', '', 'main')}${btn('お題を変える', 'ask')}`,
    pick: () => S.g.game === 'itchi' && S.players.length === 2 ? `${head()}<div class="mid"><h1 tabindex="-1">2人の答えは？</h1>
      <div class="grid">${btn('そろった', 'pair', 'same')}${btn('ずれた', 'pair', 'differ')}</div></div>` : `${head()}<div class="mid"><h1 tabindex="-1">${S.g.kana ? '1票も入らなかったのは？' : 'ずれた答えを言ったのは？'}</h1>
      <p>${S.g.kana ? '「せーの」で、一番いいと思った答えの人を指さします。自分はさせません。' : '一番多かった答えと違う人を、全員押してください。'}</p>
      ${names('pick', S.players, S.g.picked)}</div>
      ${btn(S.g.picked.length ? `この${S.g.picked.length}人で決定` : S.g.kana ? '全員に票が入った' : '全員そろった！', 'picked', '', 'main')}`,

    bombReady: () => `${head()}<div class="mid"><div class="paper"><p>お題</p><h1 tabindex="-1" class="big">${S.g.q}</h1></div>
      <p><span class="turn">${face(turn().id)}最初は${esc(turn().name)}</span></p></div>${btn('点火する', 'light', '', 'main')}${btn('お題を変える', 'redraw')}`,
    bomb: () => `<div class="paper fuse"><button class="out quit" data-a="pause" data-v="" aria-label="やめる">${ico('close')}</button><p class="big" style="font-size:22px">${S.g.q}</p><h1 tabindex="-1" class="turn" style="margin-top:8px;font-size:20px">${face(turn().id)}${esc(turn().name)}</h1></div>
      <div class="mid">${ART.bomb}</div>
      <button class="btn main huge" data-a="passBomb">言えた！<br>${esc(S.players[(S.g.turn + 1) % S.players.length].name)}に渡す</button>`,

    word() {
      const me = S.g.peek || S.players[S.g.turn].id;
      return `${head()}<div class="mid"><p class="turn">${face(me)}${nameOf(me)}の言葉</p><div class="paper secret"><h1 tabindex="-1" class="big">${S.g.wolves.includes(me) ? S.g.odd : S.g.common}</h1></div>
        <p>声に出さずに覚えてください。</p></div>${btn('覚えたので隠す', 'seen', '', 'main')}`;
    },
    talkReady: () => `${head()}<div class="mid"><h1 tabindex="-1">全員が言葉を見ました</h1><p>自分の言葉について、ばれない程度に話しましょう。はじめは「食べる？」「よく行く？」のような広い質問がおすすめです。</p></div>
      ${btn('話し合いをはじめる', 'talk', '', 'main')}`,
    talk: () => `${head()}<div class="mid"><h1 tabindex="-1" style="text-align:center">${S.g.wolves.length > 1 ? '2人のウルフは誰？' : 'ウルフは誰？'}</h1><div class="clock" id="clock"></div>${S.g.tied ? '<p>同数でした。もう少し話して、投票し直します。</p>' : ''}</div>
      ${btn('投票へ進む', 'accuse', '', 'main')}<div class="grid">${btn('言葉を見直す', 'peek')}${btn('1分延長', 'more')}</div>`,
    accuse: () => `${head()}<div class="mid"><h1 tabindex="-1">「せーの」で指をさす</h1><p>一番多くさされた人を選んでください。${S.g.wolves.length > 1 ? 'ウルフを1人でも当てれば成功です。' : ''}</p>
      ${names('accused', S.players)}${btn(S.g.tied ? 'また同数（ウルフの勝ち）' : '同数で決まらない', 'accused', 'tie')}</div>${btn('話し合いに戻る', 'talkBack')}`,
    chance: () => `${head()}<div class="mid"><h1 tabindex="-1">${nameOf(S.g.caught)}がウルフ！</h1>
      <p>${S.g.wolves.length > 1 ? 'もう1人のウルフは、まだ名乗らないでください。見つかった' : ''}ウルフは、みんなの言葉が何だったか1回だけ答えてください。当たれば逆転勝ちです。</p>
      <div class="grid">${btn('当たった', 'guess', 'yes')}${btn('外れた', 'guess', 'no')}</div></div>`,

    result() {
      const g = S.g;
      let detail = '', title = '';
      if (g.game === 'jikaku') {
        title = g.losers.length ? '自覚なし！' : '全員、自覚あり';
        const max = g.counts[0].n;
        detail = `<div class="paper"><p>一番「${g.q}」なのは</p>${g.counts.map(c =>
          `<div class="vote">${face(c.id)}<b>${nameOf(c.id)}</b><i><i style="width:${c.n / max * 100}%"></i></i><span>${c.n}票</span></div>`).join('')}
          ${g.tops.length > 1 ? '<p class="small">同数なので全員1位です。</p>' : ''}</div>`;
      }
      if (g.game === 'bakudan') title = 'ドカーン！';
      if (g.game === 'itchi') title = g.all ? '見事にばらばら' : g.losers.length ? 'そろわなかった！' : '全員一致！';
      if (g.game === 'kashira') title = g.all ? '全員0票？' : g.losers.length ? '票が入らなかった！' : '全員、好評';
      if (g.game === 'itchi' || g.game === 'kashira') detail = `<p>お題：${g.kana ? `「${g.kana}」から始まる` : ''}${g.q}</p>`;
      if (g.game === 'wolf') {
        title = g.note;
        detail = `<div class="paper"><p>みんなの言葉</p><p class="big">${g.common}</p><p style="margin-top:10px">ウルフ（${g.wolves.map(nameOf).join('、')}）の言葉</p><p class="big">${g.odd}</p></div>`;
      }
      if (g.game === 'ng') {
        title = g.losers.length ? '言っちゃった！' : '全員、守りきった';
        detail = `<div class="paper"><p>みんなのNGワード</p>${g.words.map(w => `<div class="row">${who(w.id)}<span class="pop">${esc(w.word)}</span></div>`).join('')}</div>`;
      }
      if (g.game === 'majority') {
        const side = v => g.picks.filter(p => p.v === v).map(p => nameOf(p.id));
        title = g.losers.length ? '少数派、発見！' : side(0).length && side(1).length ? '引き分け' : '全員一致！';
        detail = `<div class="paper">${g.pair.map((t, v) => `<div class="row versus-row"><span class="who"><span>${t}<span class="small">${side(v).join('、') || 'なし'}</span></span></span><span class="pop">${side(v).length}人</span></div>`).join('')}</div>`;
      }
      if (g.game === 'stop') {
        title = `目標は${g.target}秒`;
        detail = `<div class="paper">${g.times.map(t => `<div class="row">${who(t.id, `${t.ms < g.target * 1000 ? '−' : '＋'}${Math.abs(t.ms / 1000 - g.target).toFixed(2)}秒`)}<span class="pop">${(t.ms / 1000).toFixed(2)}秒</span></div>`).join('')}</div>`;
      }
      if (g.game === 'card') title = 'ドクロ！';
      const boom = g.fresh && (g.game === 'bakudan' || g.game === 'card') ? '<div class="boom" aria-hidden="true"></div>' : '';
      const art = g.game === 'card' ? ART.skull : '';
      const undo = `<button class="link" data-a="undo" data-v="">${g.undone ? '元に戻す' : '記録を取り消す'}</button>`;
      return `${boom}${head()}<div class="mid ${g.losers.length ? 'fail' : ''}">${art && `<div class="stamp">${art}</div>`}<h1 tabindex="-1">${title}</h1>
        ${g.losers.length ? `<div class="paper lose ${g.undone ? 'undone' : ''}"><div class="label"><p role="status">${g.undone ? '記録を取り消しました' : '罰ゲーム'}</p>${undo}</div>${g.losers.map(l => `<div class="row">${who(l.id)}<b>${l.text}</b></div>`).join('')}</div>`
          : `<p>${g.undone ? '記録を取り消しました。' : '今回は罰ゲームなしです。'}${undo}</p>`}
        ${detail}
        ${g.water ? `<p class="water">${ico('glass')}お冷タイム。全員で水を飲みましょう</p>` : ''}</div>
        ${btn('もう一回', 'start', '', 'main')}${btn('ゲームを選ぶ', 'home')}`;
    }
  };

  // ---------- 結果発表 ----------
  const ranking = () => [...S.players].sort((a, b) => b.lost - a.lost);
  // 記録を見て、1人に1つずつ称号を付ける
  function title(p, rank) {
    const mine = S.log.filter(l => l.losers.includes(p.id)).map(l => l.game);
    if (!p.lost) return S.log.length >= 3 ? '最後まで無傷' : '負けなし';
    const top = Object.keys(GAMES).find(k => mine.filter(g => g === k).length >= 2);
    if (top) return `「${GAMES[top].title}」が苦手`;
    if (p.lost === rank[0].lost) return '今日の主役';
    return p.lost === 1 ? 'ほぼ無傷' : 'いい勝負';
  }
  function finalText() {
    const rank = ranking();
    return `飲みゲーまとめ 今日の結果（${S.log.length}回）\n` + rank.map(p => `${p.name}：負け${p.lost}回（${title(p, rank)}）`).join('\n');
  }

  function render() {
    document.body.dataset.game = S.g?.game || ''; // 背景と帯の色をゲームに合わせる
    document.body.dataset.screen = S.screen;
    app.innerHTML = screens[S.screen]();
    if (S.g) S.g.fresh = false;
    showClock();
  }

  // ---------- 時間の管理 ----------
  // 「残り秒数を1ずつ減らす」方式は、画面を閉じると止まってずれる。終わる時刻との差を毎回計算する
  function showClock() {
    const el = document.getElementById('clock');
    if (!el) return;
    const sec = Math.max(0, Math.ceil((S.g.until - Date.now()) / 1000));
    el.textContent = sec ? (el.dataset.end ? sec : Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')) : el.dataset.end || '時間です';
    el.classList.toggle('hurry', sec <= 10);
    if (!sec && !S.g.rang) {
      S.g.rang = true;
      beep(880, .8, 'triangle');
      try { navigator.vibrate?.([200, 100, 200, 100, 400]); } catch {}  // 店がうるさくて音が聞こえなくても気付けるように
    }
    if (sec) S.g.rang = false;
  }
  let nextTick = 0;
  setInterval(() => {
    if (S.screen === 'talk' || S.screen === 'ngTalk' || S.screen === 'think') showClock();
    if (S.screen !== 'bomb') return;
    const now = Date.now(), past = (now - S.g.from) / (S.g.until - S.g.from); // 0=点火直後、1=爆発
    if (now >= S.g.until) {
      beep(70, 1.2, 'sawtooth');
      try { navigator.vibrate?.(600); } catch {}   // iPhoneは振動に対応していないので音だけになる
      finish([S.players[S.g.turn].id]);
      show(true);
    } else if (now >= nextTick) {
      beep(past > .6 ? 760 : 520, .06);
      nextTick = now + (past > .6 ? 250 : 600);
      app.querySelector('.bomb').classList.toggle('hot', past > .6);
    }
  }, 50);

  // ---------- 入力の受け取り ----------
  // ボタンを押したら必ずここを通る：S を書き換え、保存し、描き直す
  function press(action, value) {
    const before = S.screen;
    if (action !== 'restore') S.back = null;       // 「元に戻す」と知らせは、次の操作をするまで出しておく
    S.message = '';
    if (S.g) unlockAudio();
    actions[action](value);
    show(S.screen !== before, action, value);
  }
  let lockUntil = 0, unlock;
  function show(moved, action, value) {
    save(); render(); keepAwake(playing());
    // 二度押しの2回目が、次の画面のボタンに当たらないようにする。画面が変わってからしばらくは、薄い色にして受け付けない
    const wait = !moved || !playing() ? 350 : S.screen === 'result' ? 1200 : 900;
    lockUntil = Date.now() + wait;
    document.body.dataset.wait = wait > 350;
    clearTimeout(unlock); unlock = setTimeout(() => { document.body.dataset.wait = false; }, wait);
    // 描き直すとボタンは作り直される。キーボードの位置を、画面が同じなら押したボタンへ、変わったなら見出しへ移す
    if (moved) scrollTo(0, 0);
    const same = !moved && [...app.querySelectorAll('button:enabled')].find(b => b.dataset.a === action && b.dataset.v === value);
    (same || app.querySelector('h1'))?.focus({ preventScroll: true });
    // ホームと確認の画面の外では履歴を1つ積み、「戻る」でアプリの外に出ないようにする
    const inside = S.screen !== 'home' && S.screen !== 'pause';
    if (inside && !history.state) history.pushState({ inside }, '');
    if (!inside && history.state) history.back();
  }
  const playing = () => !!S.g && S.screen !== 'rules' && S.screen !== 'edit';

  // ボタンは描き直しのたびに作り直されるので、親の #app で1回だけ受け取る（イベント委譲）
  const tap = e => {
    const b = e.target.closest('[data-a]');
    if (b && Date.now() >= lockUntil) press(b.dataset.a, b.dataset.v);
  };
  app.addEventListener('click', tap);
  // 0.01秒を競う「止める」だけは、指を離したときではなく、触れた瞬間に受け取る
  app.addEventListener('pointerdown', e => { if (e.button === 0 && e.target.closest('[data-a=stopNow]')) tap(e); });
  app.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;   // 変換を決めるEnterでは動かさない
    // お題の入力欄では「足す」と同じにする
    if (e.target.id === 'new-odai') { press('odaiAdd'); document.getElementById('new-odai').focus(); }
    // 名前の欄では次の人へ。最後の人なら1人足す
    if (e.target.dataset.id) {
      const last = +e.target.dataset.id === S.players.at(-1).id;
      if (last && S.players.length < 12) press('add');
      const boxes = [...app.querySelectorAll('input')], at = boxes.findIndex(b => b.dataset.id === e.target.dataset.id);
      (boxes[at + 1] || boxes[at]).focus();
    }
  });
  app.addEventListener('input', e => {
    if (e.target.id === 'new-odai') S.draft = e.target.value;
    const p = playerById(+e.target.dataset.id);
    if (p) { p.name = e.target.value.trim() || p.id + '番さん'; save(); }
  });
  // スマホやブラウザの「戻る」
  addEventListener('popstate', () => {
    if (S.screen === 'home' || S.screen === 'pause') return;
    press(S.screen === 'edit' ? 'doneEdit' : !S.g || nothingToLose() ? 'home' : 'pause');
  });
  // ほかのアプリから戻ってきたとき。消灯の防止は画面を離れると外れるので、かけ直す
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    keepAwake(playing());
    if (S.g) return;
    if (!S.nosave) load();                         // 別のタブで遊んだ記録を、古い記録で上書きしないように読み直す
    if (S.screen === 'home') newNight();
    render();
  });

  // ---------- 起動 ----------
  // 途中で閉じたゲームがあれば、30分以内なら続きから遊べるようにする
  function comeBack(now) {
    if (!now?.g || ['rules', 'edit'].includes(now.screen) || !(Date.now() - now.at < 30 * 60000)) return;
    S.g = now.g;
    S.screen = now.screen === 'bomb' ? 'bombReady' : now.screen;   // いきなり爆発しないよう、点火からやり直す
    try {                                          // 描けない途中経過（壊れている、別の版のもの）は使わない
      if (S.screen === 'pause') screens[S.g.back]();
      screens[S.screen]();
    } catch { S.g = null; S.screen = 'home'; return; }
    S.g.fresh = false;
    if (S.screen !== 'result' && S.screen !== 'pause') actions.pause();
  }
  function start(kept) {
    comeBack(load());
    if (!S.g) newNight();
    if (kept?.screen) S = kept;                    // アプリが更新されたときは、途中の状態から続ける
    render();
  }
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => S);
  if (hot?.ready) hot.ready(start); else start(hot?.data);
}
