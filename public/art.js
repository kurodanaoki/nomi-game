// 絵の部品。ゲームごとの看板、参加者の顔、アイコンを、画像ファイルを使わずSVGで描く
const ART = (() => {
  // ---------- 看板 ----------
  // 題字は、ゲームの雰囲気に合わせて書体と色を変える。縁取りは、線を先に、塗りを後に描くと文字がつぶれない
  const word = (text, x, y, size, font, fill, edge, more = '') =>
    `<text x="${x}" y="${y}" font-family="'${font}','Hiragino Sans',sans-serif" font-size="${size}" fill="${fill}" stroke="${edge}" stroke-width="${size / 4.6}" paint-order="stroke" stroke-linejoin="round" ${more}>${text}</text>`;
  const rays = (cx, cy, color, n = 14) => `<g fill="${color}">${Array.from({ length: n }, (_, i) => {
    const at = d => { const r = (i + d) * 2 * Math.PI / n; return `${(cx + 400 * Math.cos(r)).toFixed()} ${(cy + 400 * Math.sin(r)).toFixed()}`; };
    return `<path d="M${cx} ${cy}L${at(0)}L${at(.5)}z"/>`;
  }).join('')}</g>`;
  const hand = (x, y, turn, sleeve) => `<g transform="translate(${x} ${y}) rotate(${turn})"><path d="M-70-17h52v34h-52z" fill="${sleeve}"/><path d="M-20-14H4L32-13q9 1 9 7t-9 7H16q6 3 3 8 3 5-2 8 0 6-8 6h-20l-9-5z" fill="#ffd9b8" stroke="#40212c" stroke-width="3" stroke-linejoin="round"/><path d="M4 2h12M3 10h14" stroke="#40212c" stroke-width="2.5"/></g>`;
  const skull = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-30c22 0 34 14 34 31 0 11-6 18-13 21v13h-42V22c-7-3-13-10-13-21 0-17 12-31 34-31z" fill="#fffaf0"/><g fill="#2a1a33"><ellipse cx="-13" cy="3" rx="9" ry="10"/><ellipse cx="13" cy="3" rx="9" ry="10"/><path d="M0 13l5 9H-5z"/></g><path d="M-8 26v9M0 26v9M8 26v9" stroke="#2a1a33" stroke-width="3"/></g>`;
  const card = (x, y, turn, inner) => `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="-27" y="-39" width="54" height="78" rx="6" fill="#fffaf0" stroke="#21122b" stroke-width="3"/>${inner}</g>`;
  const back = '<rect x="-20" y="-32" width="40" height="64" rx="3" fill="#c93838"/><path d="M-20-12L0-32 20-12M-20 12L20-28M-20 32L20-8M0 32L20 12M20 12L-20-28M20 32L-20-8M0 32L-20 12" stroke="#f4b9a8" stroke-width="2"/>';
  const bomb = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M34-74q12-34 44-22" fill="none" stroke="#f8eedb" stroke-width="7" stroke-linecap="round"/><path d="m80-118 5 14 15-3-9 12 9 12-15-3-5 14-5-14-15 3 9-12-9-12 15 3z" fill="#ffe14d"/><rect x="10" y="-82" width="40" height="28" rx="4" transform="rotate(24 30-68)" fill="#4a3a3a"/><circle r="72" fill="#221a20"/><path d="M-50-18q10-30 38-38" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".85"/><g fill="#fff"><circle cx="-22" r="12"/><circle cx="24" r="12"/></g><g fill="#221a20"><circle cx="-18" cy="2" r="5"/><circle cx="20" cy="2" r="5"/></g><path d="m-38-22 24 8M40-22l-24 8M-18 32q19-16 38 0" fill="none" stroke="#ffb22e" stroke-width="6" stroke-linecap="round"/></g>`;

  const signs = {
    jikaku: `<path fill="#f2648c" d="M0 0h320v160H0z"/>${rays(160, 90, '#f57c9f')}
      ${hand(66, 34, 24, '#3a6fd0')}${hand(262, 30, 156, '#2f9e6e')}${hand(48, 138, -14, '#f0b429')}${hand(276, 136, 194, '#7a4fc0')}
      ${word('自覚', 160, 78, 58, 'Potta One', '#fff', '#5a1738', 'text-anchor="middle"')}${word('ある？', 164, 132, 50, 'Potta One', '#ffe95c', '#5a1738', 'text-anchor="middle"')}`,
    bakudan: `<path fill="#f07d1a" d="M0 0h320v160H0z"/>${rays(78, 96, '#fba035', 16)}${bomb(74, 98, .7)}
      ${word('お題', 146, 72, 46, 'Dela Gothic One', '#fff', '#3a1408')}${word('爆弾', 160, 136, 70, 'Dela Gothic One', '#ffe14d', '#3a1408', 'transform="rotate(-4 220 110)"')}`,
    wolf: `<path fill="#1d2b5c" d="M0 0h320v160H0z"/><circle cx="246" cy="62" r="50" fill="#ffe9a3"/><g fill="#f3d47c"><circle cx="230" cy="48" r="8"/><circle cx="262" cy="80" r="11"/><circle cx="262" cy="38" r="5"/></g>
      <g fill="#fff"><circle cx="30" cy="26" r="2"/><circle cx="92" cy="18" r="1.5"/><circle cx="150" cy="34" r="2"/><circle cx="60" cy="54" r="1.5"/><circle cx="178" cy="14" r="1.5"/></g>
      <path d="M0 126q60-26 130-12t190-18v64H0z" fill="#101836"/>
      <path d="M206 122c2-24 8-36 18-46l-2-16 12 8 22-26 1 15 9 3-14 12c-4 10-4 18 0 28 8 6 12 14 12 24z" fill="#0b1026"/>
      ${word('ワード', 22, 62, 40, 'Reggae One', '#cfe0ff', '#0b1026')}${word('ウルフ', 20, 124, 62, 'Reggae One', '#ff5e57', '#0b1026')}`,
    ng: `<path fill="#ffd21f" d="M0 0h320v160H0z"/><g fill="#1f1a17">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<path d="M${i * 40 - 10} 0h20l-16 16h-20zM${i * 40 - 10} 144h20l-16 16h-20z"/>`).join('')}</g>
      <path d="M206 40h88q12 0 12 12v44q0 12-12 12h-34l-18 18v-18h-36q-12 0-12-12V52q0-12 12-12z" fill="#fff" stroke="#1f1a17" stroke-width="4"/><path d="M226 56l48 36M274 56l-48 36" stroke="#dd2f2a" stroke-width="12" stroke-linecap="round"/>
      ${word('NG', 18, 92, 78, 'Dela Gothic One', '#dd2f2a', '#fff', 'letter-spacing="-4"')}${word('ワード', 34, 130, 36, 'Dela Gothic One', '#1f1a17', '#fff')}`,
    majority: `<path fill="#2f7fe0" d="M0 0h320v160H0z"/><path fill="#ef4f4a" d="M196 0h124v160H140z"/><path d="M196 0l-56 160" stroke="#fff" stroke-width="6"/>
      <g fill="#1c5cb0">${[14, 50, 86, 122].map(x => `<circle cx="${x}" cy="120" r="15"/><path d="M${x - 22} 160q2-24 22-24t22 24z"/>`).join('')}</g><g fill="#b8302d"><circle cx="262" cy="118" r="16"/><path d="M238 160q2-26 24-26t24 26z"/></g>
      ${word('多数派', 160, 92, 70, 'Mochiy Pop One', '#fff', '#1a2440', 'text-anchor="middle"')}`,
    stop: `<path fill="#12a594" d="M0 0h320v160H0z"/><g stroke="#2fb9a8" stroke-width="10">${[0, 1, 2, 3, 4, 5].map(i => `<path d="M${200 + i * 34} -10L${120 + i * 34} 170"/>`).join('')}</g>
      <rect x="235" y="14" width="22" height="18" rx="4" fill="#133c3a"/><path d="M288 36l12 12" stroke="#133c3a" stroke-width="10" stroke-linecap="round"/><circle cx="246" cy="86" r="56" fill="#133c3a"/><circle cx="246" cy="86" r="45" fill="#fff"/><path d="M246 86V41a45 45 0 0 1 39 67z" fill="#ffcf33"/><g stroke="#133c3a" stroke-width="4" stroke-linecap="round"><path d="M246 48v7M246 117v7M208 86h7M277 86h7"/><path d="M246 86l24 14" stroke="#e23b36" stroke-width="6"/></g><circle cx="246" cy="86" r="6" fill="#133c3a"/>
      ${word('ピタリ', 18, 74, 54, 'Mochiy Pop One', '#ffe45c', '#0c3a37')}${word('止め', 40, 134, 52, 'Mochiy Pop One', '#fff', '#0c3a37')}`,
    card: `<path fill="#4a2a73" d="M0 0h320v160H0z"/><path d="M0 118q80-30 160-10t160-14v66H0z" fill="#3a1f5e"/>
      ${card(206, 92, -20, back)}${card(280, 92, 20, back)}${card(243, 82, 0, skull(0, 0, .62))}
      ${word('ドクロ', 16, 74, 50, 'Yusei Magic', '#fff', '#21122b')}${word('札', 54, 138, 62, 'Yusei Magic', '#ffb02e', '#21122b')}`,
    itchi: `<path fill="#ffb81c" d="M0 0h320v160H0z"/>${rays(160, 80, '#ffc94a', 18)}
      <g stroke="#4a2200" stroke-width="3.5" stroke-linejoin="round"><path d="M22 16h64q10 0 10 10v26q0 10-10 10H60l-12 14V62H22q-10 0-10-10V26q0-10 10-10z" fill="#fff"/><path d="M234 16h64q10 0 10 10v26q0 10-10 10h-26l-12 14V62h-26q-10 0-10-10V26q0-10 10-10z" fill="#fff"/><path d="M128 8h64q10 0 10 10v26q0 10-10 10h-20l-12 14-12-14h-20q-10 0-10-10V18q0-10 10-10z" fill="#fff"/></g>
      <g fill="none" stroke="#e5392f" stroke-width="7"><circle cx="54" cy="39" r="12"/><circle cx="160" cy="31" r="12"/><circle cx="266" cy="39" r="12"/></g>
      ${word('そろえて！', 164, 134, 58, 'Potta One', '#e5392f', '#fff', 'text-anchor="middle"')}`,
    kashira: `<path fill="#2f8f4e" d="M0 0h320v160H0z"/><path d="M0 0h320v12H0zM0 148h320v12H0z" fill="#c98f4b"/><g stroke="#ffffff30" stroke-width="2"><path d="M12 60h296M12 104h296"/></g>
      <g transform="translate(66 82) rotate(-7)"><rect x="-44" y="-50" width="88" height="100" rx="8" fill="#fff" stroke="#123d20" stroke-width="4"/>${word('あ', 0, 28, 76, 'Yusei Magic', '#e5392f', '#fff', 'text-anchor="middle"')}</g>
      ${word('頭', 128, 76, 62, 'Yusei Magic', '#ffe95c', '#123d20')}${word('文字', 176, 134, 66, 'Yusei Magic', '#fff', '#123d20')}`,
    omakase: `<path fill="#e5392f" d="M0 0h320v160H0z"/><g fill="#d12c24">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<circle cx="${i * 46}" cy="22" r="17"/><circle cx="${i * 46 + 23}" cy="140" r="17"/>`).join('')}</g>
      <g transform="translate(250 60) rotate(14)"><rect x="-29" y="-29" width="58" height="58" rx="12" fill="#fff"/><circle r="10" fill="#e5392f"/></g><g transform="translate(272 118) rotate(-12)"><rect x="-23" y="-23" width="46" height="46" rx="10" fill="#fff"/><g fill="#26262b"><circle cx="-10" cy="-10" r="4.5"/><circle cx="10" cy="10" r="4.5"/><circle cx="10" cy="-10" r="4.5"/><circle cx="-10" cy="10" r="4.5"/><circle r="4.5"/></g></g>
      ${word('おまかせ', 14, 102, 50, 'Potta One', '#fff', '#6e120d')}`
  };
  const sign = k => `<svg class="sign" viewBox="0 0 320 160" aria-hidden="true">${signs[k]}</svg>`;

  // ---------- 参加者の顔 ----------
  // 動物12種。名前を読まなくても、だれの番かが遠くから分かるようにする
  const eyes = (y = 52, c = '#2c211d') => `<g fill="${c}"><circle cx="36" cy="${y}" r="4.5"/><circle cx="64" cy="${y}" r="4.5"/></g>`;
  const round = (c, inner) => `<g fill="${c}"><circle cx="23" cy="25" r="14"/><circle cx="77" cy="25" r="14"/></g><g fill="${inner}"><circle cx="23" cy="25" r="7"/><circle cx="77" cy="25" r="7"/></g>`;
  const point = (c, inner) => `<path d="M16 48L18 10l28 18zM84 48l-2-38-28 18z" fill="${c}"/><path d="M23 34l1-14 12 9zM77 34l-1-14-12 9z" fill="${inner}"/>`;
  const head = c => `<ellipse cx="50" cy="56" rx="38" ry="34" fill="${c}"/>`;
  const nose = (c = '#2c211d') => `<ellipse cx="50" cy="61" rx="5" ry="3.5" fill="${c}"/><path d="M50 64q-1 7-8 6M50 64q1 7 8 6" fill="none" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>`;
  const animals = [
    ['#ffe2b8', round('#a9693c', '#e0b083') + head('#a9693c') + '<ellipse cx="50" cy="66" rx="17" ry="13" fill="#f1d3ae"/>' + eyes() + nose()],
    ['#cfe8f7', point('#f0a23c', '#ffd9c7') + head('#f0a23c') + '<path d="M50 23v12M40 25l2 9M60 25l-2 9" stroke="#c4741c" stroke-width="4" stroke-linecap="round"/>' + eyes() + nose() + '<path d="M8 58l14 2M9 70l13-3M92 58l-14 2M91 70l-13-3" stroke="#c4741c" stroke-width="2"/>'],
    ['#d9efc8', '<g fill="#fff"><ellipse cx="35" cy="20" rx="10" ry="25"/><ellipse cx="65" cy="20" rx="10" ry="25"/></g><g fill="#f6b6c2"><ellipse cx="35" cy="22" rx="4.5" ry="17"/><ellipse cx="65" cy="22" rx="4.5" ry="17"/></g>' + head('#fff') + eyes(54) + nose('#d86c80')],
    ['#ffe9a8', '<g fill="#5fb053"><circle cx="30" cy="28" r="15"/><circle cx="70" cy="28" r="15"/></g>' + head('#5fb053') + '<g fill="#fff"><circle cx="30" cy="28" r="10"/><circle cx="70" cy="28" r="10"/></g><g fill="#22331e"><circle cx="31" cy="29" r="5"/><circle cx="69" cy="29" r="5"/></g><path d="M28 62q22 18 44 0" fill="none" stroke="#22331e" stroke-width="3.5" stroke-linecap="round"/>'],
    ['#f9cfd6', round('#2b2b30', '#2b2b30') + head('#fff') + '<g fill="#2b2b30"><ellipse cx="35" cy="53" rx="10" ry="12" transform="rotate(25 35 53)"/><ellipse cx="65" cy="53" rx="10" ry="12" transform="rotate(-25 65 53)"/></g>' + eyes(52, '#fff') + nose()],
    ['#c4e3df', '<path d="M50 8q-6 10-2 18M56 10q-6 8-6 16" stroke="#f0b400" stroke-width="5" stroke-linecap="round" fill="none"/>' + head('#ffd83d') + eyes(50) + '<path d="M40 60l10-6 10 6-10 9z" fill="#f07f22"/><g fill="#ffb54a"><circle cx="25" cy="64" r="6"/><circle cx="75" cy="64" r="6"/></g>'],
    ['#dcd6f5', point('#e2652b', '#5b2a18') + head('#e2652b') + '<path d="M13 62q20-2 37 16 17-18 37-16-6 28-37 28T13 62z" fill="#fff"/>' + eyes() + nose()],
    ['#cdeccf', '<g fill="#fff">' + Array.from({ length: 11 }, (_, i) => `<circle cx="${(50 + 33 * Math.cos(i * Math.PI / 5.5)).toFixed(1)}" cy="${(50 + 31 * Math.sin(i * Math.PI / 5.5)).toFixed(1)}" r="14"/>`).join('') + '</g><g fill="#e6c3a0"><ellipse cx="17" cy="54" rx="11" ry="6" transform="rotate(-18 17 54)"/><ellipse cx="83" cy="54" rx="11" ry="6" transform="rotate(18 83 54)"/><ellipse cx="50" cy="58" rx="25" ry="27"/></g><g fill="#fff"><circle cx="40" cy="31" r="10"/><circle cx="50" cy="28" r="11"/><circle cx="60" cy="31" r="10"/></g>' + eyes(54).replace('cx="36"', 'cx="39"').replace('cx="64"', 'cx="61"') + nose('#8a5a3c')],
    ['#fbdcc0', '<g fill="#8e9bab"><circle cx="16" cy="36" r="18"/><circle cx="84" cy="36" r="18"/></g><g fill="#e7edf3"><circle cx="16" cy="37" r="10"/><circle cx="84" cy="37" r="10"/></g>' + head('#9fabba') + eyes(50) + '<ellipse cx="50" cy="60" rx="8" ry="12" fill="#333a45"/>'],
    ['#ffd7a8', head('#34466b') + '<path d="M50 44q-12-14-25-4-8 9-3 24 8 20 28 20t28-20q5-15-3-24-13-10-25 4z" fill="#fff"/>' + eyes(54) + '<path d="M41 62h18l-9 10z" fill="#f29a2e"/>'],
    ['#e6efb5', head('#c99a6b') + '<path d="M18 30q-16 14-10 40 14 2 16-22zM82 30q16 14 10 40-14 2-16-22z" fill="#7d5233"/><ellipse cx="50" cy="67" rx="16" ry="12" fill="#f4e2cb"/>' + eyes() + nose()],
    ['#bfe0f5', '<g fill="#f4b63c">' + Array.from({ length: 12 }, (_, i) => `<circle cx="${(50 + 36 * Math.cos(i * Math.PI / 6)).toFixed(1)}" cy="${(54 + 34 * Math.sin(i * Math.PI / 6)).toFixed(1)}" r="12"/>`).join('').replaceAll('f4b63c', 'c9762a') + '</g><ellipse cx="50" cy="56" rx="30" ry="28" fill="#ffd989"/>' + eyes() + nose()]
  ];
  const face = id => { const [bg, body] = animals[(id - 1) % animals.length]; return `<svg class="face" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="${bg}"/><g transform="translate(9 9) scale(.82)">${body}</g></svg>`; };

  // ---------- アイコン ----------
  const icons = {
    people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c.3-4 2.7-6 6.5-6s6.2 2 6.5 6M16 4.500a3.2 3.2 0 0 1 0 6.200M17.5 14.300c2.5.5 3.8 2.5 4 5.7',
    clock: 'M12 3.500a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM12 7.500V12l3.2 2',
    sound: 'M4 9.500v5h3.500L12 18.500v-13L7.5 9.500zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.500a7.7 7.7 0 0 1 0 11', mute: 'M4 9.500v5h3.500L12 18.500v-13L7.5 9.500zM16 9.500l5 5M21 9.500l-5 5',
    close: 'M6 6l12 12M18 6L6 18', back: 'M14.5 5l-7 7 7 7', go: 'M9.5 5l7 7-7 7', up: 'M5 14.500l7-7 7 7', down: 'M5 9.500l7 7 7-7', dice: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM8.5 8.500v.010M15.5 8.500v.010M12 12v.010M8.5 15.500v.010M15.5 15.500v.010', plus: 'M12 5v14M5 12h14', pen: 'M5 19l1-4L16.5 4.500l3 3L9 18z',
    cup: 'M7 4h10v5a5 5 0 0 1-10 0zM7 5.500H4c0 3 1 4.5 3.3 5M17 5.500h3c0 3-1 4.5-3.3 5M12 14v3.500M8.5 20h7', help: 'M12 3.500a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM9.7 9.500c.2-3 5-2.8 4.6.2-.3 1.7-2.3 1.8-2.3 3.800M12 16.500v.010',
    check: 'M5.5 12.5l4.5 4.5 9-10',
    glass: 'M6 5h12l-1.5 15h-9zM6.6 11h10.8'
  };
  const ico = k => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
  return { sign, face, ico, bomb: `<svg class="bomb" viewBox="-90 -124 200 206" aria-hidden="true">${bomb(0, 0, 1)}</svg>`, skull: `<svg class="skull" viewBox="-40 -36 80 76" aria-hidden="true">${skull(0, 0, 1)}</svg>` };
})();
