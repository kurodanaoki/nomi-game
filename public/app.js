// 飲みゲーまとめ：画面とゲームの進行
// 仕組みは3段階のくり返し。
//   1. ボタンを押す → 2. actions の関数が状態 S を書き換える → 3. render() が S を見て画面を描き直す
// 「今どうなっているか」を S だけにまとめると、画面とデータが食い違いにくくなる。
{
  const app = document.getElementById('app');
  const SAVE_KEY = 'nomi-game-v1';

  let S = {
    screen: 'home',                       // 今の画面の名前（下の screens のどれか）
    players: ['1番さん', '2番さん', '3番さん', '4番さん'].map((name, i) => ({ id: i + 1, name, lost: 0, sips: 0 })),
    penalty: 'sip',                       // 罰ゲーム：sip=一口 / neta=ひとネタ / mix=おまかせ
    sound: true,
    rounds: 0,                            // 遊んだ回数。お冷タイムの判定に使う
    used: { jikaku: [], bakudan: [], wolf: [] }, // 出したお題の番号。同じお題が続くのを防ぐ
    g: null                               // 遊んでいるゲームの途中経過
  };

  const GAMES = {
    jikaku: { title: '自覚ある？', min: 3, info: '3人から\n約3分', rules: [
      '「この中で一番〇〇なのは？」に、1人ずつ隠れて投票します。',
      '続けて「自分が1位になるか」も予想します。',
      '予想を外した人、つまり自覚がなかった人が負けです。1位でも予想が当たれば助かります。'] },
    bakudan: { title: 'お題爆弾', min: 2, info: '2人から\n約1分', rules: [
      'お題に合う答えを1つ言ったら、ボタンを押して次の人にスマホを渡します。',
      '爆発までの時間は毎回変わり、画面には出ません。',
      '爆発したときに持っていた人が負けです。前の人と同じ答えは使えません。'] },
    wolf: { title: 'ワードウルフ', min: 3, info: '3人から\n約5分', rules: [
      '1人ずつ言葉を見ます。1人だけ、少し違う言葉を持つ「ウルフ」がいます。',
      '自分がウルフかどうかは分かりません。3分間、言葉について話して探ります。',
      '多数決でウルフを当てます。見つかったウルフも、みんなの言葉を当てれば逆転勝ちです。'] }
  };

  // ---------- 小さな道具 ----------
  const rand = n => Math.floor(Math.random() * n);
  // 名前に < などが入っても、HTMLとして解釈させない
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const playerById = id => S.players.find(p => p.id === id);
  const nameOf = id => esc(playerById(id).name);

  // まだ出していないお題を1つ選ぶ。全部出し切ったら最初に戻る
  function draw(kind) {
    const list = ODAI[kind];
    let rest = list.map((_, i) => i).filter(i => !S.used[kind].includes(i));
    if (!rest.length) { S.used[kind] = []; rest = list.map((_, i) => i); }
    const i = rest[rand(rest.length)];
    S.used[kind].push(i);
    return list[i];
  }

  // 名前と設定を端末に残す。保存できない環境でも遊べるように try で囲む
  function save() {
    const { players, penalty, sound, used, rounds } = S;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ players, penalty, sound, used, rounds })); } catch {}
  }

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

  // ---------- 勝敗と罰ゲーム ----------
  // 負けた人のidの配列を受け取り、罰を決めて結果画面へ進む
  function finish(losers) {
    // 取り消し用に、記録する前の値を控えておく
    S.g.before = { rounds: S.rounds, players: S.players.map(p => ({ id: p.id, lost: p.lost, sips: p.sips })) };
    S.rounds++;
    S.g.losers = losers.map(id => {
      const p = playerById(id);
      let kind = S.penalty === 'mix' ? (rand(2) ? 'sip' : 'neta') : S.penalty;
      if (p.sips >= 2) kind = 'neta';     // 一口が2回続いた人は、次は飲まない罰にする
      p.lost++;
      p.sips = kind === 'sip' ? p.sips + 1 : 0;
      return { id, text: kind === 'sip' ? '好きな飲みものを一口' : ODAI.hitoneta[rand(ODAI.hitoneta.length)] };
    });
    // 負けなかった人は「続けて一口」の数を0に戻す
    S.players.forEach(p => { if (!losers.includes(p.id)) p.sips = 0; });
    S.g.water = S.rounds % 4 === 0;
    S.screen = 'result';
  }

  // ---------- ボタンを押したときの処理 ----------
  const actions = {
    home() { S.screen = 'home'; S.g = null; },
    edit() { S.screen = 'edit'; },
    about() { S.screen = 'about'; },
    penalty(v) { S.penalty = v; },
    sound() { S.sound = !S.sound; unlockAudio(); },
    add() {
      const id = Math.max(0, ...S.players.map(p => p.id)) + 1;
      S.players.push({ id, name: id + '番さん', lost: 0, sips: 0 });
    },
    remove(id) { if (S.players.length > 2) S.players = S.players.filter(p => p.id !== +id); },
    reset() { S.players.forEach(p => { p.lost = 0; p.sips = 0; }); S.rounds = 0; },
    doneEdit() {
      S.players.forEach(p => { p.name = p.name.trim() || p.id + '番さん'; });
      S.screen = 'home';
    },
    rules(game) { S.screen = 'rules'; S.g = { game }; },
    start() {
      const game = S.g.game;
      unlockAudio();
      S.g = { game, turn: 0 };            // turn = 今スマホを持つ人が何番目か
      if (game === 'jikaku') { S.g.q = draw('jikaku'); S.g.votes = []; S.screen = 'pass'; }
      if (game === 'bakudan') { S.g.q = draw('bakudan'); S.g.turn = rand(S.players.length); S.screen = 'bombReady'; }
      if (game === 'wolf') {
        const pair = draw('wolf'), swap = rand(2);   // どちらの言葉がウルフ側になるかも毎回変える
        S.g.common = pair[swap]; S.g.odd = pair[1 - swap];
        S.g.wolf = S.players[rand(S.players.length)].id;
        S.screen = 'pass';
      }
    },
    open() { S.screen = S.g.game === 'jikaku' ? 'vote' : 'word'; },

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
    redraw() { S.g.q = draw('bakudan'); },
    light() {
      unlockAudio();
      S.g.from = Date.now();
      S.g.until = S.g.from + (15 + S.players.length * 3 + rand(25)) * 1000;
      S.screen = 'bomb';
    },
    passBomb() { S.g.turn = (S.g.turn + 1) % S.players.length; },

    // ワードウルフ
    seen() { nextPerson('talkReady'); },
    talk() { unlockAudio(); S.g.until = Date.now() + 180000; S.screen = 'talk'; },
    more() { S.g.until = Math.max(S.g.until, Date.now()) + 60000; },
    accuse() { S.screen = 'accuse'; },
    accused(id) {
      if (+id === S.g.wolf) S.screen = 'chance';
      else { S.g.note = id === 'tie' ? '票が割れたので、ウルフの勝ち' : nameOf(+id) + 'はウルフではありませんでした'; wolfWins(); }
    },
    guess(v) {
      if (v === 'yes') { S.g.note = 'ウルフの逆転勝ち'; wolfWins(); }
      else { S.g.note = 'みんなの勝ち'; finish([S.g.wolf]); }
    },

    undo() {
      S.rounds = S.g.before.rounds;
      S.g.before.players.forEach(b => Object.assign(playerById(b.id), b));
      S.screen = 'home'; S.g = null;
    }
  };
  function wolfWins() { finish(S.players.map(p => p.id).filter(id => id !== S.g.wolf)); }
  // 次の人へ回す。全員が終わったら、指定した画面へ進む
  function nextPerson(after) {
    S.g.turn++;
    S.screen = S.g.turn < S.players.length ? 'pass' : after;
  }

  // ---------- 画面の部品 ----------
  const btn = (text, action, value = '', cls = '') =>
    `<button class="${cls}" data-a="${action}" data-v="${value}">${text}</button>`;
  const head = () => `<div class="top"><b>${GAMES[S.g.game].title}</b>${btn('やめる', 'home')}</div>`;
  const names = (action, list) => `<div class="grid">${list.map(p => btn(esc(p.name), action, p.id)).join('')}</div>`;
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
  const BOMB = `<svg class="bomb" viewBox="0 0 200 200" aria-hidden="true">
    <path d="M128 48Q140 14 172 26" fill="none" stroke="#fff6dc" stroke-width="7" stroke-linecap="round"/>
    <path d="M174 4l5 14 15-3-9 12 9 12-15-3-5 14-5-14-15 3 9-12-9-12 15 3z" fill="#ffc931"/>
    <rect x="104" y="40" width="40" height="28" rx="4" transform="rotate(24 124 54)" fill="#3b2a27"/>
    <circle cx="92" cy="122" r="72" fill="#1c1210"/><path d="M42 104Q52 74 80 66" fill="none" stroke="#fff6dc" stroke-width="9" stroke-linecap="round"/>
    <g fill="#fff6dc"><circle cx="70" cy="120" r="11"/><circle cx="116" cy="120" r="11"/></g>
    <circle cx="73" cy="122" r="5"/><circle cx="113" cy="122" r="5"/>
    <path d="M54 100l24 8M132 100l-24 8M74 152q19-16 38 0" fill="none" stroke="#ffc931" stroke-width="6" stroke-linecap="round"/></svg>`;

  // ---------- 画面ごとのHTML ----------
  const screens = {
    home: () => `
      <div class="top"><h1 tabindex="-1">飲みゲーまとめ</h1>${btn(S.sound ? '音あり' : '音なし', 'sound')}</div>
      <p class="age">お酒は20歳から。ソフトドリンクでも遊べます。</p>
      <div class="rail">${Object.entries(GAMES).map(([k, g]) =>
        `<button class="slip" data-a="rules" data-v="${k}"><b>${g.title}</b><span>${g.info.replace('\n', '<br>')}</span></button>`).join('')}</div>
      <section class="paper"><div class="top"><h2>参加者と負けた回数</h2>${btn('編集', 'edit')}</div>
        ${S.players.map(p => `<div class="row"><b>${esc(p.name)}</b>${tally(p.lost)}</div>`).join('')}</section>
      <section><h2 style="margin-bottom:8px">罰ゲーム</h2>
        ${seg('penalty', S.penalty, [['sip', '一口'], ['neta', 'ひとネタ'], ['mix', 'おまかせ']])}
        <p class="small" style="margin-top:8px">「一口」は好きな飲みもので。飲めない人にすすめない、一気飲みはしない、飲んだら運転しない。</p></section>
      ${btn('使い方と記録の扱い', 'about')}`,

    about: () => `
      <h1 tabindex="-1">使い方と記録の扱い</h1>
      <section class="paper"><h2>お酒について</h2><p>20歳未満の飲酒は法律で禁止されています。妊娠中や授乳中の人、薬を飲んでいる人、運転する人も、お酒なしで遊んでください。具合の悪い人がいたら、すぐにゲームをやめてください。</p></section>
      <section class="paper"><h2>保存するもの</h2><p>参加者の名前、負けた回数、設定、出たお題の番号を、このスマホのブラウザの中だけに保存します。作った人にも、ほかの人にも送られません。ブラウザのサイトデータを消すと、記録も消えます。</p></section>
      <section class="paper"><h2>外部との通信</h2><p>ページの配信にCloudflare、文字の表示にGoogle Fontsを使っています。そのとき、IPアドレスなどの接続情報がそれぞれの会社に届きます。</p></section>
      <section class="paper"><h2>音が鳴らないとき</h2><p>iPhoneは、本体の消音モードを解除して音量を上げてください。</p></section>
      ${/^https:\/\//.test(CONTACT_URL) ? `<p><a href="${esc(CONTACT_URL)}" target="_blank" rel="noopener">問い合わせ</a></p>` : ''}
      ${btn('戻る', 'home', '', 'main')}`,

    edit: () => `
      <h1 tabindex="-1">参加者</h1><p>座っている順に並べてください。「お題爆弾」はこの順に回ります。</p>
      <section class="paper">${S.players.map(p => `<div class="edit">
        <input id="name-${p.id}" data-id="${p.id}" value="${esc(p.name)}" maxlength="10" aria-label="名前" autocomplete="off">
        ${S.players.length > 2 ? btn('外す', 'remove', p.id) : ''}</div>`).join('')}
        ${S.players.length < 12 ? btn('1人追加', 'add') : ''}</section>
      ${btn('決定', 'doneEdit', '', 'main')}${btn('負けた回数を0に戻す', 'reset')}`,

    rules() {
      const g = GAMES[S.g.game], enough = S.players.length >= g.min;
      return `${head()}<div class="mid"><h1 tabindex="-1">${g.title}</h1>
        <div class="paper"><ol>${g.rules.map(r => `<li>${r}</li>`).join('')}</ol></div></div>
        ${enough ? btn(`${S.players.length}人ではじめる`, 'start', '', 'main')
          : `<p>このゲームは${g.min}人から遊べます。</p>${btn('参加者を追加', 'edit', '', 'main')}`}`;
    },

    // 秘密の画面の前に必ずはさみ、前の人に中身が見えないようにする
    pass: () => `${head()}<div class="mid"><p>スマホを渡してください</p>
      <h1 tabindex="-1" style="font-size:46px">${esc(S.players[S.g.turn].name)}</h1>
      <p>ほかの人は画面を見ないでください。</p></div>${btn('受け取った', 'open', '', 'main')}`,

    vote: () => `${head()}<div class="mid"><div class="paper"><p>この中で一番</p><h1 tabindex="-1" class="big">${S.g.q}</h1><p>なのは？</p></div>
      ${names('vote', S.players.filter((_, i) => i !== S.g.turn))}</div>`,
    predict: () => `${head()}<div class="mid"><p>「${S.g.q}」で</p><h1 tabindex="-1">自分が1位に選ばれると思う？</h1>
      <div class="grid">${btn('選ばれる', 'predict', 'yes')}${btn('選ばれない', 'predict', 'no')}</div></div>${btn('投票をやり直す', 'revote')}`,
    jikakuReady: () => `${head()}<div class="mid"><h1 tabindex="-1">全員の投票が終わりました</h1><p>スマホを真ん中に置いて、みんなで見てください。</p></div>
      ${btn('結果を見る', 'jikakuResult', '', 'main')}`,

    bombReady: () => `${head()}<div class="mid"><div class="paper"><p>お題</p><h1 tabindex="-1" class="big">${S.g.q}</h1></div>
      <p>最初は<b>${esc(S.players[S.g.turn].name)}</b>です。</p></div>${btn('点火する', 'light', '', 'main')}${btn('お題を変える', 'redraw')}`,
    bomb: () => `<div class="paper" style="text-align:center"><p style="font-size:22px;font-weight:700">お題：${S.g.q}</p><h1 tabindex="-1" class="big">${esc(S.players[S.g.turn].name)}</h1></div>
      <div class="mid">${BOMB}</div>
      <button class="main" style="min-height:112px" data-a="passBomb">言えた！<br>${esc(S.players[(S.g.turn + 1) % S.players.length].name)}に渡す</button>`,

    word() {
      const me = S.players[S.g.turn].id;
      return `${head()}<div class="mid"><p>${nameOf(me)}の言葉</p><div class="paper"><h1 tabindex="-1" class="big" style="font-size:40px">${me === S.g.wolf ? S.g.odd : S.g.common}</h1></div>
        <p>声に出さずに覚えてください。</p></div>${btn('覚えたので隠す', 'seen', '', 'main')}`;
    },
    talkReady: () => `${head()}<div class="mid"><h1 tabindex="-1">全員が言葉を見ました</h1><p>自分の言葉について、ばれない程度に話しましょう。はじめは「食べる？」「よく行く？」のような広い質問がおすすめです。</p></div>
      ${btn('話し合いをはじめる', 'talk', '', 'main')}`,
    talk: () => `${head()}<div class="mid"><h1 tabindex="-1" style="text-align:center">ウルフは誰？</h1><div class="clock" id="clock"></div></div>
      ${btn('投票へ進む', 'accuse', '', 'main')}${btn('1分延長', 'more')}`,
    accuse: () => `${head()}<div class="mid"><h1 tabindex="-1">「せーの」で指をさす</h1><p>一番多くさされた人を選んでください。</p>
      ${names('accused', S.players)}${btn('同数で決まらない', 'accused', 'tie')}</div>`,
    chance: () => `${head()}<div class="mid"><h1 tabindex="-1">${nameOf(S.g.wolf)}がウルフ！</h1>
      <p>ウルフは、みんなの言葉が何だったか1回だけ答えてください。当たれば逆転勝ちです。</p>
      <div class="grid">${btn('当たった', 'guess', 'yes')}${btn('外れた', 'guess', 'no')}</div></div>`,

    result() {
      const g = S.g;
      let detail = '', title = '';
      if (g.game === 'jikaku') {
        title = g.losers.length ? '自覚なし！' : '全員、自覚あり';
        const max = g.counts[0].n;
        detail = `<div class="paper votes"><p>一番「${g.q}」なのは</p>${g.counts.map(c =>
          `<div class="v"><b>${nameOf(c.id)}</b><div>${c.n ? `<div class="bar" style="width:${c.n / max * 100}%"></div>` : ''}</div><span>${c.n}票</span></div>`).join('')}
          ${g.tops.length > 1 ? '<p class="small">同数なので全員1位です。</p>' : ''}</div>`;
      }
      if (g.game === 'bakudan') title = 'ドカーン！';
      if (g.game === 'wolf') {
        title = g.note;
        detail = `<div class="paper"><p>みんなの言葉</p><p class="big">${g.common}</p><p style="margin-top:10px">ウルフ（${nameOf(g.wolf)}）の言葉</p><p class="big">${g.odd}</p></div>`;
      }
      return `${head()}<div class="mid"><h1 tabindex="-1" style="font-size:40px">${title}</h1>${detail}
        ${g.losers.length ? `<div class="paper">${g.losers.map(l => `<div class="row"><b>${nameOf(l.id)}</b><span style="text-align:right">${l.text}</span></div>`).join('')}</div>` : '<p>今回は罰ゲームなしです。</p>'}
        ${g.water ? '<p class="big" style="font-size:22px;color:var(--gold)">お冷タイム。全員で水を飲みましょう。</p>' : ''}</div>
        ${btn('もう一回', 'start', '', 'main')}
        <div class="grid">${btn('ゲームを選ぶ', 'home')}${btn('記録を取り消す', 'undo')}</div>`;
    }
  };

  function render() {
    app.innerHTML = screens[S.screen]();
    showClock();
  }

  // ---------- 時間の管理 ----------
  // 「残り秒数を1ずつ減らす」方式は、画面を閉じると止まってずれる。終わる時刻との差を毎回計算する
  function showClock() {
    const el = document.getElementById('clock');
    if (!el) return;
    const sec = Math.max(0, Math.ceil((S.g.until - Date.now()) / 1000));
    el.textContent = sec ? Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') : '時間です';
    if (!sec && !S.g.rang) { S.g.rang = true; beep(880, .8, 'triangle'); }
    if (sec) S.g.rang = false;
  }
  let nextTick = 0;
  setInterval(() => {
    if (S.screen === 'talk') showClock();
    if (S.screen !== 'bomb') return;
    const now = Date.now(), past = (now - S.g.from) / (S.g.until - S.g.from); // 0=点火直後、1=爆発
    if (now >= S.g.until) {
      beep(70, 1.2, 'sawtooth');
      try { navigator.vibrate?.(600); } catch {}   // iPhoneは振動に対応していないので音だけになる
      finish([S.players[S.g.turn].id]);
      lockUntil = now + 900;                       // 爆発の瞬間の連打で、結果画面のボタンを押さないようにする
      save(); render();
    } else if (now >= nextTick) {
      beep(past > .6 ? 760 : 520, .06);
      nextTick = now + (past > .6 ? 250 : 600);
      app.querySelector('.bomb').classList.toggle('hot', past > .6);
    }
  }, 50);

  // ---------- 入力の受け取り ----------
  // ボタンは描き直しのたびに作り直されるので、親の #app で1回だけ受け取る（イベント委譲）
  let lockUntil = 0;
  app.addEventListener('click', e => {
    const b = e.target.closest('[data-a]');
    if (!b || Date.now() < lockUntil) return;
    const before = S.screen;
    actions[b.dataset.a](b.dataset.v);
    lockUntil = Date.now() + 350;                  // 二度押しで秘密の画面まで進むのを防ぐ
    save(); render();
    if (S.screen !== before) { scrollTo(0, 0); app.querySelector('h1')?.focus({ preventScroll: true }); }
  });
  app.addEventListener('input', e => {
    const p = playerById(+e.target.dataset.id);
    if (p) { p.name = e.target.value; save(); }
  });

  // ---------- 起動 ----------
  function start(kept) {
    try { Object.assign(S, JSON.parse(localStorage.getItem(SAVE_KEY)) || {}); } catch {}
    if (kept?.screen) S = kept;                    // アプリが更新されたときは、途中の状態から続ける
    render();
  }
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => S);
  if (hot?.ready) hot.ready(start); else start(hot?.data);
}
