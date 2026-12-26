// 電波がなくても開けるように、sw.js（裏で動く係）を登録する。ファイルを直接開いたときは使えないので何もしない
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// 題字の書体は、画面を出した後で受け取る。HTMLに書くと、書体の返事が来るまで真っ白のまま待たされる
// 1つ目は看板の書体。text= で、使う文字だけを受け取る
for (const href of [
  'https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Potta+One&family=Reggae+One&family=Yusei+Magic&display=swap&text=%E3%81%9D%E3%82%8D%E3%81%88%E3%81%A6%EF%BC%81%E9%A0%AD%E6%96%87%E5%AD%97GN%E3%81%82%E3%81%8A%E3%81%8B%E3%81%9B%E3%81%BE%E3%82%8B%E3%82%A6%E3%82%AF%E3%83%89%E3%83%95%E3%83%AB%E3%83%AD%E3%83%AF%E3%83%BC%E5%BC%BE%E6%9C%AD%E7%88%86%E8%87%AA%E8%A6%9A%E9%A1%8C%EF%BC%9F',
  'https://fonts.googleapis.com/css2?family=Mochiy+Pop+One&display=swap'
]) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href }));
