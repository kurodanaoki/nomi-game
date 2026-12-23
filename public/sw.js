// 裏で動く係。アプリのファイルを1組まとめて取っておき、電波が弱くても、なくても、すぐ開けるようにする。
// 1つずつ入れ替えると、古い画面と新しいプログラムが混ざって動かなくなる。だから必ず「組」ごと入れ替える
const NAME = 'nomi-game-set-';
const WAIT = 700; // 新しい組がこの時間（ミリ秒）でそろえば今回から使い、間に合わなければ次に開いたときから使う

// 取ってある組の名前を、古い順に返す。名前の後ろは作った時刻なので、並べ替えると古い順になる
const sets = async () => (await caches.keys()).filter(k => k.startsWith(NAME)).sort();
// いま使っている組。開くたびに pick() がほかの組を消すので、残っている中で一番古いものがそれになる
const using = async () => { const [first] = await sets(); return first && caches.open(first); };

// 新しい組を取りに行く。1つでも欠けたら何も入れ替えない
let running = null;
const refresh = () => running ||= (async () => {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20000); // 途切れた通信を待ち続けると、電波が戻っても取り直せない
  const get = async file => {
    const answer = await fetch(file, { cache: 'no-cache', signal: stop.signal });
    if (!answer.ok) throw new Error(`${file} ${answer.status}`);
    return { file, answer, bytes: new Uint8Array(await answer.clone().arrayBuffer()) }; // 最後まで届いたことも確かめる
  };
  try {
    const page = await get('./');
    // index.html に書かれている部品を調べて、全部取る
    const names = [...new TextDecoder().decode(page.bytes).matchAll(/(?:src|href)="([^":#]+)"/g)].map(m => m[1]);
    const files = [...await Promise.all([...new Set(names)].map(get)), page];
    // 前の組と中身がすべて同じなら、書き直さない
    const old = await using();
    const same = old && (await Promise.all(files.map(async ({ file, bytes }) => {
      const kept = await old.match(file);
      const b = kept && new Uint8Array(await kept.arrayBuffer());
      return b && b.length === bytes.length && b.every((x, i) => x === bytes[i]);
    }))).every(Boolean);
    if (same) return;
    const next = await caches.open(NAME + Date.now());
    // index.html は最後に入れる。これが入っている組だけを「そろっている」とみなす
    for (const { file, answer } of files) await next.put(file, answer);
  } finally { clearTimeout(timer); }
})().finally(() => { running = null; });

// 一番新しい、そろっている組を選び、ほかを消す
const pick = async () => {
  const all = await sets();
  for (const name of [...all].reverse()) {
    const cache = await caches.open(name);
    if (!await cache.match('./')) continue;
    await Promise.all(all.filter(k => k !== name).map(k => caches.delete(k)));
    return cache;
  }
};

self.addEventListener('install', e => e.waitUntil(refresh().then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  await caches.delete('nomi-game-files'); // 前の版が使っていた置き場所
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), scope = self.registration.scope;
  // 自分のアプリのファイルだけを扱う。ほかのサイトとの通信には手を出さない
  if (e.request.method !== 'GET' || !url.href.startsWith(scope)) return;
  const home = e.request.mode === 'navigate' && [scope, scope + 'index.html'].includes(url.origin + url.pathname);
  e.respondWith((async () => {
    if (home) {
      const fresh = refresh().catch(() => {}); // 圏外などで取れなくても、取ってある組で開く
      e.waitUntil(fresh);
      if (await using()) await Promise.race([fresh, new Promise(done => setTimeout(done, WAIT))]);
      const cache = await pick();
      return cache ? cache.match('./') : fetch(e.request);
    }
    const kept = await (await using())?.match(e.request, { ignoreSearch: true });
    return kept || fetch(e.request);
  })());
});
