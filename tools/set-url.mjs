// 公開URLを紹介用の情報（LINEで送ったときの画像など）に書き込む。公開URLが決まったら1回だけ実行する。
// 実行: node tools/set-url.mjs https://○○.workers.dev
import { readFileSync, writeFileSync } from 'node:fs';

const input = process.argv[2] || '';
if (!/^https:\/\/[^/\s"<>]+\/?$/.test(input)) {
  console.error('https:// で始まる公開URLを付けてください。例: node tools/set-url.mjs https://example.workers.dev');
  process.exit(1);
}
const base = input.replace(/\/$/, '');
const file = new URL('../public/index.html', import.meta.url);
const before = readFileSync(file, 'utf8');
// 画像のURLは「https://」から書かないと、LINEなどが読み込めない
const after = before
  .replace(/(<meta property="og:url" content=")[^"]*/, `$1${base}/`)
  .replace(/(<meta property="og:image" content=")[^"]*/, `$1${base}/og.png`);
writeFileSync(file, after);
console.log(after === before ? 'すでに同じURLが入っています。' : `${base} を書き込みました。`);
