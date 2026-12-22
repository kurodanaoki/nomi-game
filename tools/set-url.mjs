// 公開URLを紹介用の情報（LINEで送ったときの画像など）に書き込む。公開URLが変わったら実行する。
// 実行: node tools/set-url.mjs https://example.com/
import { readFileSync, writeFileSync } from 'node:fs';

const input = process.argv[2] || '';
if (!/^https:\/\/[^\s"<>?#]+$/.test(input)) {
  console.error('https:// で始まる公開URLを付けてください。例: node tools/set-url.mjs https://example.com/');
  process.exit(1);
}
const base = input.replace(/\/*$/, '/');
function rewrite(name, change) {
  const file = new URL('../public/' + name, import.meta.url);
  writeFileSync(file, change(readFileSync(file, 'utf8')));
}
// 画像のURLは「https://」から書かないと、LINEなどが読み込めない
rewrite('index.html', html => html
  .replace(/(<meta property="og:url" content=")[^"]*/, `$1${base}`)
  .replace(/(<meta property="og:image" content=")[^"]*/, `$1${base}og.png`));
rewrite('404.html', html => html.replace(/(<a id="top" href=")[^"]*/, `$1${base}`));
console.log(`${base} を書き込みました。`);
