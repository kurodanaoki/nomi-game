// 飲みゲーまとめ：画面とゲームの進行
// 仕組みは3段階のくり返し。
//   1. ボタンを押す → 2. actions の関数が状態 S を書き換える → 3. render() が S を見て画面を描き直す
// 「今どうなっているか」を S だけにまとめると、画面とデータが食い違いにくくなる。
{
  const app = document.getElementById('app');
  const { sign, face, ico } = ART;            // 絵の部品は art.js にある
  const SAVE_KEY = 'nomi-game-v1';

  // 名前を入れるまでは、顔の動物の名前で呼ぶ。「2番さん」より、だれのことか覚えやすい
  const ANIMALS = ['くま', 'ねこ', 'うさぎ', 'かえる', 'パンダ', 'ひよこ', 'きつね', 'ひつじ', 'コアラ', 'ペンギン', 'いぬ', 'ライオン'];
  const animal = id => ANIMALS[(id - 1) % ANIMALS.length];

  let S = {
    screen: 'home',                       // 今の画面の名前（下の screens のどれか）
    players: [1, 2, 3, 4].map(id => ({ id, name: animal(id), lost: 0, sips: 0 })),
    penalty: 'sip',                       // 罰ゲーム：sip=一口 / neta=ひとネタ / mix=おまかせ
    sound: true,
    rounds: 0,                            // 遊んだ回数。お冷タイムの判定に使う
    used: {},                             // 出したお題の番号。同じお題が続くのを防ぐ
    custom: { jikaku: [], bakudan: [] },  // 自分たちで足したお題
    log: [],                              // 今日の記録 [{ game, losers: [id] }]。結果発表で使う
    wolf: { min: 3, n: 1, cat: 'all' },   // ワードウルフの設定：話し合いの分数、ウルフの人数、言葉の分野
    wolfed: {},                           // だれが何回ウルフになったか。同じ人に偏らないようにするため
    played: [],                           // 一度でも遊んだゲーム。結果から「次は」で進むとき、説明を飛ばす
    next: null,                           // ホームの一番上に出す、おすすめの1本
    fold: false,                          // ワードウルフの設定を開いているか
    kind: 'jikaku',                       // お題を足す画面で、どちらのゲームを開いているか
    g: null,                              // 遊んでいるゲームの途中経過
    nosave: false,                        // 記録を残せないブラウザなら true
    back: null,                           // 直前に消したもの。「元に戻す」で使う
    message: '', draft: ''                // 画面に1回だけ出す知らせと、書きかけのお題
  };

  // hint は看板の下の一言。rules は、うるさい店でも一息で読み上げられる長さにする
  const GAMES = {
    itchi: { title: 'そろえて！', min: 2, info: '2人から|1分', hint: '答えをそろえる', rules: ['お題が出る。相談はなし', '10秒後に、せーので答える', 'ずれた答えの人が負け'] },
    kashira: { title: '頭文字', min: 3, info: '3人から|3分', hint: '一番いい答えを競う', rules: ['出た文字で始まる答えを考える', '30秒後に、順番に発表', '票を集めた人が、罰の人を選ぶ'] },
    jikaku: { title: '自覚ある？', min: 3, info: '3人から|3分', hint: '一番〇〇な人に投票', rules: ['「一番〇〇な人」に隠れて投票', '自分が1位になるかも予想する', '予想を外した人が負け'] },
    bakudan: { title: 'お題爆弾', min: 2, info: '2人から|1分', hint: '答えて、隣へ渡す', rules: ['お題の答えを1つ言う', '言えたら、隣へスマホを渡す', '爆発したときに持つ人が負け'] },
    wolf: { title: 'ワードウルフ', min: 3, info: '3人から|5分', hint: '言葉が違う人を探す', rules: ['1人ずつ言葉を見る', '違う言葉の人がウルフ。自分かも', '話し合って、ウルフを当てる'] },
    ng: { title: 'NGワード', min: 3, info: '3人から|5分', hint: '言ったら負けの言葉', rules: ['自分のNGワードだけ見えない', '5分間、ふつうに話す', '自分のNGワードを言ったら負け'] },
    majority: { title: '多数派', min: 3, info: '3人から|2分', hint: '多そうな方を選ぶ', rules: ['二択のどちらかを隠れて選ぶ', '好みより、多そうな方を選ぶ', '少なかった方の人が負け'] },
    stop: { title: 'ピタリ止め', min: 2, info: '2人から|2分', hint: 'ちょうどで止める', rules: ['決められた秒数で止める', '時計は見えない。邪魔はあり', '一番ずれた人が負け'] },
    card: { title: 'ドクロ札', min: 2, info: '2人から|1分', hint: 'ドクロを避ける', rules: ['順番に1枚めくる', '2枚続けば、次の人を選べる', 'ドクロをめくった人が負け'] }
  };
  const FIRST = ['bakudan', 'itchi'];     // その日の1本目。隠れて見る画面がなく、すぐ笑えるもの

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
    const pool = Object.keys(WOLF_CATS).flatMap(k => ODAI[k].map(() => k));
    S.g.cat = S.wolf.cat === 'all' ? pool[rand(pool.length)] : S.wolf.cat;
    return draw(S.g.cat);
  }
  // 次に遊ぶ1本を選ぶ。人数が足りて、最近の3回に出ていないもの。今日まだ遊んでいないゲームを先に出す
  function nextGame() {
    const tonight = S.log.map(l => l.game), recent = [S.g?.game, S.next, ...tonight.slice(-3)];
    const able = Object.keys(GAMES).filter(k => S.players.length >= GAMES[k].min);
    const narrow = (list, ok) => { const rest = list.filter(ok); return rest.length ? rest : list; };
    const pool = narrow(narrow(able, k => !recent.includes(k)), k => !tonight.includes(k));
    const list = tonight.length || S.next ? pool : FIRST;
    return list[rand(list.length)];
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
    const { players, penalty, sound, used, rounds, custom, log, playedAt, wolf, wolfed, played } = S;
    const now = S.g && { screen: S.screen, g: S.g, at: Date.now() };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ players, penalty, sound, used, rounds, custom, log, playedAt, wolf, wolfed, played, odai: ODAI_SET, now }));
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
      .map(p => ({ id: +p.id, name: String(p.name || '').trim().replace(/^\d+番さん$/, '') || animal(p.id), lost: +p.lost || 0, sips: +p.sips || 0 }));
    if (players.length) S.players = players;
    S.log = array(kept.log).filter(l => isObj(l) && GAMES[l.game] && Array.isArray(l.losers));
    for (const kind in S.custom) S.custom[kind] = array(kept.custom?.[kind]).filter(t => t && typeof t === 'string');
    for (const kind in ODAI) S.used[kind] = kept.odai === ODAI_SET ? array(kept.used?.[kind]) : [];   // お題が入れ替わっていたら、番号が合わないので空にする
    S.played = array(kept.played).filter(k => GAMES[k]);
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

  // 動きを減らす設定の人には、結果を1つずつめくらず、最初から全部出す
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

  // ---------- 勝敗と罰ゲーム ----------
  // 結果を1つずつめくるゲームの、めくる間隔（ミリ秒）。最後の1つの前ほど長くためる
  const PACE = {
    jikaku: () => [1300, 1600, 1700],
    majority: () => [1300, 1600],
    stop: g => g.times.map((_, i, all) => i < all.length - 2 ? 700 : 1300)
  };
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
    S.next = nextGame();
    S.g.step = PACE[S.g.game] && !calm() ? 0 : null;   // 今いくつ目までめくったか。null なら全部出ている
    S.g.fresh = true;                     // 爆発の演出を1回だけ出すための印
    S.screen = 'result';
  }

  // ---------- 途中でやめる・続ける ----------
  // まだだれも何もしていない画面と、終わった画面では、確かめずにやめてよい
  const nothingToLose = () => ['rules', 'askReady', 'bombReady', 'result'].includes(S.screen);
  // 続けるときに、元の画面ではなくこちらへ戻す。秘密の画面は本人に渡し直し、数えている途中の時計は数え直す
  const RETURN = { vote: 'pass', predict: 'pass', choose: 'pass', stopRun: 'stopReady' };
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

    omakase() { actions.rules(S.next); },
    shuffle() { S.next = nextGame(); },
    // 結果の画面から次のゲームへ。遊んだことのあるゲームなら、説明を飛ばす
    next() { actions.rules(S.next); if (S.played.includes(S.g.game)) actions.start(); },
    penalty(v) { S.penalty = v; },
    sound() { S.sound = !S.sound; unlockAudio(); },
    add() {
      if (S.players.length >= 12) return;
      let id = Math.max(0, ...S.players.map(p => p.id), ...S.log.flatMap(l => l.losers)) + 1; // 外した人の番号は使い回さない
      while (S.players.some(p => animal(p.id) === animal(id))) id++;                          // 同じ動物が2人にならないようにする
      S.players.push({ id, name: animal(id), lost: 0, sips: 0 });
    },
    remove(id) {
      if (S.players.length <= 2) return;
      S.back = copy(`${playerById(+id).name}を外しました`);
      S.players = S.players.filter(p => p.id !== +id);
      if (S.players.length < GAMES[S.next]?.min) S.next = nextGame();
    },
    up(id) { const i = S.players.findIndex(p => p.id === +id); S.players.splice(i - 1, 0, ...S.players.splice(i, 1)); },
    reset() { S.back = copy('負けた回数を0にしました'); clearNight(); },
    wolfMin(v) { S.wolf.min = +v; },
    wolfN(v) { S.wolf.n = +v; },
    wolfCat(v) { S.wolf.cat = v; },
    doneEdit() { S.screen = S.g ? 'rules' : 'home'; },   // 人数が足りなくて来たときは、選んだゲームへ戻る
    rules(game) { S.screen = 'rules'; S.g = { game }; S.fold = false; },
    start() {
      const game = S.g.game;
      newNight();
      S.g = { game, turn: 0 };            // turn = 今スマホを持つ人が何番目か
      if (!S.played.includes(game)) S.played.push(game);
      if (game === 'jikaku') { S.g.q = esc(draw('jikaku')); S.g.votes = []; S.screen = 'pass'; }
      if (game === 'bakudan') { S.g.q = esc(draw('bakudan')); S.g.turn = rand(S.players.length); S.screen = 'bombReady'; }
      if (game === 'wolf') {
        const pair = drawWolf(), swap = rand(2);   // どちらの言葉がウルフ側になるかも毎回変える
        S.g.common = pair[swap]; S.g.odd = pair[1 - swap];
        S.g.wolves = pickWolves();
        S.g.opener = S.players[rand(S.players.length)].id;   // 話し始める人
        S.g.ask = rand(WOLF_ASK[S.g.cat].length);            // 話題に出す質問の番号
        S.screen = 'pass';
      }
      if (game === 'itchi' || game === 'kashira') S.screen = 'askReady';
      if (game === 'ng') {
        const words = [], kind = rand(3) ? 'ng' : 'ngTopic';   // 同じ回は、全員に同じ組の言葉を配る
        S.players.forEach(() => words.push(draw(kind, words)));
        S.g.words = S.players.map((p, i) => ({ id: p.id, word: words[i] }));
        S.g.out = [];                       // 言ってしまった人
        S.screen = 'pass';
      }
      if (game === 'majority') { S.g.pair = draw('futataku'); S.g.picks = []; S.screen = 'pass'; }
      if (game === 'stop') { S.g.target = 5 + rand(8); S.g.times = []; S.screen = 'stopReady'; }
      if (game === 'card') {
        const n = Math.min(12, S.players.length * 2 + 1);
        S.g.cards = Array(n).fill(false); S.g.skull = rand(n); S.g.turn = rand(S.players.length); S.g.streak = 0; S.screen = 'cards';
      }
    },
    open() { S.screen = S.g.game === 'jikaku' ? 'vote' : 'choose'; },

    // そろえて！と頭文字。どちらも「考える → 一斉に言う → 負けた人を選ぶ」の順に進む
    ask() {                                 // お題と秒読みを同時に出す。先に見えると、時間の決まりが意味を持たない
      S.g.q = draw(S.g.game);
      if (S.g.game === 'kashira') S.g.kana = KANA[rand(KANA.length)];
      S.g.until = Date.now() + (S.g.kana ? 30000 : 10000);
      S.g.picked = [];
      S.screen = 'think';
    },
    askDone() { S.screen = 'pick'; },
    // 頭文字は、一番票を集めた人を選ぶ。同数でも2人までにする
    pick(id) { toggle(S.g.picked, +id); if (S.g.kana && S.g.picked.length > 2) S.g.picked.shift(); },
    pair(v) { finish(v === 'same' ? [] : S.players.map(p => p.id)); },   // 2人なら「ずれた人」は選べないので、2人とも負け
    judge(id) { finish(id === 'none' ? [] : [+id]); },   // 頭文字：票を集めた人が選んだ、罰を受ける人
    picked() {
      if (S.g.kana) { S.screen = 'judge'; return; }
      S.g.all = S.g.picked.length === S.players.length;   // 全員ばらばらなら、だれか1人のせいではないので引き分け
      finish(S.g.all ? [] : S.g.picked);
    },

    // 言葉を覚える（ワードウルフとNGワード）。会話が始まってからも、自分の分を見直せる
    seen() { S.g.saw = false; if (S.g.peek) { S.g.peek = null; S.screen = TALK[S.g.game]; } else nextPerson(S.g.game === 'ng' ? 'ngReady' : 'talkReady'); },
    peek() { S.screen = 'who'; },
    who(id) { S.g.peek = +id; S.g.saw = false; S.screen = 'pass'; },

    // NGワード
    ngTalk() { S.g.until = Date.now() + 300000; S.screen = 'ngTalk'; },
    ngSaid(id) { toggle(S.g.out, +id); },
    ngEnd() { finish(S.g.out); },

    // 多数派
    choose(v) { S.g.pick = +v; },
    chosen() { S.g.picks.push({ id: S.players[S.g.turn].id, v: S.g.pick }); S.g.pick = null; nextPerson('drum'); },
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
      S.screen = S.g.turn < S.players.length ? 'stopReady' : 'drum';
    },
    stopResult() {
      const gap = t => Math.abs(t.ms - S.g.target * 1000);
      S.g.times.sort((a, b) => gap(a) - gap(b));
      const worst = gap(S.g.times.at(-1));
      finish(S.g.times.filter(t => gap(t) === worst).map(t => t.id));
    },

    // ドクロ札。1枚で次の人へ回してもよいし、続けてもう1枚めくれたら、次の人を指名できる
    flip(i) {
      if (S.g.cards[i]) return;
      S.g.cards[i] = true;
      if (+i === S.g.skull) { beep(70, 1, 'sawtooth'); try { navigator.vibrate?.(400); } catch {} finish([turn().id]); }
      else { beep(S.g.streak ? 880 : 660, .08, 'triangle'); S.g.streak++; }
    },
    cardNext() { S.g.turn = (S.g.turn + 1) % S.players.length; S.g.streak = 0; },
    cardTo(id) { S.g.turn = S.players.findIndex(p => p.id === +id); S.g.streak = 0; },

    // 自覚ある？
    vote(id) { S.g.pick = +id; S.screen = 'predict'; },
    revote() { S.screen = 'vote'; },
    predict(v) {
      S.g.votes.push({ by: S.players[S.g.turn].id, to: S.g.pick, me: v === 'yes' });
      nextPerson('drum');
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
    askMore() { S.g.ask = (S.g.ask + 1) % WOLF_ASK[S.g.cat].length; },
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
  const link = (text, action, value = '') => `<button class="link" data-a="${action}" data-v="${value}">${text}</button>`;
  // 上の帯。左に戻る・やめる、右にその画面だけの小さな操作
  const bar = (title, action, icon, label, right = '') => `<div class="bar-top"><button data-a="${action}" data-v="" aria-label="${label}">${ico(icon)}</button>${title}${right}</div>`;
  const head = right => bar(`<b>${GAMES[S.g.game].title}</b>`, nothingToLose() ? 'home' : 'pause', 'close', 'やめる', right); // 遊んでいる間
  const page = (title, action = 'home') => bar(`<h1 tabindex="-1">${title}</h1>`, action, 'back', '戻る');                  // 設定など
  const foot = html => `<div class="foot">${html}</div>`;      // 親指の届く所に留めておくボタン
  // お題。画面の主役なので、字数に合わせてできるだけ大きく出す
  const big = (text, tag = 'p') => {
    const n = text.replace(/&#\d+;/g, '_').length;
    return `<${tag} ${tag === 'h1' ? 'tabindex="-1"' : ''} class="big ${n > 13 ? 'q3' : n > 8 ? 'q2' : ''}">${text}</${tag}>`;
  };
  // 名前のボタン。picked を渡すと、選んだ人に色が付く。人数が多いときは3列に詰めて、1画面に収める
  const names = (action, list, picked, note = () => '') => `<div class="grid faces ${list.length > 6 ? 'many' : ''}">${list.map(p => `<button class="btn" data-a="${action}" data-v="${p.id}" ${picked ? `aria-pressed="${picked.includes(p.id)}"` : ''}>${face(p.id)}<span>${esc(p.name)}${note(p.id)}</span></button>`).join('')}</div>`;
  const told = () => `<p class="told" role="status">${esc(S.message)}</p>`;
  const restore = () => S.back ? `<div class="back" role="status"><span>${esc(S.back.text)}</span>${btn('元に戻す', 'restore')}</div>` : '';
  const who = (id, small = '') => `<span class="who">${face(id)}<span>${nameOf(id)}${small && `<span class="small">${small}</span>`}</span></span>`;
  const crowd = ids => `<div class="crowd">${ids.map(id => `<span>${face(id)}<b>${nameOf(id)}</b></span>`).join('')}</div>`;   // 顔と名前を並べる
  const turn = () => S.players[S.g.turn];
  const fact = (g, short) => { const [n, t] = g.info.split('|'), lack = g.min - S.players.length; return `<p class="fact">${lack > 0 ? `<b>あと${lack}人</b>` : `${ico('people')}${n}`}${ico('clock')}約${t}</p>`; };
  // 何人目まで終わったかを、人数分に区切った線で見せる
  const steps = () => `<div class="steps" role="img" aria-label="${S.g.turn + 1}人目／${S.players.length}人">${S.players.map((_, i) => `<i ${i <= S.g.turn ? 'class="on"' : ''}></i>`).join('')}</div>`;
  // 負けた回数を「正」の字で表す。1画ずつの線を、回数の分だけ描く
  const STROKES = ['M3 3H17', 'M10 3V17', 'M10 10H16', 'M5 9V17', 'M2 17H18'];
  function tally(n) {
    let html = '';
    if (n > 1) for (let left = n; left > 0; left -= 5)
      html += `<svg viewBox="0 0 20 20"><path d="${STROKES.slice(0, left).join('')}"/></svg>`;
    return n ? `<span class="tally"><span aria-hidden="true">${html}</span><b>${n}回</b></span>` : '';
  }
  const seg = (action, now, items) => `<div class="seg">${items.map(([v, t]) =>
    `<button data-a="${action}" data-v="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;

  const wolfSettings = () => `<details class="settings" ${S.fold ? 'open' : ''}><summary>${ico('clock')}${S.wolf.min}分・ウルフ${wolfCount()}人・${S.wolf.cat === 'all' ? '言葉おまかせ' : WOLF_CATS[S.wolf.cat]}${ico('down')}</summary>
        <p>話し合い</p>${seg('wolfMin', String(S.wolf.min), [['2', '2分'], ['3', '3分'], ['5', '5分']])}
        ${S.players.length >= 6 ? `<p>ウルフの人数</p>${seg('wolfN', String(wolfCount()), [['1', '1人'], ['2', '2人']])}` : ''}
        <p>言葉の分野</p><div class="chips">${[['all', 'おまかせ'], ...Object.entries(WOLF_CATS)].map(([k, t]) => `<button data-a="wolfCat" data-v="${k}" aria-pressed="${S.wolf.cat === k}">${t}</button>`).join('')}</div></details>`;
  const kana = () => S.g.kana ? `<p class="kana"><b>${S.g.kana}</b>から始まる</p>` : '';

  // 押している間だけ見せる中身。ワードウルフは自分の言葉、NGワードは自分以外の言葉
  function secret() {
    const me = S.g.peek || turn().id;
    if (S.g.game === 'wolf') return `<h1>${nameOf(me)}の言葉</h1>${big(S.g.wolves.includes(me) ? S.g.odd : S.g.common)}<p>声に出さずに覚える</p>`;
    return `<h1>ほかの人のNGワード。声に出さない</h1><div class="words">${S.g.words.map(w =>
      `<div class="${w.id === me ? 'me' : ''}">${face(w.id)}<span>${nameOf(w.id)}<b>${w.id === me ? '？（あなた）' : esc(w.word)}</b></span></div>`).join('')}</div>`;
  }

  // 看板1枚。人数が足りないゲームは、灯りを消しておく
  const lot = k => { const g = GAMES[k], off = S.players.length < g.min; return `<button class="${off ? 'off' : ''}" data-a="rules" data-v="${k}">${sign(k)}<b>${g.hint}</b>${fact(g)}<span class="sr">${g.title}</span></button>`; };

  // ---------- 画面ごとのHTML ----------
  const screens = {
    home() {
      const rest = Object.keys(GAMES).filter(k => k !== S.next), off = k => +(S.players.length < GAMES[k].min);
      return `<div class="bar-top home"><h1 tabindex="-1">飲みゲーまとめ</h1>
        ${S.log.length ? `<button data-a="final" data-v="" aria-label="今日の結果発表">${ico('cup')}</button>` : ''}
        <button data-a="sound" data-v="" aria-label="${S.sound ? '音を消す' : '音を出す'}">${ico(S.sound ? 'sound' : 'mute')}</button>
        <button data-a="about" data-v="" aria-label="使い方と記録の扱い">${ico('help')}</button></div>
      <div class="crew"><div>${S.players.map(p => `<button data-a="edit" data-v="${p.id}" aria-label="${esc(p.name)}、負け${p.lost}回。名前を変える">${face(p.id)}<span>${esc(p.name)}</span>${p.lost ? `<i>負け${p.lost}</i>` : ''}</button>`).join('')}
        <button data-a="edit" data-v=""><u>${ico('pen')}</u><span>編集</span></button></div>
        ${S.players.length < 12 ? `<button class="plus" data-a="add" data-v="" aria-label="1人足す。今は${S.players.length}人"><u>${ico('plus')}</u><span>${S.players.length}人</span></button>` : ''}</div>
      ${S.nosave ? '<p class="note">このブラウザには記録を残せません。閉じると、名前と負けた回数は消えます。</p>' : ''}
      <section class="lead"><h2>${S.log.length ? '次はこれ' : 'まずはこれ'}</h2>
        <button data-a="rules" data-v="${S.next}" aria-label="${GAMES[S.next].title}">${sign(S.next)}</button>
        <div class="what"><b>${GAMES[S.next].hint}</b>${fact(GAMES[S.next])}</div>
        <div class="do">${btn('これで遊ぶ', 'omakase', '', 'main')}<button class="btn dice" data-a="shuffle" data-v="" aria-label="ほかのゲームに替える">${ico('dice')}</button></div></section>
      <section class="pen"><h2>罰</h2>${seg('penalty', S.penalty, [['sip', '一口'], ['neta', 'ひとネタ'], ['mix', 'おまかせ']])}</section>
      <div class="games">${rest.sort((a, b) => off(a) - off(b)).map(lot).join('')}</div>
      <div class="list">${S.log.length ? `<button data-a="final" data-v="">${ico('cup')}今日の結果発表${ico('go')}</button>` : ''}
        <button data-a="odai" data-v="">${ico('plus')}自分たちのお題を足す${ico('go')}</button></div>
      <p class="small age">お酒は20歳から。ソフトドリンクでも遊べます。</p>`;
    },

    about: () => `${page('使い方と記録の扱い')}
      <div class="text"><h2>お酒について</h2><p>20歳未満の飲酒は法律で禁止されています。妊娠中や授乳中の人、薬を飲んでいる人、運転する人も、お酒なしで遊んでください。</p>
      <p>罰の「一口」は、好きな飲みもので。飲めない人にすすめない、一気飲みはしない、飲んだら運転しない。具合の悪い人がいたら、すぐにゲームをやめてください。</p>
      <h2>画面の明るさ</h2><p>色の付いた画面は、みんなで見る画面です。黒い画面は、スマホを持っている人だけが見ます。</p>
      <h2>保存するもの</h2><p>参加者の名前、負けた回数、設定、自分たちで足したお題、遊んだゲームの記録と途中経過を、このスマホのブラウザの中だけに保存します。作った人にも、ほかの人にも送られません。ブラウザのサイトデータを消すと、記録も消えます。</p>
      <h2>外部との通信</h2><p>ページの配信にGitHub PagesまたはCloudflare、題字の表示にGoogle Fontsを使っています。そのとき、IPアドレスなどの接続情報がそれぞれの会社に届きます。</p>
      <h2>音が鳴らないとき</h2><p>iPhoneは、本体の消音モードを解除して音量を上げてください。</p>
      ${/^https:\/\//.test(CONTACT_URL) ? `<p><a href="${esc(CONTACT_URL)}" target="_blank" rel="noopener">問い合わせ</a></p>` : ''}</div>`,

    odai() {
      const list = S.custom[S.kind];
      return `${page('お題を足す')}
        ${seg('odaiKind', S.kind, [['jikaku', '自覚ある？'], ['bakudan', 'お題爆弾']])}
        <section><p>${S.kind === 'jikaku' ? '「この中で一番〇〇なのは？」の〇〇' : '1人1つずつ答えられるお題'}</p>
          <div class="edit"><input id="new-odai" maxlength="30" aria-label="新しいお題" value="${esc(S.draft)}" placeholder="${S.kind === 'jikaku' ? '例：ゼミに遅刻しそう' : '例：大学にあるもの'}" autocomplete="off" enterkeyhint="done">${btn('足す', 'odaiAdd')}</div>${told()}
          <p class="small">見た目や、言われて傷つくことは避けてください。</p></section>
        ${restore()}<section>${list.map((t, i) => `<div class="row"><b>${esc(t)}</b>${btn('消す', 'odaiRemove', i)}</div>`).join('') || '<p class="small">足したお題がここに並びます。50個まで足せます。</p>'}</section>`;
    },

    final() {
      const rank = ranking(), top = rank.filter(p => p.lost && p.lost === rank[0].lost), names = titles(rank);
      return `${page('今日の結果発表')}
        <section class="poster"><p>${S.log.length}回遊んで、一番負けたのは</p>
          ${top.length ? `<div class="tops ${top.length > 1 ? 'pair' : ''}">${top.slice(0, 4).map(p => face(p.id)).join('')}</div><p class="big ${top.length > 1 ? 'q3' : 'q2'}">${top.map(p => esc(p.name)).join('、')}</p>` : '<p class="big q2">いません</p>'}</section>
        <section>${rank.map(p => `<div class="row">${who(p.id, names[p.id])}${tally(p.lost)}</div>`).join('')}</section>
        <p class="water">${ico('glass')}帰る前に、全員で水を1杯どうぞ</p>
        ${foot(told() + btn('結果を送る', 'share', '', 'main'))}`;
    },

    edit: () => `${page('参加者', 'doneEdit')}
      <p>上から座っている順。この順に回ります。</p>${restore()}
      <section>${S.players.map((p, i) => `<div class="edit">${face(p.id)}
        <input id="name-${p.id}" data-id="${p.id}" value="${p.name === animal(p.id) ? '' : esc(p.name)}" placeholder="${animal(p.id)}" maxlength="10" aria-label="${i + 1}人目の名前" autocomplete="off" enterkeyhint="next">
        ${i ? `<button class="out" data-a="up" data-v="${p.id}" aria-label="${esc(p.name)}を1つ上へ">${ico('up')}</button>` : '<i class="out"></i>'}
        ${S.players.length > 2 ? `<button class="out" data-a="remove" data-v="${p.id}" aria-label="${esc(p.name)}を外す">${ico('close')}</button>` : ''}</div>`).join('')}
        ${S.players.length < 12 ? `<button class="more" data-a="add" data-v="">${ico('plus')}1人足す</button>` : '<p class="small">12人まで遊べます。</p>'}</section>
      ${S.players.some(p => p.lost) ? `<div class="links">${link('負けた回数を0に戻す', 'reset')}</div>` : ''}${foot(btn(`${S.players.length}人で決定`, 'doneEdit', '', 'main'))}`,

    rules() {
      const k = S.g.game, g = GAMES[k], enough = S.players.length >= g.min;
      // だれがだれか分からないと投票できないゲームでは、名前がまだの人がいることを先に知らせる
      const nameless = ['jikaku', 'wolf', 'ng'].includes(k) && S.players.some(p => p.name === animal(p.id));
      return `<div class="bar-top over"><button data-a="home" data-v="" aria-label="戻る">${ico('back')}</button><h1 tabindex="-1" class="sr">${g.title}</h1></div>${sign(k)}
        <div class="rules">${fact(g)}<ol>${g.rules.map(r => `<li>${r}</li>`).join('')}</ol>
        ${k === 'wolf' ? wolfSettings() : ''}
        ${nameless && enough ? `<div class="meet">${S.players.slice(0, 5).map(p => face(p.id)).join('')}<p>だれがどの動物か、先に決める</p>${link('名前を入れる', 'edit')}</div>` : ''}</div>
        ${foot(enough ? btn(`${S.players.length}人ではじめる`, 'start', '', 'main') : `<p>あと${g.min - S.players.length}人いると遊べます</p>${btn('参加者を足す', 'edit', '', 'main')}`)}`;
    },

    // ×や「戻る」を押したときと、途中で閉じてから開き直したときの画面
    pause: () => `<div class="bar-top"><b>${GAMES[S.g.game].title}</b></div><div class="mid"><h1 tabindex="-1">ゲームの途中です</h1><p>やめると、この回は記録に残りません。</p></div>
      ${foot(`<div class="links">${link('やめる', 'home')}${link('新しく始め直す', 'start')}</div>${btn('続ける', 'resume', '', 'main')}`)}`,

    // 秘密の画面の前に必ずはさみ、前の人に中身が見えないようにする
    // 言葉を見るゲームは、この画面のまま、押している間だけ見せる。指を離せば消えるので、のぞかれにくく、消し忘れもない
    pass() {
      const { peek, saw, game } = S.g, p = peek ? playerById(peek) : turn(), hold = TALK[game], last = S.g.turn === S.players.length - 1;
      return `${head()}${peek ? '' : steps()}<div class="mid pass"><div class="hand">${face(p.id)}<h1 tabindex="-1">${esc(p.name)}</h1><p>${peek ? 'もう一度見る' : 'にスマホを渡す'}</p>
        ${p.name === animal(p.id) ? `<input id="name-${p.id}" data-id="${p.id}" maxlength="10" placeholder="ここに名前を入れられます" aria-label="自分の名前（入れなくても遊べます）" autocomplete="off" enterkeyhint="done">` : ''}</div>
        ${hold ? '<div class="secret" id="secret" aria-live="polite"></div>' : ''}</div>
        ${foot(`<p class="warn">ほかの人は見ないで</p>${hold ? `${saw ? btn(peek ? '話し合いに戻る' : last ? '全員見た' : '次の人へ', 'seen', '', 'main') : ''}
          <button class="btn hold ${saw ? 'once' : ''}" data-a="hold" data-v=""><span>${saw ? '押して、もう一度見る' : '押している間だけ見える'}</span><span>指を離すと消える</span></button>
          <button class="sr" data-a="showWord" data-v="">押すたびに、言葉を見せる・隠す</button>` : btn('受け取った', 'open', '', 'main')}`)}`;
    },

    vote: () => `${head()}${steps()}<div class="mid"><p>この中で一番</p>${big(S.g.q, 'h1')}<p>なのは？</p></div>
      ${foot(names('vote', S.players.filter((_, i) => i !== S.g.turn)))}`,
    predict: () => `${head(link('投票に戻る', 'revote'))}${steps()}<div class="mid"><p>「${S.g.q}」で</p>${big('自分が1位に選ばれる？', 'h1')}</div>
      ${foot(`<div class="two">${btn('選ばれる', 'predict', 'yes')}${btn('選ばれない', 'predict', 'no')}</div>`)}`,

    // 全員が終わったあとの一呼吸。スマホを真ん中に戻してから発表する
    drum: () => `${head()}<div class="mid">${crowd(S.players.map(p => p.id))}${big('結果発表', 'h1')}<p>スマホを真ん中に置く</p></div>
      ${foot(btn('発表する', { jikaku: 'jikakuResult', majority: 'majorityResult', stop: 'stopResult' }[S.g.game], '', 'main'))}`,

    ngReady: () => `${head()}<div class="mid">${big('5分間、ふつうに話す', 'h1')}<p>自分のNGワードは、だれかに言わせるまで秘密。<br>スマホは真ん中に置く</p></div>${foot(btn('会話をはじめる', 'ngTalk', '', 'main'))}`,
    ngTalk() {
      const { out, words } = S.g, left = S.players.length - out.length;
      return `${head(link('見直す', 'peek'))}<div class="mid"><div class="clock" id="clock"></div><h1 tabindex="-1">${left === 1 ? '残り1人！' : '言った人を押す'}</h1></div>
      ${foot(`${names('ngSaid', S.players, out, id => out.includes(id) ? `<em>「${words.find(w => w.id === id).word}」</em>` : '')}
        ${btn(out.length ? `${out.length}人アウトで終わる` : 'だれも言わずに終わった', 'ngEnd', '', 'main')}`)}`;
    },
    who: () => `${head()}<div class="mid"><h1 tabindex="-1">見るのはだれ？</h1><p>自分の名前を押す</p></div>${foot(names('who', S.players))}`,

    choose: () => `${head()}${steps()}<h1 tabindex="-1" class="ask-side">みんなが多く選ぶのは？</h1>
      <div class="versus">${S.g.pair.map((t, i) => `<button data-a="choose" data-v="${i}" aria-pressed="${S.g.pick === i}">${t}</button>`).join('')}</div>
      ${foot(`<button class="btn main" data-a="chosen" data-v="" ${S.g.pick == null ? 'disabled' : ''}>${S.g.pick == null ? 'どちらかを押す' : 'これで決定'}</button>`)}`,

    stopReady: () => `${head()}${steps()}<div class="mid"><p class="turn">${face(turn().id)}${esc(turn().name)}の番</p><h1 tabindex="-1" class="goal"><b>${S.g.target}秒</b>ちょうどで止める</h1><p>押した瞬間から数えます。<br>時計は出ません</p></div>${foot(btn('数えはじめる', 'stopStart', '', 'main'))}`,
    stopRun: () => `${head()}<div class="mid"><h1 tabindex="-1" class="turn">${face(turn().id)}${S.g.target}秒だと思ったら</h1>
      <button class="stop-btn" data-a="stopNow" data-v="">止める</button></div>`,

    cards() {
      const { cards, streak } = S.g, left = cards.filter(c => !c).length;
      return `${head()}<div class="mid deal"><h1 tabindex="-1" class="turn">${face(turn().id)}${esc(turn().name)}${streak > 1 ? '、成功！' : 'がめくる'}</h1>
      <div class="deck ${streak > 1 ? 'wait' : ''}">${cards.map((open, i) => open ? `<div class="card open" role="img" aria-label="安全な札">${ico('check')}</div>`
        : streak > 1 ? '<div class="card"></div>' : `<button class="card" data-a="flip" data-v="${i}" aria-label="${i + 1}枚目の札"></button>`).join('')}</div>
      </div>
      ${foot(`<p role="status">${streak === 1 ? 'もう1枚めくれたら、次の人を選べる' : streak ? '次にめくる人を選ぶ' : `残り${left}枚のうち、1枚がドクロ`}</p>` + (streak > 1 ? names('cardTo', S.players.filter(p => p !== turn())) : streak ? btn(`${esc(S.players[(S.g.turn + 1) % S.players.length].name)}に回す`, 'cardNext', '', 'main') : ''))}`;
    },

    askReady: () => `${head()}<div class="mid">${S.g.game === 'kashira' ? `${big('30秒で1つ考える', 'h1')}<p>頭文字とお題が出ます。答えは口に出さない</p>`
      : `${big('10秒後に「せーの」', 'h1')}<p>お題が出ます。相談はなし。みんなが言いそうな答えを考える</p>`}</div>
      ${foot(btn('お題を出す', 'ask', '', 'main'))}`,
    think: () => `${head(link('お題を変える', 'ask'))}<div class="mid">${kana()}${big(S.g.q, 'h1')}<div class="clock" id="clock" data-end="${S.g.kana ? '発表！' : 'せーの！'}"></div></div>
      ${foot(btn(S.g.kana ? '全員、発表した' : '全員、言った', 'askDone', '', 'main'))}`,
    pick() {
      if (S.g.game === 'itchi' && S.players.length === 2) return `${head()}<div class="mid"><p>${S.g.q}</p>${big('2人の答えは？', 'h1')}</div>
        ${foot(`<div class="two">${btn('そろった', 'pair', 'same')}${btn('ずれた', 'pair', 'differ')}</div>`)}`;
      const { kana, picked } = S.g, n = picked.length;
      return `${head()}<div class="mid">${big(kana ? '一番票を集めたのは？' : 'ずれたのは？', 'h1')}<p>${kana ? '「せーの」で、自分以外の一番いい答えの人を指さす。<br>同数なら2人まで' : '一番多い答えと違う人を押す。<br>同数で割れたら、全員を押す'}</p></div>
        ${foot(names('pick', S.players, picked) + (kana && !n ? '<button class="btn main" disabled>名前を押す</button>' : btn(!n ? '全員そろった！' : !kana && n === S.players.length ? '全員ばらばら（罰なし）' : `この${n}人で決定`, 'picked', '', 'main')))}`;
    },
    judge: () => `${head()}<div class="mid"><div class="tops ${S.g.picked.length > 1 ? 'pair' : ''}">${S.g.picked.map(face).join('')}</div><h1 tabindex="-1">${S.g.picked.map(nameOf).join('と')}が選ぶ</h1><p>罰を受ける人を1人</p></div>
      ${foot(names('judge', S.players.filter(p => !S.g.picked.includes(p.id))) + btn('今回はなし', 'judge', 'none'))}`,

    bombReady: () => `${head(link('お題を変える', 'redraw'))}<div class="mid"><p>お題</p>${big(S.g.q, 'h1')}<p class="turn">${face(turn().id)}最初は${esc(turn().name)}</p></div>${foot(btn('点火する', 'light', '', 'main'))}`,
    bomb() {
      const next = S.players[(S.g.turn + 1) % S.players.length];
      return `${bar('', 'pause', 'close', 'やめる')}<div class="fuse">${big(S.g.q)}<h1 tabindex="-1" class="turn">${face(turn().id)}${esc(turn().name)}</h1></div>
      <div class="mid">${ART.bomb}</div>
      ${foot(`<button class="btn main huge" data-a="passBomb">言えた！<span>${face(next.id)}${esc(next.name)}に渡す</span></button>`)}`;
    },

    // 話し合い。始める前も同じ並びで見せて、押したら時計だけが動き出すようにする
    talkReady: () => screens.talk(),
    talk() {
      const { cat, ask, opener, tied, wolves } = S.g, on = S.screen === 'talk';
      return `${head(on ? link('言葉を見直す', 'peek') : '')}<div class="mid"><p class="turn">${tied ? '同数でした。話して、もう一度投票' : `${face(opener)}${nameOf(opener)}から順に答える`}</p>
        ${big(WOLF_ASK[cat][ask], 'h1')}<div>${btn('別の質問', 'askMore', '', 'soft')}</div></div>
        ${foot(on ? `<div class="time"><div class="clock" id="clock"></div>${btn('＋1分', 'more', '', 'soft')}</div>${btn(wolves.length > 1 ? '投票へ（ウルフは2人）' : '投票へ', 'accuse', '', 'main')}`
          : `<p>真ん中に置く。ばれない程度に答える</p>${btn(`${S.wolf.min}分の話し合いをはじめる`, 'talk', '', 'main')}`)}`;
    },
    accuse: () => `${head(link('話し合いへ', 'talkBack'))}<div class="mid">${big('せーので指をさす', 'h1')}<p>一番多くさされた人を選ぶ${S.g.wolves.length > 1 ? '。ウルフを1人でも当てれば成功' : ''}</p></div>
      ${foot(names('accused', S.players) + btn(S.g.tied ? 'また同数（ウルフの勝ち）' : '同数で決まらない', 'accused', 'tie'))}`,
    chance: () => `${head()}<div class="mid"><div class="tops">${face(S.g.caught)}</div>${big(`${nameOf(S.g.caught)}がウルフ！`, 'h1')}
      <p>最後のチャンス。みんなの言葉を当てたら逆転勝ち。${S.g.wolves.length > 1 ? '<br>もう1人のウルフは、まだ名乗らない' : ''}</p></div>
      ${foot(`<div class="two">${btn('当たった', 'guess', 'yes')}${btn('外れた', 'guess', 'no')}</div>`)}`,

    result() {
      const g = S.g;
      if (g.step != null) return `<div class="bar-top"><b>${GAMES[g.game].title}</b></div><div class="mid reveal">${reveals[g.game](g, g.step)}</div><p class="small skip">画面を押すと、すぐ全部出ます</p>`;
      const lose = g.losers.length, boom = g.fresh && (g.game === 'bakudan' || g.game === 'card') ? '<div class="boom" aria-hidden="true"></div>' : '';
      return `${boom}<div class="bar-top"><button data-a="home" data-v="">${ico('back')}ほかのゲーム</button></div>
        <div class="mid ended">${g.game === 'card' ? ART.skull : ''}${big(headline(g), 'h1')}${lose ? slip(g) : `${g.game === 'majority' ? '' : crowd(S.players.map(p => p.id))}<p>今回は罰なし${link(g.undone ? '記録を戻す' : '記録を取り消す', 'undo')}</p>`}
        ${details[g.game]?.(g) || ''}
        ${g.water ? `<p class="water">${ico('glass')}お冷タイム。全員で水を飲みましょう</p>` : ''}</div>
        ${foot(`<div class="again">${btn('もう一回', 'start', '', 'main')}<button class="btn next" data-a="next" data-v=""><span>次は<span class="sr">${GAMES[S.next].title}</span></span>${sign(S.next)}</button></div>`)}`;
    }
  };

  // ---------- 結果の見せ方 ----------
  function headline(g) {
    const lose = g.losers.length;
    if (g.game === 'jikaku') return lose ? '自覚なし！' : '全員、自覚あり';
    if (g.game === 'bakudan') return 'ドカーン！';
    if (g.game === 'itchi') return g.all ? '見事にばらばら' : lose ? 'そろわなかった！' : '全員一致！';
    if (g.game === 'kashira') return `一番は${g.picked.map(nameOf).join('と')}`;
    if (g.game === 'wolf') return g.note;
    if (g.game === 'ng') return lose ? '言っちゃった！' : '全員、守りきった';
    if (g.game === 'stop') return '大はずれ！';
    if (g.game === 'card') return 'ドクロ！';
    const all = g.picks.every(p => p.v === g.picks[0].v);
    return lose ? '少数派、発見！' : all ? '全員一致！' : '引き分け';
  }
  // 罰の紙。色の付いた画面の中で、白い紙はこれだけ。人数が少ないほど顔を大きく出す
  function slip(g) {
    const same = g.losers.every(l => l.text === g.losers[0].text), n = g.losers.length;
    const undo = link(g.undone ? '元に戻す' : '取り消す', 'undo');
    return `<div class="slip ${g.undone ? 'undone' : ''}">${undo}<p role="status" class="seal">${g.undone ? '記録を取り消しました' : '罰'}</p>
      ${same ? `<div class="losers n${Math.min(n, 3)}">${g.losers.map(l => `<span>${face(l.id)}<b>${nameOf(l.id)}</b></span>`).join('')}</div><p class="big ${g.losers[0].text.length > 12 ? 'long' : ''}">${g.losers[0].text}</p>`
        : g.losers.map(l => `<div class="row">${who(l.id)}<b>${l.text}</b></div>`).join('')}</div>`;
  }
  const gap = (g, t) => `${t.ms < g.target * 1000 ? '−' : '＋'}${Math.abs(t.ms / 1000 - g.target).toFixed(2)}秒`;
  const stopRow = (g, t, i, cls = '') => `<div class="row ${cls}"><i>${i + 1}</i>${who(t.id)}<b class="num">${gap(g, t)}</b></div>`;
  const guessOf = (g, id) => g.votes.find(v => v.by === id).me;
  const sideFaces = (g, v) => g.picks.filter(p => p.v === v).map(p => `<span>${face(p.id)}<b>${nameOf(p.id)}</b></span>`).join('');
  const board = (g, open) => `<div class="board ${open ? 'open' : ''}">${g.pair.map((t, v) => `<div><p>${t}</p><b>${open ? g.picks.filter(p => p.v === v).length + '人' : '？'}</b><div class="crowd">${open ? sideFaces(g, v) : ''}</div></div>`).join('')}</div>`;

  // 1つずつめくる画面。step は今いくつ目か
  const reveals = {
    jikaku(g, step) {
      const n = g.tops.length;
      return `<p>この中で一番</p>${step ? `<p class="mini">${g.q}</p>` : big(g.q, 'h1')}<p>なのは…</p>
        ${step ? `<div class="tops ${n > 1 ? 'pair' : ''} ${step === 1 ? 'pop' : ''}">${g.tops.slice(0, 6).map(face).join('')}</div>${step === 1 ? `${big(g.tops.map(nameOf).join('、'), 'h1')}<p class="mini">${g.counts[0].n}票</p>`
          : `<p>${n > 1 ? '本人たちの予想は' : `${nameOf(g.tops[0])}の予想は`}</p>${n > 1 ? `<div class="guesses">${g.tops.map(id => `<p><b>${nameOf(id)}</b>「${guessOf(g, id) ? '選ばれる' : '選ばれない'}」</p>`).join('')}</div>` : big(guessOf(g, g.tops[0]) ? '「選ばれる」' : '「選ばれない」', 'h1')}`}` : ''}`;
    },
    majority: (g, step) => `<h1 tabindex="-1">${!step ? '多かったのは…' : g.losers.length ? '分かれた！' : headline(g)}</h1>${board(g, step)}${step ? '' : crowd(S.players.map(p => p.id))}`,
    stop: (g, step) => `<h1 tabindex="-1" class="goal"><b>${g.target}秒</b>に近い順</h1><div class="lines">${g.times.map((t, i) => i <= step ? stopRow(g, t, i, i === step ? 'new' : '') : `<div class="row"><i>${i + 1}</i></div>`).join('')}</div>`
  };
  // 罰の下に出す内訳
  const details = {
    jikaku: g => `<div class="lines"><p>一番「${g.q}」なのは</p>${g.counts.map(c => { const me = guessOf(g, c.id), ok = me === g.tops.includes(c.id);
      return `<div class="row vote">${face(c.id)}<b>${nameOf(c.id)}</b><i><i style="width:${c.n / g.counts[0].n * 100}%"></i></i><span>${c.n}票</span><span class="${ok ? '' : 'miss'}">予想「${me ? '選ばれる' : '選ばれない'}」${ok ? '○' : '×'}</span></div>`; }).join('')}${g.tops.length > 1 ? '<p class="small">同数なので全員1位です。</p>' : ''}</div>`,
    itchi: g => `<p class="lines">お題「${g.q}」</p>`,
    kashira: g => `<p class="lines">「${g.kana}」から始まる「${g.q}」</p>`,
    wolf: g => `<div class="lines pairs"><div><p>みんなの言葉</p><b>${g.common}</b></div><div><p>ウルフ（${g.wolves.map(nameOf).join('、')}）</p><b>${g.odd}</b></div></div>`,
    ng: g => `<div class="lines words">${g.words.map(w => `<div>${face(w.id)}<span>${nameOf(w.id)}<b>${esc(w.word)}</b></span></div>`).join('')}</div>`,
    majority: g => board(g, true),
    stop: g => `<div class="lines"><p>${g.target}秒に近い順</p>${g.times.map((t, i) => stopRow(g, t, i)).join('')}</div>`
  };

  // ---------- 結果発表 ----------
  const ranking = () => [...S.players].sort((a, b) => b.lost - a.lost);
  // 記録を見て、1人に1つずつ称号を付ける。同じ称号は1人だけにし、残った人には記録の事実を使う
  function titles(rank) {
    const given = {}, used = new Set();
    for (const p of rank) {
      const lost = S.log.map(l => l.losers.includes(p.id)), run = want => Math.max(0, ...lost.join().split(String(!want)).map(s => s.split(want).length - 1));
      const mine = S.log.filter((_, i) => lost[i]).map(l => l.game), worst = [...new Set(mine)].map(k => [k, mine.filter(x => x === k).length]).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]);
      const list = p.lost ? [
        p.lost === rank[0].lost && '今日の主役', ...worst.map(([k]) => `「${GAMES[k].title}」が苦手`), run(true) > 1 && `${run(true)}回続けて負け`,
        p.lost === 1 && rank[0].lost > 1 && 'ほぼ無傷', lost[0] && '最初に負けた人', lost.at(-1) && '最後に負けた人', run(false) > 2 && `${run(false)}回続けてセーフ`, 'いい勝負', ...worst.map(([k, n]) => `「${GAMES[k].title}」で${n}敗`), ...mine.map(k => `「${GAMES[k].title}」で1敗`)
      ] : [S.log.length >= 3 && '最後まで無傷', '負けなし'];
      given[p.id] = list.find(t => t && (!used.has(t) || t === '負けなし')) || '';
      used.add(given[p.id]);
    }
    return given;
  }
  function finalText() {
    const rank = ranking(), names = titles(rank), url = document.querySelector('meta[property="og:url"]').content;
    return `飲みゲーまとめ 今日の結果（${S.log.length}回）\n` + rank.map(p => `${p.name}：${p.lost ? `負け${p.lost}回` : '0回'}${names[p.id] && `（${names[p.id]}）`}`).join('\n') + `\n${url}`;
  }

  // ---------- 描く ----------
  // iPhoneは、言葉の切れ目で改行する指定（auto-phrase）に対応していない。単語に分け、助詞や送りがなは前の語につないで、切ってよい所に印を入れる
  const words = Intl.Segmenter && new Intl.Segmenter('ja', { granularity: 'word' });
  function phrase() {
    if (!words) return;
    for (const el of app.querySelectorAll('.big,h1,.mid>p,.rules li,.mini,.row>b,.versus button,.board p,.lines>p,.age')) {
      for (const node of [...el.childNodes]) {
        if (node.nodeType !== 3 || node.data.trim().length < 6) continue;
        const parts = [];
        let before = '';
        for (const { segment } of words.segment(node.data)) {
          // 「早口言葉」「ソフトドリンク」のような、続けて読む言葉は途中で切らない
          const joins = (/^[一-龠]{1,2}$/.test(segment) && /^[一-龠]{1,2}$/.test(before)) || /^[ァ-ヶー]+\|[ァ-ヶー]+$/.test(before + '|' + segment) || /^[ぁ-んー、。！？」）』・…／\s]+$/.test(segment) && !(/^[をにはがでともの]$/.test(before) && segment.length > 1 && !/^い[えう]/.test(segment));
          if (parts.length && (joins || /[「（『0-9０-９\s]$/.test(before))) parts[parts.length - 1] += segment; else parts.push(segment);
          before = segment;
        }
        el.style.setProperty('--m', Math.max(...parts.map(t => t.length)));   // 一番長いまとまりが1行に入る大きさに抑える
        node.replaceWith(...parts.flatMap((t, i) => i ? [document.createElement('wbr'), t] : [t]));
        el.classList.add('cut');
      }
    }
  }
  let holding = false;                    // 秘密の言葉を、押して見ている最中か
  function render() {
    holding = false;
    Object.assign(document.body.dataset, { game: S.g?.game || '', screen: S.screen, dark: false });   // 背景をゲームの色に合わせる
    app.innerHTML = screens[S.screen]();
    if (S.g) S.g.fresh = false;
    phrase();
    showClock();
    // 上の時刻や電池の帯も、画面と同じ色にする
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).getPropertyValue('--stage').trim();
  }
  function reveal() {
    holding = true;
    document.body.dataset.dark = true;
    document.getElementById('secret').innerHTML = secret();
    phrase();
  }
  function conceal() {
    if (!holding) return;
    document.getElementById('secret').innerHTML = '';
    S.g.saw = true;
    show(false, 'hold', '');
  }

  // ---------- 時間の管理 ----------
  // 「残り秒数を1ずつ減らす」方式は、画面を閉じると止まってずれる。終わる時刻との差を毎回計算する
  function showClock() {
    const el = document.getElementById('clock');
    if (!el) return;
    const sec = Math.max(0, Math.ceil((S.g.until - Date.now()) / 1000));
    el.textContent = sec ? (el.dataset.end ? sec : Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')) : el.dataset.end || '時間です';
    el.classList.toggle('hurry', sec > 0 && sec <= 10);
    el.classList.toggle('rang', !sec);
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
  let lockUntil = 0, unlock, beat;
  // 押したまま画面が変わったら（爆発など）、その指を離しても、次の画面の同じ場所にあるボタンは押さない
  let down = false, stale = false;
  function show(moved, action, value) {
    if (moved) stale = down;
    save(); keepAwake(playing());
    // 二度押しの2回目が、次の画面のボタンに当たらないようにする。画面が変わってからしばらくは、薄い色にして受け付けない
    const wait = !moved && S.g?.step != null ? 0 : !moved || !playing() ? 350 : S.screen === 'result' ? 1200 : 900;
    lockUntil = Date.now() + wait;
    document.body.dataset.wait = wait > 350;
    clearTimeout(unlock); unlock = setTimeout(() => { document.body.dataset.wait = false; }, wait);
    const paint = () => {
      app.className = moved ? 'enter' : '';
      render();
      // 描き直すとボタンは作り直される。キーボードの位置を、画面が同じなら押したボタンへ、変わったなら見出しへ移す
      if (moved) scrollTo(0, 0);
      app.querySelector('.new')?.scrollIntoView({ block: 'center' });                       // 人数が多いと、めくった行が画面の下に隠れるため
      const same = !moved && [...app.querySelectorAll('button:enabled')].find(b => b.dataset.a === action && b.dataset.v === value);
      const name = action === 'edit' && value && document.getElementById('name-' + value);   // 顔を押して来たら、その人の名前をすぐ打てるように
      (same || name || app.querySelector('h1'))?.focus({ preventScroll: !name });
    };
    // ホームの看板を押したら、その看板がそのまま次の画面の上へ広がる
    const from = moved && S.screen === 'rules' && document.startViewTransition && !calm() && [...app.querySelectorAll('.lead .sign,.games .sign')].find(x => x.closest('button').dataset.v === S.g.game);
    if (from) {
      from.style.viewTransitionName = 'sign';
      document.startViewTransition(paint).ready.catch(() => {});
    } else paint();
    // 結果を1つずつめくる
    clearTimeout(beat);
    if (S.screen === 'result' && S.g.step != null) beat = setTimeout(() => {
      const end = ++S.g.step >= PACE[S.g.game](S.g).length;
      if (end) S.g.step = null;
      beep(end ? 180 : 440, end ? .5 : .1, 'triangle');
      show(end, '', '');
    }, PACE[S.g.game](S.g)[S.g.step]);
    // ホームと確認の画面の外では履歴を1つ積み、「戻る」でアプリの外に出ないようにする
    const inside = S.screen !== 'home' && S.screen !== 'pause';
    if (inside && !history.state) history.pushState({ inside }, '');
    if (!inside && history.state) history.back();
  }
  const playing = () => !!S.g && S.screen !== 'rules' && S.screen !== 'edit';

  // ボタンは描き直しのたびに作り直されるので、親の #app で1回だけ受け取る（イベント委譲）
  const tap = e => {
    if (Date.now() < lockUntil) return;
    if (S.screen === 'result' && S.g.step != null) { S.g.step = null; show(true); return; }   // めくっている途中で押したら、すぐ全部出す
    const b = e.target.closest('[data-a]');
    if (b?.dataset.a === 'showWord') holding ? conceal() : reveal();   // 押し続けられない人（読み上げを使う人など）は、押すたびに切り替える
    else if (b && b.dataset.a !== 'hold') press(b.dataset.a, b.dataset.v);
  };
  app.addEventListener('click', e => { if (stale && e.detail) stale = false; else tap(e); });   // detail が 0 なのは、キーボードで押したとき
  // 0.01秒を競う「止める」だけは、指を離したときではなく、触れた瞬間に受け取る
  app.addEventListener('pointerdown', e => {
    down = true; stale = false;
    if (e.button !== 0) return;
    if (e.target.closest('[data-a=stopNow]')) tap(e);
    if (e.target.closest('[data-a=hold]') && Date.now() >= lockUntil) reveal();
  });
  // 秘密の言葉は、指やキーを離したら、画面のどこであっても消す
  for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, () => { down = false; conceal(); });
  app.addEventListener('keyup', e => { if (e.target.closest('[data-a=hold]')) conceal(); });
  app.addEventListener('contextmenu', e => { if (e.target.closest('[data-a=hold]')) e.preventDefault(); });   // 長押しのメニューを出さない
  app.addEventListener('toggle', e => { S.fold = e.target.open; }, true);
  app.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-a=hold]')) { e.preventDefault(); if (!e.repeat && Date.now() >= lockUntil) reveal(); return; }
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;   // 変換を決めるEnterでは動かさない
    // お題の入力欄では「足す」と同じにする
    if (e.target.id === 'new-odai') { press('odaiAdd'); document.getElementById('new-odai').focus(); }
    // 名前の欄では次の人へ。最後の人なら1人足す
    if (e.target.dataset.id && S.screen === 'pass') e.target.blur();
    else if (e.target.dataset.id) {
      const last = +e.target.dataset.id === S.players.at(-1).id;
      if (last && S.players.length < 12) press('add');
      const boxes = [...app.querySelectorAll('input')], at = boxes.findIndex(b => b.dataset.id === e.target.dataset.id);
      (boxes[at + 1] || boxes[at]).focus();
    }
  });
  app.addEventListener('input', e => {
    if (e.target.id === 'new-odai') S.draft = e.target.value;
    const p = playerById(+e.target.dataset.id);
    if (!p) return;
    p.name = e.target.value.trim() || animal(p.id); save();
    if (S.screen === 'pass') app.querySelector('h1').textContent = p.name;
  });
  // スマホやブラウザの「戻る」
  addEventListener('popstate', () => {
    if (S.screen === 'home' || S.screen === 'pause') return;
    press(S.screen === 'edit' ? 'doneEdit' : !S.g || nothingToLose() ? 'home' : 'pause');
  });
  // ほかのアプリから戻ってきたとき。消灯の防止は画面を離れると外れるので、かけ直す
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return conceal();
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
    S.g.fresh = false; S.g.step = null;
    if (S.screen !== 'result' && S.screen !== 'pause') actions.pause();
  }
  function start(kept) {
    const now = load();
    S.next = nextGame();
    comeBack(now);
    if (!S.g) newNight();
    if (kept?.screen) S = kept;                    // アプリが更新されたときは、途中の状態から続ける
    render();
  }
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => S);
  if (hot?.ready) hot.ready(start); else start(hot?.data);
}
