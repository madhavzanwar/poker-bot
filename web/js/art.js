// All artwork is drawn here as SVG: suits, cards, chips, characters, the dealer and the sea.
globalThis.PUF = globalThis.PUF || {};
(() => {
  const SUIT = {
    s: 'M50 6C38 26 10 40 10 63c0 14 10 22 21 22 7 0 12-3 15-8-1 9-5 14-11 18h30c-6-4-10-9-11-18 3 5 8 8 15 8 11 0 21-8 21-22C90 40 62 26 50 6Z',
    h: 'M50 92C30 74 8 58 8 35 8 20 19 10 31 10c9 0 15 5 19 12 4-7 10-12 19-12 12 0 23 10 23 25 0 23-22 39-42 57Z',
    d: 'M50 4C42 22 28 38 14 50c14 12 28 28 36 46 8-18 22-34 36-46C72 38 58 22 50 4Z',
    c: 'M50 6a20 20 0 0 0-17 31A21 21 0 1 0 46 71c0 11-4 18-11 24h30c-7-6-11-13-11-24a21 21 0 1 0 13-34A20 20 0 0 0 50 6Z',
  };
  const SUITNAME = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
  const RANKNAME = { T: '10', J: 'Jack', Q: 'Queen', K: 'King', A: 'Ace' };
  const suit = (s, cls = '') => `<svg class="pip ${cls}" viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" d="${SUIT[s]}"/></svg>`;

  // Where the suit marks sit on a real card: [across, down] in % of the card. Marks below the middle are upside down.
  const L = 34.5, M = 50, R = 65.5, ROWS4 = [15, 38.3, 61.7, 85], pairs = ys => ys.flatMap(y => [[L, y], [R, y]]);
  const PIPS = { 2: [[M, 15], [M, 85]], 3: [[M, 15], [M, 50], [M, 85]], 4: pairs([15, 85]), 5: [...pairs([15, 85]), [M, 50]], 6: pairs([15, 50, 85]), 7: [...pairs([15, 50, 85]), [M, 32.5]],
    8: [...pairs([15, 50, 85]), [M, 32.5], [M, 67.5]], 9: [...pairs(ROWS4), [M, 50]], T: [...pairs(ROWS4), [M, 26.7], [M, 73.3]] };
  const pipArt = {};
  function pips(c) {                                            // one small drawing per card, kept after the first time
    return pipArt[c] ??= `<svg class="pips" viewBox="0 0 100 140" aria-hidden="true">${PIPS[c[0]].map(([x, y]) => `<path fill="currentColor" transform="translate(${x} ${y * 1.4}) scale(${y > 50 ? -.235 : .235}) translate(-50 -50)" d="${SUIT[c[1]]}"/>`).join('')}</svg>`;
  }
  // Jack, Queen and King pictures are in /img. The "4" files have blue diamonds and green clubs for the four-colour deck.
  function cardFace(c) {
    const r = c[0] === 'T' ? '10' : c[0], s = c[1], idx = `<b>${r}</b>${suit(s)}`;
    const mid = 'JQK'.includes(c[0]) ? `<img class="court two" src="img/${c}.webp" alt="" draggable="false"><img class="court four" src="img/${c}${'dc'.includes(s) ? 4 : ''}.webp" alt="" draggable="false">`
      : c === 'As' ? '<img class="acesp" src="img/As.webp" alt="" draggable="false">' : c[0] === 'A' ? `<span class="ace">${suit(s)}</span>` : pips(c);
    const ten = r === '10' ? ' ten' : ''; return `<span class="idx${ten}">${idx}</span><svg class="low" viewBox="0 0 100 140" aria-hidden="true"><g fill="currentColor" transform="rotate(180 50 70)"><text x="13" y="23.500" text-anchor="middle" font-size="29" ${r === '10' ? 'textLength="20" lengthAdjust="spacingAndGlyphs"' : ''}>${r}</text><path transform="translate(6.200 28) scale(.135)" d="${SUIT[s]}"/></g></svg>${mid}<span class="big">${suit(s)}</span>`;
  }
  // The classic back: a white border, a lattice, and a medallion in the middle
  const lattice = Array.from({ length: 34 }, (_, i) => `M${-140 + i * 8} 0l140 140M${i * 8} 0l-140 140`).join('');
  const petals = (n, r1, r2, w) => Array.from({ length: n }, (_, i) => `<ellipse cx="50" cy="${70 - (r1 + r2) / 2}" rx="${w}" ry="${(r2 - r1) / 2}" transform="rotate(${i * 360 / n} 50 70)"/>`).join('');
  const BACK = `<svg viewBox="0 0 100 140" aria-hidden="true"><rect width="100" height="140" rx="9" fill="#fffefa"/><g><rect x="7" y="7" width="86" height="126" rx="4" fill="currentColor"/><svg x="10" y="10" width="80" height="120" viewBox="10 10 80 120"><path d="${lattice}" stroke="#fffefa" stroke-width="1.5" opacity=".85"/></svg><rect x="10" y="10" width="80" height="120" rx="2.500" fill="none" stroke="#fffefa" stroke-width="1.8"/><circle cx="50" cy="70" r="25" fill="currentColor" stroke="#fffefa" stroke-width="2"/><g fill="#fffefa">${petals(12, 12, 22, 2.3)}${petals(8, 2, 10, 2)}</g><circle cx="50" cy="70" r="11.500" fill="none" stroke="#fffefa" stroke-width="1.200"/></g></svg>`;
  // A two-sided card. Pass null for a card we cannot see.
  function card(c, { up = !!c, cls = '' } = {}) {
    const name = c ? `${RANKNAME[c[0]] || c[0]} of ${SUITNAME[c[1]]}` : 'Face-down card';
    return `<div class="card ${up ? 'up' : ''} ${cls}" ${c ? `data-c="${c}"` : ''} role="img" aria-label="${up ? name : 'Face-down card'}"><div class="turner"><div class="face ${c ? 's-' + c[1] : ''}">${c ? cardFace(c) : ''}</div><div class="back">${BACK}</div></div></div>`;
  }

  const CHIP = { 1: '#eef4ee', 5: '#e6533f', 25: '#22936c', 100: '#20343c', 500: '#8a4a8f', 1000: '#ffcb45', 5000: '#3f8fd8', 25000: '#f08bb0' };
  const chipSvg = v => `<svg class="chip" viewBox="0 0 60 38" aria-hidden="true" style="--c:${CHIP[v]}"><path d="M2 17v7c0 8 12 13 28 13s28-5 28-13v-7Z" fill="var(--c)"/><path d="M2 17v7c0 8 12 13 28 13s28-5 28-13v-7Z" fill="#000" opacity=".28"/><path d="M8 27v7l8 3v-7Zm17 4v6h10v-6Zm19-1v7l8-3v-7Z" fill="#fffaf0" opacity=".85"/><ellipse cx="30" cy="16" rx="28" ry="14" fill="var(--c)"/><path d="M30 2v5M30 25v5M2 16h9M49 16h9M10 6l7 4M50 6l-7 4M10 26l7-4M50 26l-7-4" stroke="#fffaf0" stroke-width="5" opacity=".9"/><ellipse cx="30" cy="16" rx="17" ry="8" fill="var(--c)"/><ellipse cx="30" cy="16" rx="17" ry="8" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.4"/></svg>`;
  // Break an amount into a small readable pile
  function chips(n, max = 6) {
    const out = []; for (const v of Object.keys(CHIP).map(Number).sort((a, b) => b - a)) while (n >= v && out.length < max) { out.push(v); n -= v; }
    return `<span class="pile">${out.map((v, i) => chipSvg(v).replace('class="chip"', `class="chip" data-i="${i}"`).replace('style="', `style="--i:${i};`)).join('')}</span>`;
  }

  const eye = (x, y, r, look = 0) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fffdf6"/><circle class="pupil" cx="${x + look}" cy="${y + r * .1}" r="${r * .52}" fill="#0b2229"/><circle cx="${x - r * .22 + look}" cy="${y - r * .25}" r="${r * .17}" fill="#fff"/>`;
  function spikes(cx, cy, r, n, len, fill) {
    let d = '';
    for (let i = 0; i < n; i++) {
      const a = i / n * 2 * Math.PI, w = Math.PI / n * .62, p = (q, t) => `${(cx + q * Math.cos(t)).toFixed(1)} ${(cy + q * Math.sin(t)).toFixed(1)}`;
      d += `M${p(r, a - w)}L${p(r + len, a)}L${p(r, a + w)}Z`;
    }
    return `<path d="${d}" fill="${fill}" stroke="${fill}" stroke-width="1.5" stroke-linejoin="round"/>`;
  }

  const CREATURE = {
    puffer: () => `<g class="puff">
      <path d="M94 58c12-13 20-11 21-6-4 4-4 12 1 17-4 5-13 3-22-5Z" fill="#e8912b"/>
      ${spikes(60, 62, 34, 24, 9, '#e8912b')}
      <circle cx="60" cy="62" r="36" fill="#ffcb45"/><path d="M25 70a36 36 0 0 0 70 0c-10 9-22 12-35 12s-25-3-35-12Z" fill="#fff3d2"/>
      <path d="M31 41a36 36 0 0 1 58 0c-8-3-17-5-29-5s-21 2-29 5Z" fill="#f0a22f"/>
      <g fill="#c9701d"><circle cx="60" cy="33" r="3.4"/><circle cx="47" cy="37" r="2.6"/><circle cx="73" cy="37" r="2.6"/><circle cx="37" cy="66" r="2.3"/><circle cx="83" cy="66" r="2.3"/></g>
      ${eye(44, 54, 11, 2)}${eye(76, 54, 11, -2)}
      <ellipse cx="60" cy="73" rx="9" ry="6.5" fill="#ef6a55"/><ellipse cx="60" cy="73" rx="4.6" ry="2.6" fill="#7e2620"/>
      <path class="fin" d="M27 72c-14-2-19 5-17 12 7 2 15-1 20-6Z" fill="#f0a22f"/><path class="fin r" d="M93 72c14-2 19 5 17 12-7 2-15-1-20-6Z" fill="#f0a22f"/></g>`,
    shark: () => `<path d="M60 8C36 26 22 58 26 104h68C98 58 84 26 60 8Z" fill="#7fa5b5"/><path d="M60 8c-6 5-12 11-16 18 6 2 12 3 16 3s10-1 16-3C72 19 66 13 60 8Z" fill="#a9c6d1"/>
      <path d="M31 84c6-14 16-22 29-22s23 8 29 22l5 20H26Z" fill="#eef5f3"/>${eye(42, 48, 7.5, 2)}${eye(78, 48, 7.5, -2)}
      <path d="M32 40l19 5M88 40l-19 5" stroke="#4d7485" stroke-width="5" stroke-linecap="round"/>
      <path d="M36 72c14 9 34 9 48 0-3 16-13 23-24 23S39 88 36 72Z" fill="#8c2b2b"/><path d="M36 72l5 9 5-6 5 9 5-7 4 8 4-8 5 7 5-9 5 6 5-9c-14 9-34 9-48 0Z" fill="#fff"/>
      <path d="M24 66l9 2M23 73l9 1M96 66l-9 2M97 73l-9 1" stroke="#4d7485" stroke-width="2.6" stroke-linecap="round"/>`,
    crab: () => `<path d="M24 54C8 50 4 32 14 20c1 8 5 11 11 11 1-7 5-12 11-13 3 14-1 28-12 36Zm72 0c16-4 20-22 10-34-1 8-5 11-11 11-1-7-5-12-11-13-3 14 1 28 12 36Z" fill="#f2644c"/>
      <path d="M26 88l-14 8M30 96l-10 10M94 88l14 8M90 96l10 10M24 80l-15 1M96 80l15 1" stroke="#c4412f" stroke-width="6" stroke-linecap="round"/>
      <path d="M44 52V36M76 52V36" stroke="#c4412f" stroke-width="6"/><path d="M60 46c26 0 42 13 42 29S84 102 60 102 18 91 18 75s16-29 42-29Z" fill="#f2644c"/><path d="M60 46c18 0 32 6 38 16-10-5-24-7-38-7s-28 2-38 7c6-10 20-16 38-16Z" fill="#ff8a70"/>
      ${eye(44, 32, 10, 2)}${eye(76, 32, 10, -2)}<path d="M34 25h20M66 25h20" stroke="#c4412f" stroke-width="5" stroke-linecap="round"/><path d="M48 84c8-5 16-5 24 0" fill="none" stroke="#7e2620" stroke-width="4.5" stroke-linecap="round"/>
      <g fill="#c4412f"><circle cx="34" cy="74" r="2.6"/><circle cx="42" cy="68" r="2"/><circle cx="86" cy="74" r="2.6"/><circle cx="78" cy="68" r="2"/></g>`,
    whale: () => `<path d="M60 22c-3-8-12-11-18-6 5 1 8 4 10 8M60 22c3-8 12-11 18-6-5 1-8 4-10 8" fill="none" stroke="#bfeee2" stroke-width="5" stroke-linecap="round"/>
      <path d="M60 26c32 0 50 22 50 48 0 22-20 34-50 34S10 96 10 74c0-26 18-48 50-48Z" fill="#3f78c8"/><path d="M60 26c22 0 38 10 46 26-12-9-28-14-46-14s-34 5-46 14c8-16 24-26 46-26Z" fill="#6aa0e6"/>
      <path d="M12 82c10-8 28-12 48-12s38 4 48 12c-4 17-22 26-48 26s-44-9-48-26Z" fill="#dcebf6"/><path d="M30 84v17M42 81v24M54 80v27M66 80v27M78 81v24M90 84v17" stroke="#a5c3dd" stroke-width="2.6" stroke-linecap="round"/>
      ${eye(27, 60, 7, 1)}${eye(93, 60, 7, -1)}<path d="M20 74c22-8 58-8 80 0" fill="none" stroke="#27529a" stroke-width="4" stroke-linecap="round"/>`,
    guppy: () => `<path d="M88 62c12-20 26-22 28-16-5 9-5 23 0 32-2 6-16 4-28-14Z" fill="#ffb877"/><path d="M52 30c10-14 26-14 34-8-3 5-5 12-5 20Z" fill="#ffb877"/>
      <path d="M8 64c6-24 26-36 48-36 24 0 38 16 38 35S80 98 56 98C34 98 14 88 8 64Z" fill="#ff9a4d"/><path d="M10 70c10 8 26 10 44 10 16 0 28-4 38-10-4 17-18 28-36 28-20 0-38-8-46-28Z" fill="#ffd9ae"/>
      <path d="M60 30c10 18 10 48 0 67M75 35c7 16 7 40 0 56" fill="none" stroke="#fff3e2" stroke-width="7"/>${eye(34, 54, 14, -2)}<ellipse cx="11" cy="70" rx="6" ry="7" fill="#e06a3a"/><ellipse cx="10" cy="70" rx="2.6" ry="3.6" fill="#7a2f14"/>
      <path class="fin" d="M52 70c12-4 20 2 20 10-8 4-16 1-20-4Z" fill="#ffb877"/>`,
    eel: () => `<path d="M100 116c14-22-4-34-16-44C70 60 74 40 58 26 44 14 22 18 16 34c-5 13 4 24 16 28 16 5 24 16 22 30-1 9-5 17-10 24Z" fill="#6fb95d"/><path d="M100 116c14-22-4-34-16-44C70 60 74 40 58 26c-4-3-8-5-13-6 12 10 10 28 20 42 9 12 24 20 24 36 0 7-2 13-5 18Z" fill="#4c9445"/>
      <path d="M62 20c18 8 16 30 30 44 14 13 26 24 20 44" fill="none" stroke="#a8e08c" stroke-width="7" stroke-linecap="round"/>${eye(42, 32, 10, -2)}<path d="M31 21l20 5" stroke="#3a7a35" stroke-width="5" stroke-linecap="round"/>
      <path d="M12 42c10-4 24-3 34 6-6 8-16 12-26 8-6-3-9-8-8-14Z" fill="#8c2b2b"/><path d="M13 42l5 7 3-8 5 8 4-7 4 9 4-5M19 56l4-5 4 6 5-6 4 4" fill="#fff"/><g fill="#3a7a35"><circle cx="58" cy="60" r="3"/><circle cx="68" cy="76" r="3.4"/><circle cx="74" cy="94" r="3"/></g>`,
    turtle: () => `<path d="M22 98C6 98 2 86 8 78c10-2 18 2 22 10Zm76 0c16 0 20-12 14-20-10-2-18 2-22 10Z" fill="#6fcf9f"/><path d="M60 42c30 0 46 22 46 44 0 14-20 22-46 22s-46-8-46-22c0-22 16-44 46-44Z" fill="#2c8c75"/>
      <path d="M44 66h32l10 16-10 18H44L34 82ZM44 66 34 52M76 66l10-14M34 82H16M86 82h18" fill="#3fb79a" stroke="#1d6b59" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M60 10c17 0 27 11 27 26S76 62 60 62 33 51 33 36 43 10 60 10Z" fill="#8fe0b4"/><path d="M60 10c12 0 21 6 25 15-8-4-16-5-25-5s-17 1-25 5c4-9 13-15 25-15Z" fill="#b8f0cf"/>
      ${eye(48, 36, 8, 1)}${eye(72, 36, 8, -1)}<path d="M39 30h18v4H39ZM63 30h18v4H63Z" fill="#6fcf9f"/><path d="M50 51c6 4 14 4 20 0" fill="none" stroke="#1d6b59" stroke-width="3.4" stroke-linecap="round"/>`,
    diver: () => `<path d="M20 116c0-16 14-24 40-24s40 8 40 24Z" fill="#c4412f"/><circle cx="60" cy="54" r="42" fill="#d79a3c"/><path d="M60 12a42 42 0 0 1 40 28c-10-9-24-14-40-14s-30 5-40 14a42 42 0 0 1 40-28Z" fill="#f2c26a"/><rect x="28" y="86" width="64" height="13" rx="6" fill="#a86f22"/>
      <circle cx="60" cy="56" r="28" fill="#a86f22"/><circle cx="60" cy="56" r="22" fill="#9fe0dc"/><circle cx="60" cy="60" r="15" fill="#f0b48a"/><path d="M45 56a15 15 0 0 1 30 0c-8-5-22-5-30 0Z" fill="#4a2c1c"/><circle cx="54" cy="61" r="2.4" fill="#0b2229"/><circle cx="66" cy="61" r="2.4" fill="#0b2229"/><path d="M55 68c3 2.500 7 2.500 10 0" stroke="#8c3b2b" stroke-width="2.400" fill="none" stroke-linecap="round"/>
      <path d="M44 46c4-6 9-8 14-9" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/><g fill="#a86f22"><circle cx="24" cy="48" r="4"/><circle cx="96" cy="48" r="4"/><circle cx="60" cy="20" r="4"/></g>`,
    penguin: () => `<path d="M60 10c26 0 38 24 38 54 0 30-14 48-38 48S22 94 22 64c0-30 12-54 38-54Z" fill="#23424e"/><path d="M60 34c6-10 28-8 28 12 0 8-3 12-3 22 0 24-10 40-25 40S35 92 35 68c0-10-3-14-3-22 0-20 22-22 28-12Z" fill="#f6fbf7"/>${eye(48, 46, 7, 1)}${eye(72, 46, 7, -1)}<path d="M50 58h20L60 71Z" fill="#ffab3d"/><path d="M60 84l-15-7v15Zm0 0 15-7v15Z" fill="#e6533f"/><circle cx="60" cy="84" r="4" fill="#a93325"/>`,
    jelly: () => `<g fill="none" stroke-width="7" stroke-linecap="round"><path d="M32 66c-8 14 6 20-2 38M48 68c-5 14 5 22-1 42" stroke="#f7a8c4"/><path d="M88 66c8 14-6 20 2 38M72 68c5 14-5 22 1 42" stroke="#f7a8c4"/><path d="M60 68c-5 12 5 24 0 40" stroke="#ffd0df"/></g><path d="M60 10c30 0 46 22 46 48 0 8-6 12-12 7-5 7-13 7-17 0-5 7-13 7-17 0-4 7-12 7-17 0-4 7-12 7-17 0-6 5-12 1-12-7 0-26 16-48 46-48Z" fill="#ef7fa7"/><path d="M60 10c22 0 37 12 43 30-12-9-26-13-43-13s-31 4-43 13c6-18 21-30 43-30Z" fill="#ffb3cb"/>${eye(46, 46, 7.5, 1)}${eye(74, 46, 7.5, -1)}<path d="M53 57c4 4 10 4 14 0" stroke="#8c2b55" stroke-width="3.400" fill="none" stroke-linecap="round"/>`,
    star: () => `<path d="M60 8c8 0 12 26 18 31s34 2 36 10-20 22-22 30 10 32 3 36-26-14-35-14-28 18-35 14 5-28 3-36S4 57 6 49s30-5 36-10S52 8 60 8Z" fill="#ff7f57"/><path d="M60 18c4 6 7 20 12 25 6 4 20 4 28 5-12 4-26 4-40 4s-28 0-40-4c8-1 22-1 28-5 5-5 8-19 12-25Z" fill="#ffa684"/>${eye(48, 62, 8, 1)}${eye(72, 62, 8, -1)}<path d="M49 76c6 7 16 7 22 0Z" fill="#8c2b2b"/><g fill="#d9552f"><circle cx="60" cy="28" r="2.500"/><circle cx="24" cy="54" r="2.500"/><circle cx="96" cy="54" r="2.500"/><circle cx="34" cy="98" r="2.500"/><circle cx="86" cy="98" r="2.500"/></g>`,
    seal: () => `<path d="M60 12c26 0 40 20 42 48 1 24 6 40 6 52H12c0-12 5-28 6-52 2-28 16-48 42-48Z" fill="#8a8f98"/><path d="M60 12c18 0 31 10 37 26-10-8-22-11-37-11s-27 3-37 11c6-16 19-26 37-26Z" fill="#b3b8bf"/>${eye(41, 46, 9.500, 1)}${eye(79, 46, 9.500, -1)}<ellipse cx="49" cy="70" rx="15" ry="12" fill="#e4e7e6"/><ellipse cx="71" cy="70" rx="15" ry="12" fill="#e4e7e6"/><path d="M50 58c0-6 20-6 20 0s-7 9-10 9-10-3-10-9Z" fill="#20343c"/><path d="M36 70l-22-4M36 75l-22 4M84 70l22-4M84 75l22 4" stroke="#e4e7e6" stroke-width="2.200" stroke-linecap="round"/><path d="M52 83c4 5 12 5 16 0Z" fill="#c4412f"/>`,
  };
  const TINT = { puffer: '#0f7f88', shark: '#1c4a5c', crab: '#0e5c5a', whale: '#134f6e', guppy: '#0c6a78', eel: '#22433f', turtle: '#154f52', diver: '#0f6a74', penguin: '#2a7f95', jelly: '#3c2f5e', star: '#0c5966', seal: '#1f6675' };
  const creature = (id, cls = '') => `<svg class="creature ${cls}" viewBox="0 0 120 120" aria-hidden="true">${(CREATURE[id] || CREATURE.diver)()}</svg>`;

  // The dealer. Suckers are a second dotted stroke laid along each arm.
  const arm = (d, w = 20, cls = '') => `<g class="arm ${cls}"><path d="${d}" fill="none" stroke="#7d3566" stroke-width="${w}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#a24d85" stroke-width="${w * .62}" stroke-linecap="round" transform="translate(0,-3)"/><path d="${d}" fill="none" stroke="#f6bccb" stroke-width="${w * .32}" stroke-linecap="round" stroke-dasharray=".1 ${w * .62}" transform="translate(0,4)"/></g>`;
  const dealer = () => `<svg class="octo" viewBox="0 0 260 190" aria-hidden="true">
    ${arm('M92 150C58 146 34 118 38 92c2-14 20-16 24-4', 18)}${arm('M168 150c34-4 58-32 54-58-2-14-20-16-24-4', 18)}
    <path d="M130 12c42 0 64 30 62 66-1 22-12 34-14 56l4 30H78l4-30c-2-22-13-34-14-56-2-36 20-66 62-66Z" fill="#96437a"/><path d="M130 12c30 0 50 14 58 36-14-10-34-15-58-15s-44 5-58 15c8-22 28-36 58-36Z" fill="#b95f99"/>
    <g fill="#7d3566"><circle cx="92" cy="66" r="5"/><circle cx="101" cy="56" r="3.400"/><circle cx="168" cy="66" r="5"/><circle cx="159" cy="56" r="3.400"/></g>
    <g class="eyes">${eye(108, 96, 15)}${eye(152, 96, 15)}</g><g class="lids"><path d="M92 96a16 16 0 0 1 32 0Z" fill="#96437a"/><path d="M136 96a16 16 0 0 1 32 0Z" fill="#96437a"/></g>
    <path d="M66 74c10-16 34-24 64-24s54 8 64 24c-18-6-40-9-64-9s-46 3-64 9Z" fill="#1f9f73"/><path d="M58 82c16-14 42-20 72-20s56 6 72 20c-20-4-46-6-72-6s-52 2-72 6Z" fill="#46d39c" opacity=".82"/>
    <path d="M118 122c7 5 17 5 24 0" fill="none" stroke="#5b2349" stroke-width="4" stroke-linecap="round"/>
    <path d="M130 146l-26-13v26Zm0 0 26-13v26Z" fill="#ffcb45"/><circle cx="130" cy="146" r="7" fill="#e8912b"/>
    ${arm('M96 172c-22 4-44-2-60-16-10-9-24-2-20 9', 22, 'l')}${arm('M164 172c22 4 44-2 60-16 10-9 24-2 20 9', 22, 'r')}</svg>`;

  const kelp = (x, h, c, k) => `<path class="kelp" style="--k:${k}s;transform-origin:${x}px 900px" d="M${x} 900c-26-${h * .2} 26-${h * .35} 0-${h * .55}s22-${h * .28} 6-${h * .45}c30 ${h * .2} 34 ${h * .3} 20 ${h * .48}s26 ${h * .25} 14 ${h * .52}Z" fill="${c}"/>`;
  // Backdrop behind every screen
  const sea = () => `<svg class="sea" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c9c98"/><stop offset=".45" stop-color="#0d6470"/><stop offset="1" stop-color="#06313b"/></linearGradient><linearGradient id="sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9f6ec" stop-opacity=".3"/><stop offset="1" stop-color="#d9f6ec" stop-opacity="0"/></linearGradient></defs>
    <rect width="1440" height="900" fill="url(#sg)"/>
    <g fill="url(#sh)"><path d="M250 0h120L190 760H-40Z"/><path d="M560 0h70l-30 700H420Z"/><path d="M880 0h170l170 780H980Z"/><path d="M1240 0h70l210 640h-140Z"/></g>
    <path d="M0 640c90-70 150-30 210-84 50-44 120-30 160 26 60 40 130 10 190 40s150 40 230 6 150 10 220-36c60-40 90-110 170-96 70 12 90 70 150 66 50-4 80-40 110-52v390H0Z" fill="#0b5561"/>
    <path d="M0 740c120-50 190 10 300-14s170-50 290-20 190 30 300-6 160 20 260-10 190-60 290-20v230H0Z" fill="#084551"/>
    ${kelp(70, 420, '#0d6b5d', 7)}${kelp(150, 300, '#0a5a55', 9)}${kelp(1310, 460, '#0d6b5d', 8)}${kelp(1390, 330, '#0a5a55', 6)}${kelp(1230, 240, '#0a5a55', 10)}
    <path d="M0 828c160-34 300 6 470-8s260-34 430-14 330 30 540-10v104H0Z" fill="#06333d"/></svg>`;

  const I = {
    ranks: 'M4 20V10h4v10Zm6 0V4h4v16Zm6 0v-7h4v7Z', sound: 'M4 9v6h4l5 4V5L8 9Zm12-1c2 2 2 6 0 8m2-11c4 4 4 10 0 14', mute: 'M4 9v6h4l5 4V5L8 9Zm12 0 5 6m0-6-5 6',
    log: 'M5 5h14M5 10h14M5 15h9M5 20h6', gear: 'M4 7h9m5 0h2M4 17h2m5 0h9M13 4v6h5V4ZM6 14v6h5v-6Z', back: 'M14 5l-7 7 7 7', close: 'M6 6l12 12M18 6 6 18', copy: 'M9 9h11v11H9ZM5 15H4V4h11v1', chat: 'M4 5h16v11H10l-5 4v-4H4Z',
    pause: 'M8 5v14M16 5v14', play: 'M8 5l11 7-11 7Z', plus: 'M12 5v14M5 12h14', check: 'M5 13l4 4L19 7', link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1m2 4a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  };
  const icon = n => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${I[n]}"/></svg>`;

  PUF.art = { card, cardFace, suit, chips, chipSvg, creature, dealer, sea, icon, TINT, CHIP };
})();
