// 電波がなくても開けるように、sw.js（裏で動く係）を登録する。ファイルを直接開いたときは使えないので何もしない
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
