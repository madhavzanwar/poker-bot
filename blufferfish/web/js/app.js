// Screens, forms, the side panel and settings.
(() => {
  const { creature, card, chips, icon, sea, TINT, suit } = PUF.art, { $, $$, esc, num } = PUF.util, C = PUF.config, snd = PUF.sound;
  const view = $('#view'), drawer = $('#drawer'), modal = $('#modal');

  // ---- saved preferences (this browser only)
  const KEY = 'puffer.v1';
  const S = { name: '', avatar: 'diver', rivals: ['puffer'], blinds: [10, 20], buyIn: 400, buyBB: 20, timer: 0,
    room: { title: '', seats: 6, blinds: [10, 20], buyBB: 100, buyIn: 2000, timer: 25, bots: ['puffer'], code: '' },
    prefs: { sound: true, vol: .8, sea: .35, felt: 'green', back: 'red', four: false, speed: 'normal', coach: true, showBots: true, askShow: true }, guess: [0, 0] };
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o) { Object.assign(S.prefs, o.prefs); Object.assign(S.room, o.room); Object.assign(S, { ...o, prefs: S.prefs, room: S.room }); } } catch { /* private mode: carry on with defaults */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* same */ } };
  const P = S.prefs;
  function applyPrefs() { snd.set({ on: P.sound, vol: P.vol, sea: P.sea }); Object.assign(document.documentElement.dataset, { felt: P.felt, back: P.back, deck: P.four ? 'four' : 'two' }); save(); $$('[data-act=mute]').forEach(b => { b.innerHTML = icon(P.sound ? 'sound' : 'mute'); b.setAttribute('aria-label', P.sound ? 'Turn sound off' : 'Turn sound on'); }); }

  const RANKS = [
    [9, 'Royal flush', 'Ten to Ace, all one suit', 'As Ks Qs Js Ts', 5], [8, 'Straight flush', 'Five in a row, all one suit', '9h 8h 7h 6h 5h', 5], [7, 'Four of a kind', 'All four of one rank', 'Qs Qh Qd Qc 4s', 4],
    [6, 'Full house', 'Three of a kind plus a pair', 'Ks Kh Kd 8c 8s', 5], [5, 'Flush', 'Five of one suit, any order', 'Ad Jd 8d 6d 2d', 5], [4, 'Straight', 'Five in a row, mixed suits', 'Tc 9h 8s 7d 6c', 5],
    [3, 'Three of a kind', 'Three of one rank', '7s 7h 7d Kc 2s', 3], [2, 'Two pair', 'Two different pairs', 'Js Jd 5h 5c As', 4], [1, 'One pair', 'Two of one rank', 'As Ah 9d 6c 3s', 2], [0, 'High card', 'None of these: your highest card plays', 'Kd Js 8h 5c 2d', 1]];
  const rankRow = ([cat, n, d, cs, k], i, on) => `<li class="${on ? 'mine' : ''}" data-cat="${cat}"><span class="rk"><b>${n}</b><small>${on ? 'You have this now' : d}</small></span><span class="five">${cs.split(' ').map((c, j) => card(c, { cls: j < k ? '' : 'dull' })).join('')}</span></li>`;

  // ---- shared pieces
  const logo = `<button class="logo" data-go="home" aria-label="${esc(C.brand)} home">${creature('puffer')}<b>${esc(C.brand)}</b></button>`;
  const top = `<header class="top">${logo}<nav><button data-go="play">Play the bots</button><button data-go="host">Host a room</button><button data-act="ranks">Hand ranks</button><button class="round" data-act="mute" aria-label="Turn sound off">${icon('sound')}</button></nav></header>`;
  const whoField = `<div class="field"><label for="your-name">Your name</label><input id="your-name" maxlength="12" autocomplete="nickname" placeholder="Up to 12 letters" value="${esc(S.name)}"></div>
    <fieldset class="field"><legend>Your look</legend><div class="looks">${PUF.avatars.map(a => `<label class="look" style="--tint:${TINT[a.id]}"><input type="radio" name="look" value="${a.id}" ${S.avatar === a.id ? 'checked' : ''}><span>${creature(a.id)}</span><small>${a.name}</small></label>`).join('')}</div></fieldset>`;
  const radios = (name, list, val) => `<div class="pills">${list.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${String(v) === String(val) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  function stakes(o, id) {
    const std = C.blinds.some(b => b[0] === o.blinds[0] && b[1] === o.blinds[1]), [sb, bb] = o.blinds;
    return `<fieldset class="field"><legend>Blinds</legend>${radios(id + '-blinds', [...C.blinds.map(b => [b.join('-'), b.map(num).join(' / ')]), ['custom', 'Custom']], std ? o.blinds.join('-') : 'custom')}
      <div class="duo" data-custom ${std ? 'hidden' : ''}><label for="${id}-sb">Small blind<input id="${id}-sb" inputmode="numeric" value="${sb}"></label><label for="${id}-bb">Big blind<input id="${id}-bb" inputmode="numeric" value="${bb}"></label></div></fieldset>
      <fieldset class="field"><legend>Buy-in</legend><div class="buys">${C.buyIns.map(b => `<label><input type="radio" name="${id}-buy" value="${b.bb}" ${o.buyBB === b.bb ? 'checked' : ''}><span>${chips(b.bb * bb, 5)}<b data-bb="${b.bb}">${num(b.bb * bb)}</b><em>${b.label}</em><small>${b.note}</small></span></label>`).join('')}</div>
      <div class="exact"><label for="${id}-exact">Exact chips</label><input id="${id}-exact" inputmode="numeric" value="${num(o.buyIn)}"><span data-depth>${depth(o)}</span></div></fieldset>`;
  }
  const depth = o => `${Math.round(o.buyIn / o.blinds[1] * 10) / 10} big blinds`;
  // Reads a stakes form into o and keeps the numbers on screen in step
  function bindStakes(root, o, id, changed) {
    const int = (el, lo, hi) => Math.max(lo, Math.min(hi, parseInt(String(el.value).replace(/\D/g, ''), 10) || lo));
    const paint = src => { $$('[data-bb]', root).forEach(b => { b.textContent = num(b.dataset.bb * o.blinds[1]); b.previousElementSibling.outerHTML = chips(b.dataset.bb * o.blinds[1], 5); }); const x = $(`#${id}-exact`, root); if (src !== x) x.value = num(o.buyIn); $('[data-depth]', root).textContent = depth(o); $$(`[name=${id}-buy]`, root).forEach(r => r.checked = +r.value === o.buyBB); save(); changed?.(); };
    root.addEventListener('input', e => {
      const t = e.target;
      if (t.name === id + '-blinds') { $('[data-custom]', root).hidden = t.value !== 'custom'; if (t.value !== 'custom') { o.blinds = t.value.split('-').map(Number); $(`#${id}-sb`, root).value = o.blinds[0]; $(`#${id}-bb`, root).value = o.blinds[1]; } o.buyIn = (o.buyBB || 100) * o.blinds[1]; paint(); }
      else if (t.name === id + '-buy') { o.buyBB = +t.value; o.buyIn = o.buyBB * o.blinds[1]; snd.play('bet'); paint(); }
      else if (t.id === id + '-exact') { o.buyIn = int(t, 1, 1e9); o.buyBB = C.buyIns.find(b => b.bb * o.blinds[1] === o.buyIn)?.bb || 0; paint(t); }
      else if (t.id === id + '-sb' || t.id === id + '-bb') { const sb = int($(`#${id}-sb`, root), 1, 5e5); if (t.id === id + '-sb') $(`#${id}-bb`, root).value = sb * 2; const bb = int($(`#${id}-bb`, root), 1, 1e6); o.blinds = [sb, bb]; o.buyIn = (o.buyBB || 100) * bb; paint(); }
    });
    root.addEventListener('focusin', e => { if (e.target.inputMode === 'numeric') e.target.select(); });
    root.addEventListener('change', e => {                             // tidy odd values once the person has finished typing
      if (e.target.id === id + '-bb') { o.blinds[1] = Math.max(2, o.blinds[1]); o.blinds[0] = Math.max(1, Math.min(o.blinds[0], Math.floor(o.blinds[1] / 2))); $(`#${id}-sb`, root).value = o.blinds[0]; e.target.value = o.blinds[1]; o.buyIn = (o.buyBB || 100) * o.blinds[1]; paint(); }
      if (e.target.id === id + '-exact') { o.buyIn = Math.max(o.blinds[1] * 5, Math.min(1e9, o.buyIn)); o.buyBB = C.buyIns.find(b => b.bb * o.blinds[1] === o.buyIn)?.bb || 0; paint(); }
    });
  }
  function bindWho(root) { root.addEventListener('input', e => { if (e.target.id === 'your-name') { S.name = e.target.value.trim(); save(); } if (e.target.name === 'look') { S.avatar = e.target.value; snd.play('seat'); save(); } }); }
  const meter = (l, v) => `<span class="meter"><small>${l}</small><i><u style="width:${v * 100}%"></u></i></span>`;
  const myName = () => S.name || 'You';

  // ---- screens
  const V = {};
  V.home = () => {
    view.innerHTML = `${top}
    <section class="hero"><div class="pitch"><h1>Call the pufferfish’s bluff</h1><p>Texas Hold’em against bots with real personalities, or a private room for your friends. Play chips only, and nothing to install.</p>
      <div class="go"><button class="btn sun" data-go="play">Play the bots</button><button class="btn foam" data-go="host">Host a room</button></div>
      <form class="join" id="join-form"><label for="join-code">Got an invite code?</label><input id="join-code" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="K7QX2M"><button class="btn line">Join</button></form></div>
      <div class="bluff" id="bluff"></div></section>
    <section class="cast"><h2>Who you’ll sit down with</h2><p>Every bot plays differently. The bars show how.</p><ul>${PUF.bots.map(b => `<li><button data-vs="${b.id}" aria-label="Play ${b.name}"><span class="disc" style="--tint:${TINT[b.id]}">${creature(b.id)}</span><b>${b.name}</b><em>${b.tag}</em><p>${b.line}</p>${meter('Plays hands', b.loose)}${meter('Bets hard', b.aggro)}${meter('Bluffs', b.bluff)}</button></li>`).join('')}<li class="you"><button data-go="play"><span class="disc" style="--tint:${TINT.star}">${creature('star')}</span><b>You</b><em>The unknown</em><p>Pick up to seven of them and take the last seat.</p><span class="btn ink">Set up a table</span></button></li></ul></section>
    <section class="friends"><div><h2>Poker night, one link</h2><ol><li><b>Set the stakes</b><span>Standard blinds and buy-ins, or type your own.</span></li><li><b>Send the invite</b><span>Friends open the link, pick a look and sit down.</span></li><li><b>Fill the gaps with bots</b><span>Add one, add five, or keep it people only.</span></li></ol><button class="btn sun" data-go="host">Host a room</button></div>${miniTable([{ name: 'You', art: S.avatar }, { name: 'Puffer', art: 'puffer' }, null, { name: 'Shark', art: 'shark' }, null, null], 'K7QX2M')}</section>
    <section class="ladder"><div><h2>What beats what</h2><p>Strongest at the top. This list is one tap away at every table, and it lights up the hand you’re holding.</p><button class="btn line" data-act="how">How a hand works</button></div><ol class="ranks">${RANKS.map((r, i) => rankRow(r, i)).join('')}</ol></section>
    <footer class="foot"><b>${esc(C.brand)}</b><p>Play chips only. Chips can’t be bought, sold or cashed out.</p></footer>`;
    bluffGame(); $('#join-form').onsubmit = e => { e.preventDefault(); const c = $('#join-code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 6) return toast('Codes have 6 letters and numbers.'); go('room-' + c); };
  };
  // The little guessing game on the home page
  function bluffGame() {
    const box = $('#bluff'), pool = [['As', 'Ah'], ['Kd', 'Ks'], ['Qh', 'Qc']], air = [['7s', '2h'], ['8d', '3c'], ['9c', '4h']]; let real, hand, open;
    const deal = () => { real = Math.random() < .5; hand = (real ? pool : air)[Math.floor(Math.random() * 3)]; open = false;
      box.innerHTML = `<div class="fish">${creature('puffer')}</div><div class="held"><span class="tilt a">${card(hand[0], { up: false })}</span><span class="tilt b">${card(hand[1], { up: false })}</span></div><div class="wager">${chips(7650, 7)}${chips(1155, 6)}${chips(125, 4)}</div><div class="ask"><p>Puffer moves all-in. Is it bluffing?</p><div><button class="btn foam" data-g="1">Bluffing</button><button class="btn foam" data-g="0">Has it</button></div></div>`; };
    box.onclick = e => { const b = e.target.closest('button'); if (e.target.closest('.fish') && !open) { snd.play('puff'); $('.fish', box).classList.remove('pop'); void box.offsetWidth; $('.fish', box).classList.add('pop'); }
      if (!b) return; if (b.dataset.again) return deal(); if (open) return; open = true; const ok = (b.dataset.g === '1') === !real; S.guess[1]++; if (ok) S.guess[0]++; save();
      $$('.card', box).forEach((c, i) => setTimeout(() => { c.classList.add('up'); snd.play('flip'); }, i * 160)); setTimeout(() => snd.play(ok ? 'win' : 'lose'), 420); if (!real) $('.fish', box).classList.add('flat');
      $('.ask', box).innerHTML = `<p>${real ? 'It had the goods.' : 'Nothing! Pure bluff.'} ${ok ? 'You read it right.' : 'It got you.'}</p><div><button class="btn foam" data-again="1">Again</button><button class="btn sun" data-vs="puffer">Play it for chips</button></div><small>You’ve read ${S.guess[0]} of ${S.guess[1]} right</small>`; };
    deal();
  }
  function miniTable(seats, code) {
    const n = seats.length;
    return `<div class="mini"><div class="mt"><span><small>Room code</small><b>${esc(code)}</b></span></div>${seats.map((s, i) => { const a = Math.PI / 2 + i / n * 2 * Math.PI, x = 50 + 43 * Math.cos(a), y = 50 + 40 * Math.sin(a); return `<div class="ms ${s ? '' : 'empty'}" style="left:${x}%;top:${y}%;${s ? `--tint:${TINT[s.art]}` : ''}"><span class="disc">${s ? creature(s.art) : icon('plus')}</span><small>${s ? esc(s.name) : 'Open'}</small></div>`; }).join('')}</div>`;
  }

  V.play = () => {
    const price = () => `${num(S.blinds[0])} / ${num(S.blinds[1])} blinds, ${num(S.buyIn)} chips`;
    view.innerHTML = `${top}<form class="setup" id="play-form"><div class="col"><h1>Pick your opponents</h1><p class="sub">Up to seven. One is a duel, five is a proper table.</p>
      <div class="rivals">${PUF.bots.map(b => `<label style="--tint:${TINT[b.id]}"><input type="checkbox" name="rival" value="${b.id}" ${S.rivals.includes(b.id) ? 'checked' : ''}><span class="tile"><span class="disc">${creature(b.id)}</span><span><b>${b.name}</b><small>${b.tag}</small></span><i>${icon('check')}</i></span></label>`).join('')}<button type="button" class="tile any" data-set="0"><span class="disc" aria-hidden="true">?</span><span><b>Surprise me</b><small>A random table</small></span></button></div>
      <div class="quick"><button type="button" data-set="1">Duel with Puffer</button><button type="button" data-set="3">Three easy ones</button><button type="button" data-set="5">Table of six</button><button type="button" data-set="7">Everyone</button></div></div>
      <div class="col panel"><h2>Your seat</h2>${whoField}<h2>Stakes</h2>${stakes(S, 'play')}<fieldset class="field"><legend>Time to decide</legend>${radios('timer', C.timers, S.timer)}</fieldset></div>
      <div class="sit"><span><b id="sit-n"></b><small id="sit-p"></small></span><button class="btn sun">Sit down</button></div></form>`;
    const f = $('#play-form'), paint = () => { $('#sit-n').textContent = S.rivals.length ? `You against ${S.rivals.length === 1 ? PUF.bots.find(b => b.id === S.rivals[0]).name : S.rivals.length + ' bots'}` : 'Pick at least one opponent'; $('#sit-p').textContent = price(); $('.sit .btn').disabled = !S.rivals.length; };
    bindWho(f); bindStakes(f, S, 'play', paint); paint();
    f.addEventListener('input', e => { if (e.target.name === 'rival') { S.rivals = $$('[name=rival]:checked', f).map(i => i.value); snd.play(e.target.checked ? 'seat' : 'click'); save(); paint(); } if (e.target.name === 'timer') { S.timer = +e.target.value; save(); } });
    f.addEventListener('click', e => { const n = e.target.closest('[data-set]')?.dataset.set; if (!n) return; const mix = PUF.bots.map(b => b.id).sort(() => Math.random() - .5), set = { 0: mix.slice(0, 2 + Math.floor(Math.random() * 4)), 1: ['puffer'], 3: ['guppy', 'crab', 'turtle'], 5: ['puffer', 'shark', 'crab', 'whale', 'guppy'], 7: PUF.bots.map(b => b.id) }[n]; $$('[name=rival]', f).forEach(i => i.checked = set.includes(i.value)); S.rivals = PUF.bots.map(b => b.id).filter(b => set.includes(b)); snd.play('seat'); save(); paint(); });
    f.onsubmit = e => { e.preventDefault(); if (S.rivals.length) solo({ title: S.rivals.length === 1 ? 'Heads-up' : 'Bot table', bots: S.rivals, blinds: S.blinds, buyIn: S.buyIn, timer: S.timer, from: 'play' }); };
  };

  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), n => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[n % 31]).join('');
  V.host = () => {
    const R = S.room;
    view.innerHTML = `${top}<form class="setup" id="host-form"><div class="col"><h1>Host a room</h1><p class="sub">Set it up once, then send one link.</p><div class="field"><label for="room-title">Room name</label><input id="room-title" maxlength="24" placeholder="Friday night" value="${esc(R.title)}"></div>${whoField}
      <fieldset class="field"><legend>Seats, including yours</legend>${radios('seats', [2, 3, 4, 5, 6, 7, 8].map(n => [n, n]), R.seats)}</fieldset><fieldset class="field"><legend>Time to decide</legend>${radios('timer', C.timers, R.timer)}</fieldset></div>
      <div class="col panel"><h2>Stakes</h2>${stakes(R, 'room')}</div>
      <div class="sit"><span><b id="sit-n"></b><small id="sit-p"></small></span><button class="btn sun">Create room</button></div></form>`;
    const f = $('#host-form'), paint = () => { $('#sit-n').textContent = `${R.title || 'Friday night'}, ${R.seats} seats`; $('#sit-p').textContent = `${num(R.blinds[0])} / ${num(R.blinds[1])} blinds, ${num(R.buyIn)} chips each`; };
    bindWho(f); bindStakes(f, R, 'room', paint); paint();
    f.addEventListener('input', e => { if (e.target.id === 'room-title') R.title = e.target.value; if (e.target.name === 'seats') R.seats = +e.target.value; if (e.target.name === 'timer') R.timer = +e.target.value; save(); paint(); });
    f.onsubmit = async e => {
      e.preventDefault(); if (await PUF.net.ready) return make({ title: R.title || 'Friday night', seats: R.seats, blinds: R.blinds, buyIn: R.buyIn, timer: R.timer, bots: R.bots.slice(0, R.seats - 1) }); R.code = newCode(); R.bots = R.bots.slice(0, R.seats - 1); save(); go('lobby'); };
  };

  // One drawing for both kinds of lobby: a real room on the server, and the preview without one
  const seatRow = (s, k) => `<li><span class="disc" style="--tint:${TINT[s.art]}">${creature(s.art)}</span><span><b>${esc(s.name)}</b><small>${s.bot ? 'Bot' : [s.host && 'Host', s.me && 'You', s.gone && 'Away'].filter(Boolean).join(', ') || 'Player'}</small></span>${k ? `<button class="round" data-${k}="${esc(s.id)}" aria-label="Remove ${esc(s.name)}">${icon('close')}</button>` : ''}</li>`;
  const ticket = (code, link) => `<div class="ticket"><small>Room code</small><b>${code}</b><div class="linkrow"><span>${esc(link)}</span><button class="btn ink" data-act="copy" data-copy="${esc(link)}">${icon('copy')}Copy link</button></div></div>`;
  function lobbyView({ title, blinds, buyIn, timer, code, link, seats, max, boss, note, live }) {
    const n = seats.length, k = live ? 'rkick' : 'kick';
    view.innerHTML = `${top}<div class="lobby"><div class="invite"><h1>${esc(title)}</h1><p class="sub">${num(blinds[0])} / ${num(blinds[1])} blinds, ${num(buyIn)} chips each, ${timer ? timer + ' seconds to decide' : 'no time limit'}</p>${ticket(code, link)}<p class="note">${note}</p></div>
      <div class="seats"><h2>${n} of ${max} seats taken</h2><ul>${seats.map(s => seatRow(s, boss && !s.me ? k : '')).join('')}${Array.from({ length: Math.max(0, max - n) }, () => `<li class="open"><span class="disc">${icon('plus')}</span><span><b>Open seat</b><small>Waiting for a friend</small></span>${boss && seats.filter(s => s.bot).length < PUF.bots.length ? `<button class="btn line" data-${live ? 'radd' : 'add'}>Add a bot</button>` : ''}</li>`).join('')}</ul></div>
      <div class="sit"><span><b>${n < 2 ? 'You need one more player' : boss ? 'Ready when you are' : 'Waiting for the host to start'}</b><small>${live ? 'Friends can still join after the game starts' : 'Empty seats stay closed for this game'}</small></span>${live ? '<button class="btn line" data-go="home">Leave room</button>' : '<button class="btn line" data-go="host">Change stakes</button>'}${boss ? `<button class="btn sun" data-${live ? 'rstart' : 'start'} ${n > 1 ? '' : 'disabled'}>Start game</button>` : ''}</div></div>`; applyPrefs();
  }

  V.lobby = () => {
    const R = S.room; if (!R.code) return go('host');
    const draw = () => lobbyView({ ...R, title: R.title || 'Friday night', max: R.seats, link: 'https://your-site.com/#room-' + R.code, boss: true, note: 'Preview: friends can join when the site runs on its game server. Here you can fill seats with bots and play.',
      seats: [{ name: myName(), art: S.avatar, me: true, host: true }, ...R.bots.map(b => ({ id: b, name: PUF.bots.find(x => x.id === b).name, art: b, bot: b }))] });
    draw();
    view.onclick = e => { const k = e.target.closest('[data-kick]'), a = e.target.closest('[data-add]'), s = e.target.closest('[data-start]');
      if (k) { R.bots = R.bots.filter(b => b !== k.dataset.kick); snd.play('fold'); save(); draw(); }
      if (a) pickBot(R.bots, b => { R.bots.push(b); snd.play('seat'); save(); draw(); });
      if (s) startTable({ title: R.title || 'Friday night', code: R.code, bots: R.bots, blinds: R.blinds, buyIn: R.buyIn, timer: R.timer, from: 'lobby' }); };
  };
  function pickBot(taken, done) { open(`<h2>Who takes the seat?</h2><div class="pickbot">${PUF.bots.filter(b => !taken.includes(b.id)).map(b => `<button value="${b.id}"><span class="disc" style="--tint:${TINT[b.id]}">${creature(b.id)}</span><span><b>${b.name}</b><small>${b.line}</small></span></button>`).join('')}</div><button class="btn line" value="">Cancel</button>`, v => v && done(v)); }

  // ---- rooms on the game server. N is the room this tab is in: { code, id, room, conn }
  let N = null;
  const roomLink = code => new URL('#room-' + code, location.href.split('#')[0]).href;
  async function make(o) {                                       // create a room, then walk in with the host's key
    try {
      const r = await PUF.net.create({ title: o.title, seats: o.seats, sb: o.blinds[0], bb: o.blinds[1], buyIn: o.buyIn, timer: o.timer, bots: o.bots, showBots: P.showBots, solo: !!o.solo });
      PUF.net.seat(r.code, r.token); go('room-' + r.code);
    } catch (err) { toast(err.status === 422 ? 'Those stakes don’t work. Try a bigger buy-in.' : err.status === 429 ? 'Too many new rooms. Try again in a minute.' : 'The server didn’t answer. Try again.'); }
  }
  async function solo(cfg) { if (await PUF.net.ready) make({ ...cfg, seats: cfg.bots.length + 1, solo: true }); else startTable(cfg); }
  const say2 = (h, p, btns) => { view.innerHTML = `${top}<div class="setup one"><div class="col"><h1>${h}</h1><p class="sub">${p}</p><div class="go">${btns}</div></div></div>`; applyPrefs(); };
  const PLAY = '<button class="btn sun" data-go="play">Play the bots</button><button class="btn foam" data-go="host">Host a room</button>';

  V.join = async code => {
    if (code.length !== 6) return say2('That code looks wrong', 'Room codes have 6 letters and numbers. Check the link your friend sent.', PLAY);
    if (N?.code === code) return N.room && !T && lobby();
    say2('Finding the room', 'One moment.', '');
    const online = await PUF.net.ready, here = () => location.hash.slice(1).toUpperCase() === 'ROOM-' + code; if (!here()) return;
    if (!online) { if (code === S.room.code) return go('lobby'); return say2('Rooms need the game server', 'This is a preview of the site, so friends can’t meet here. The bots are ready to play now.', PLAY); }
    if (PUF.net.seat(code)) return enter(code);
    let r; try { r = await PUF.net.look(code); } catch (err) { if (here()) say2(err.status === 404 ? 'That room is closed' : 'The server didn’t answer', err.status === 404 ? 'Rooms close when everyone leaves. Ask your friend for a new link, or start your own.' : 'Check your connection, then open the link again.', PLAY); return; }
    if (!here()) return; if (r.taken >= r.max) return say2('That room is full', 'Every seat is taken. Ask the host to free one up.', PLAY);
    view.innerHTML = `${top}<form class="setup one" id="room-form"><div class="col"><h1>Join ${esc(r.title)}</h1><p class="sub">${num(r.blinds[0])} / ${num(r.blinds[1])} blinds, ${num(r.buyIn)} play chips. ${esc(r.names.join(', '))} ${r.names.length === 1 ? 'is' : 'are'} at the table.</p>${whoField}<button class="btn sun">Take a seat</button></div></form>`;
    applyPrefs(); bindWho($('#room-form')); $('#room-form').onsubmit = e => { e.preventDefault(); enter(code); };
  };
  function enter(code) { N = { code }; const me = N; N.conn = PUF.net.join(code, { name: S.name, avatar: S.avatar }, e => N === me && hear(e)); }
  function exitRoom(leave) { const n = N; N = null; n?.conn.close(leave); }
  const cast = r => r.seats.map(s => ({ id: s.id, name: s.name, art: s.bot || s.avatar, bot: s.bot, host: s.host, me: s.id === N.id, gone: !s.here }));
  function lobby() { const r = N.room; lobbyView({ ...r, link: roomLink(r.code), seats: cast(r), boss: r.host === N.id, live: true, note: 'Anyone with the link can take a seat, up to the number you chose.' }); }

  function hear(e) {
    switch (e.type) {
      case 'welcome': N.id = e.id; break;
      case 'room': N.room = e; if (e.solo && !e.started) N.conn.send({ type: 'start' }); else if (!e.started) { if (!T) lobby(); } else if (tab === 'players' && !drawer.hidden) panel('players'); break;
      case 'sync': onlineTable(e); break;
      case 'offline': if (T) T.on_offline(); else toast('Connection lost. Getting you back in…'); break;
      case 'refused': case 'kicked': case 'elsewhere': { const n = N; N = null; n.conn.close(); endTable();
        say2(...({ kicked: ['You were removed', 'The host freed up your seat.'], elsewhere: ['Playing in another tab', 'This room is open somewhere else, so this tab stopped.'], full: ['That room is full', 'Every seat is taken. Ask the host to free one up.'] }[e.why === 'full' ? 'full' : e.type] || ['That room is closed', 'Rooms close when everyone leaves, or when the server restarts.']), PLAY); break; }
      case 'say': T?.say(e.seat, e.text); break;
      default: { const c = N.conn; if (T) T.push(e).then(() => e.n && c.send({ type: 'seen', n: e.n })); else if (e.n) c.send({ type: 'seen', n: e.n }); }
    }
  }
  function onlineTable(e) {                                      // draws the table from scratch, also after a dropped connection
    const old = T, r = N.room || {}, keep = old && { stats: old.stats, logs: old.logs }; if (modal.open) { after = null; modal.close(''); }
    if (old) { old.conn = null; old.close(); }
    const i = e.seats.findIndex(s => s.id === e.me), fresh = N.room ? r : null;
    tableScreen({ title: fresh?.solo || !fresh ? (e.seats.length === 2 ? 'Heads-up' : 'Bot table') : r.title, code: fresh && !fresh.solo ? N.code : '', blinds: [e.sb, e.bb], buyIn: e.buyIn, from: fresh?.solo ? 'play' : 'home', net: true, solo: !!fresh?.solo }, { seats: [...e.seats.slice(i), ...e.seats.slice(0, i)], me: e.me, sb: e.sb, bb: e.bb });
    if (keep) Object.assign(T, keep); T.asleep = e.away; T.conn = { send: m => N?.conn.send(m), close() {} };
    T.conn.send({ type: 'speed', value: PACE[P.speed] }); if (e.away) T.enable(false);
    if (e.hand) T.queue = T.resume(e.hand).catch(err => console.error(err)); else T.coach(e.seats.length < 2 ? 'Waiting for another player' : 'Shuffling up');
    if (e.busted) setTimeout(() => T?.onBust({ buyIn: e.buyIn }), 60);
  }

  // ---- the table screen
  let T = null, paused = false;
  const PACE = { slow: .8, normal: 1, fast: 1.9 };
  function startTable(cfg) {                                    // without a server: the demo dealer runs in this browser
    const seats = [{ id: 'me', name: myName(), avatar: S.avatar, stack: cfg.buyIn }, ...cfg.bots.map(b => ({ id: b, bot: b, name: PUF.bots.find(x => x.id === b).name, stack: cfg.buyIn }))];
    T = null; go('table'); tableScreen({ ...cfg, solo: true }, { seats, me: 'me', sb: cfg.blinds[0], bb: cfg.blinds[1] });
    T.conn = PUF.connect.demo({ seats, me: 'me', sb: cfg.blinds[0], bb: cfg.blinds[1], buyIn: cfg.buyIn, timer: cfg.timer, showBots: P.showBots, speed: PACE[P.speed] }, e => T.push(e));
  }
  function tableScreen(cfg, o) {
    paused = false; document.body.classList.add('playing'); document.body.dataset.view = 'table'; view.classList.remove('paused');
    view.innerHTML = `<div class="tabletop"><button class="round" data-act="leave" aria-label="Leave the table">${icon('back')}</button><span class="tt"><b>${esc(cfg.title)}</b><small>${num(cfg.blinds[0])} / ${num(cfg.blinds[1])}${cfg.code ? ' · ' + cfg.code : ''}</small></span>
      <span class="tools"><button data-act="ranks" class="lead">${icon('ranks')}<span>Hand ranks</span></button><button data-act="log">${icon('log')}<span>Log</span></button><button data-act="talk" aria-expanded="false">${icon('chat')}<span>Say</span></button>${cfg.solo ? `<button class="round" data-act="pause" aria-label="Pause the game">${icon('pause')}</button>` : `<button data-act="players">${icon('link')}<span>Players</span></button>`}<button class="round" data-act="mute" aria-label="Turn sound off">${icon('sound')}</button><button class="round" data-act="settings" aria-label="Settings">${icon('gear')}</button></span>
      <div class="talk" hidden>${['Nice hand', 'You’re bluffing', 'Ouch', 'One more?', 'Good game', 'Hmm…'].map(t => `<button data-say="${t}">${t}</button>`).join('')}</div></div><div class="room" id="room"></div>`;
    T = new PUF.Table($('#room'), P); T.cfg = cfg; T.open(o);
    T.onHint = () => tab === 'ranks' && !drawer.hidden && panel('ranks'); T.onLog = () => tab === 'log' && !drawer.hidden && panel('log'); T.onHand = () => tab === 'session' && !drawer.hidden && panel('session');
    T.onBust = e => { if (modal.open) return; snd.play('lose'); open(`<h2>You’re out of chips</h2><p>It happens to every fish. Buy back in for ${num(e.buyIn)}?</p><div class="row"><button class="btn line" value="leave">Leave table</button><button class="btn sun" value="again">Buy back in</button></div>`, v => v === 'again' ? T.conn.send({ type: 'rebuy' }) : summary()); };
    applyPrefs(); if (innerWidth >= 1180 && !S.seen) { S.seen = 1; save(); panel('ranks'); } PUF.live = T;
  }
  function setPause(on) { if (T && !T.cfg.solo) return; paused = on; if (!T) return; T.paused = on; if (T.count?.playState !== 'finished') T.count?.[on ? 'pause' : 'play'](); T.conn?.send({ type: 'pause', on }); view.classList.toggle('paused', on); const b = $('[data-act=pause]'); if (b) { b.innerHTML = icon(on ? 'play' : 'pause'); b.setAttribute('aria-label', on ? 'Resume the game' : 'Pause the game'); } }
  function endTable() { T?.close(); T = null; PUF.live = null; document.body.classList.remove('playing'); view.classList.remove('paused'); drawer.hidden = true; }
  function summary() {
    const st = T.stats, me = T.seats.get(T.o.me), have = me.stack + me.bet, net = have - st.inFor, from = T.cfg.from; setPause(true);
    open(`<h2>${net > 0 ? `Up ${num(net)}` : net < 0 ? `Down ${num(-net)}` : 'Dead even'}</h2>${curve(st.curve, 420, 120)}<dl class="sum"><div><dt>Hands</dt><dd>${st.hands}</dd></div><div><dt>Won</dt><dd>${st.won}</dd></div><div><dt>Bought in</dt><dd>${num(st.inFor)}</dd></div><div><dt>Leaving with</dt><dd>${num(have)}</dd></div></dl><div class="row"><button class="btn line" value="stay">Keep playing</button><button class="btn sun" value="leave">Leave table</button></div>`, v => { if (v === 'leave') { exitRoom(true); endTable(); go(from); } else { setPause(false); if (T && T.turn === null && me.stack === 0 && $('.coach')?.textContent === 'Out of chips') T.onBust({ buyIn: T.cfg.buyIn }); } });
  }
  function curve(d, w, h) {
    if (d.length < 2) return `<p class="note">Your chip graph starts after the first hand.</p>`;
    const lo = Math.min(...d), hi = Math.max(...d), r = hi - lo || 1, x = i => 6 + i / (d.length - 1) * (w - 12), y = v => h - 10 - (v - lo) / r * (h - 24), base = y(d[0]);
    return `<svg class="curve" viewBox="0 0 ${w} ${h}" role="img" aria-label="Chips after each hand, from ${num(d[0])} to ${num(d[d.length - 1])}"><path d="M6 ${base}H${w - 6}" stroke="#d9f6ec" stroke-opacity=".35" stroke-dasharray="3 5"/><path d="${d.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('')}" fill="none" stroke="#ffcb45" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(d.length - 1)}" cy="${y(d[d.length - 1])}" r="5.500" fill="#ffcb45"/></svg>`;
  }

  // ---- side panel
  let tab = 'ranks';
  const TABS = [['ranks', 'Ranks'], ['how', 'How to play'], ['players', 'Players'], ['log', 'Log'], ['session', 'Session'], ['settings', 'Settings']];
  const mini = c => `<span class="tc s-${c[1]}">${c[0] === 'T' ? '10' : c[0]}${suit(c[1])}</span>`;
  const BODY = {
    ranks: () => { const cat = T && !T.seats.get(T.o.me).folded && T.hand && !T.over && (T.board.length || T.rank) ? T.rank : null; return `<h2>What beats what</h2><p>${T ? 'Your current hand lights up as the cards come.' : 'Strongest at the top.'}</p><ol class="ranks">${RANKS.map((r, i) => rankRow(r, i, r[0] === cat)).join('')}</ol><p class="note">Same hand? The higher cards win. Suits never break a tie.</p>`; },
    how: () => `<h2>How a hand works</h2><ol class="steps"><li><b>Two cards each</b><p>Only you see yours. Two players post the blinds, so there is always something to win.</p></li><li><b>The flop: three shared cards</b><p>Everyone uses them. There is a round of betting before and after.</p></li><li><b>The turn and the river</b><p>One more shared card each time, then another round of betting.</p></li><li><b>Showdown</b><p>Best five cards out of seven wins. If everyone else folds first, you win without showing.</p></li></ol>
      <h3>Your choices</h3><dl class="terms"><div><dt>Fold</dt><dd>Give up your cards and anything you’ve put in.</dd></div><div><dt>Check</dt><dd>Pass for free, when nobody has bet.</dd></div><div><dt>Call</dt><dd>Match the bet to stay in.</dd></div><div><dt>Raise</dt><dd>Make it more expensive for everyone.</dd></div><div><dt>All-in</dt><dd>Bet every chip you have left.</dd></div></dl>
      <h3>Words you’ll hear</h3><dl class="terms"><div><dt>Blinds</dt><dd>Forced bets that start each pot. The D button shows who deals.</dd></div><div><dt>Bluff</dt><dd>Betting with a weak hand so better ones fold.</dd></div><div><dt>Heads-up</dt><dd>Just two players.</dd></div><div><dt>Show</dt><dd>Turn your cards over after the hand. You only have to at a showdown.</dd></div><div><dt>Side pot</dt><dd>A second pot that a short-stacked player can’t win.</dd></div></dl><h3>Keys</h3><p class="keys"><kbd>F</kbd> fold <kbd>C</kbd> check or call <kbd>R</kbd> raise <kbd>1</kbd>–<kbd>5</kbd> bet sizes <kbd>↑</kbd><kbd>↓</kbd> adjust <kbd>S</kbd> show your cards <kbd>N</kbd> next hand <kbd>H</kbd> hand ranks <kbd>M</kbd> mute</p>`,
    players: () => { if (!N?.room) return ''; const r = N.room, boss = r.host === N.id; return `<h2>${r.seats.length} of ${r.max} seats taken</h2><div class="seats"><ul>${cast(r).map(s => seatRow(s, boss && !s.me ? 'rkick' : '')).join('')}</ul></div>${boss && r.seats.length < r.max ? '<button class="btn line" data-radd>Add a bot</button>' : ''}<h3>Invite a friend</h3>${ticket(r.code, roomLink(r.code))}<p class="note">New players are dealt in from the next hand.</p>`; },
    log: () => `<h2>Hand log</h2>${T?.logs.some(l => l.lines.length) ? T.logs.map(l => `<section class="lg"><h3>Hand ${l.hand}</h3>${l.lines.map(x => x.who ? `<p class="${x.strong ? 'strong' : ''}"><b>${esc(x.who)}</b> ${esc(x.text)} ${x.cards ? x.cards.map(mini).join('') : ''} ${x.extra ? `<small>${esc(x.extra)}</small>` : ''}</p>` : `<p class="st">${x.text} ${x.cards.map(mini).join('')}</p>`).join('')}</section>`).join('') : '<p class="note">Every move shows up here once you’re at a table.</p>'}`,
    session: () => { if (!T) return '<h2>Session</h2><p class="note">Sit down at a table and your chip graph builds here.</p>'; const s = T.stats, last = s.curve[s.curve.length - 1], net = last - s.inFor; return `<h2>${net > 0 ? 'Up ' + num(net) : net < 0 ? 'Down ' + num(-net) : 'Even so far'}</h2>${curve(s.curve, 320, 130)}<dl class="sum"><div><dt>Hands played</dt><dd>${s.hands}</dd></div><div><dt>Hands won</dt><dd>${s.won}</dd></div><div><dt>Biggest pot</dt><dd>${num(s.best)}</dd></div><div><dt>Chose to play</dt><dd>${s.hands ? Math.round(100 * s.vpip / s.hands) : 0}%</dd></div></dl><p class="note">“Chose to play” is how often you put chips in before the flop. Tight players sit near 20%, loose ones above 40%.</p>`; },
    settings: () => `<h2>Settings</h2><h3>Sound</h3>${sw('sound', 'Game sounds')}<div class="rng"><label for="set-vol">Volume</label><input id="set-vol" type="range" min="0" max="1" step=".05" value="${P.vol}"></div><div class="rng"><label for="set-sea">Sea in the background</label><input id="set-sea" type="range" min="0" max="1" step=".05" value="${P.sea}"></div><details><summary>Hear every sound</summary><div class="snds">${snd.list.map(([id, l]) => `<button data-snd="${id}">${l}</button>`).join('')}</div></details>
      <h3>Table</h3>${choice('felt', 'Felt', [['green', 'Green'], ['blue', 'Blue'], ['red', 'Red'], ['lagoon', 'Lagoon']])}${choice('back', 'Card backs', [['red', 'Red'], ['blue', 'Blue'], ['black', 'Black'], ['green', 'Green']])}${sw('four', 'Four-colour suits (blue diamonds, green clubs)')}<div class="cards4">${['As', 'Kh', 'Qd', 'Jc'].map(c => card(c)).join('')}${card(null)}</div>
      <h3>Play</h3><fieldset class="field"><legend>Speed</legend>${radios('set-speed', [['slow', 'Relaxed'], ['normal', 'Normal'], ['fast', 'Fast']], P.speed)}</fieldset>${sw('coach', 'Tips on my turn')}${sw('askShow', 'Offer to show my cards after a hand')}${!N?.room || N.room.host === N.id ? sw('showBots', 'Show bots’ cards after a bluff') : ''}`,
  };
  const sw = (k, l) => `<label class="sw"><span>${l}</span><input type="checkbox" id="set-${k}" data-pref="${k}" ${P[k] ? 'checked' : ''}><i></i></label>`;
  const choice = (k, l, list) => `<fieldset class="swatches"><legend>${l}</legend>${list.map(([v, n]) => `<label><input type="radio" name="set-${k}" value="${v}" ${P[k] === v ? 'checked' : ''}><span class="sw-${k}-${v}"></span><small>${n}</small></label>`).join('')}</fieldset>`;
  function panel(t) {
    const same = !drawer.hidden && tab === t, y = same ? $('.pbody', drawer)?.scrollTop : 0; tab = t; drawer.hidden = false;
    drawer.innerHTML = `<div class="ptabs" role="tablist">${TABS.filter(([id]) => id !== 'players' || (N?.room && !N.room.solo)).map(([id, l]) => `<button role="tab" aria-selected="${id === t}" data-tab="${id}">${l}</button>`).join('')}<button class="round" data-act="shut" aria-label="Close panel">${icon('close')}</button></div><div class="pbody">${BODY[t]()}</div>`; $('.pbody', drawer).scrollTop = y;
    $('[aria-selected=true]', drawer).scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  const toggle = t => !drawer.hidden && tab === t ? drawer.hidden = true : panel(t);
  drawer.addEventListener('input', e => {
    const t = e.target, k = t.dataset.pref; if (k) { P[k] = t.checked; if (k === 'showBots') T?.conn.send({ type: 'showBots', on: P[k] }); }
    if (t.id === 'set-vol') P.vol = +t.value; if (t.id === 'set-sea') P.sea = +t.value;
    if (t.name === 'set-felt') P.felt = t.value; if (t.name === 'set-back') P.back = t.value;
    if (t.name === 'set-speed') { P.speed = t.value; T?.conn.send({ type: 'speed', value: PACE[t.value] }); }
    applyPrefs();
  });

  // ---- dialogs, toasts, clicks and keys
  let after = null;
  function open(html, cb) { after = cb; modal.innerHTML = `<form method="dialog">${html}</form>`; modal.returnValue = ''; if (!modal.open) modal.showModal(); }
  modal.addEventListener('close', () => { const f = after; after = null; f?.(modal.returnValue); });
  modal.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); snd.play('click'); modal.close(b.value); } });
  let tt; function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), 2600); }
  const ACT = {
    ranks: () => toggle('ranks'), how: () => toggle('how'), log: () => toggle('log'), players: () => toggle('players'), settings: () => toggle('settings'), shut: () => drawer.hidden = true,
    mute: () => { P.sound = !P.sound; applyPrefs(); if (P.sound) snd.play('turn'); }, pause: () => setPause(!paused), leave: () => summary(),
    talk: b => { const m = $('.talk'); m.hidden = !m.hidden; b.setAttribute('aria-expanded', !m.hidden); },
    copy: async b => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Invite link copied'); } catch { toast('Copy didn’t work here. Select the link and copy it.'); } },
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.go) { snd.play('click'); go(d.go); } else if (d.vs) { S.rivals = [d.vs]; save(); go('play'); } else if (d.tab) panel(d.tab); else if (d.snd) { snd.play(d.snd); }
    else if (d.rkick) { N.conn.send({ type: 'kick', seat: d.rkick }); snd.play('fold'); } else if (d.radd !== undefined) pickBot(N.room.seats.map(x => x.bot), b => { N?.conn.send({ type: 'add_bot', bot: b }); snd.play('seat'); }); else if (d.rstart !== undefined) N.conn.send({ type: 'start' });
    else if (d.say) { if (N) N.conn.send({ type: 'say', text: d.say }); else T?.say('me', d.say); $('.talk').hidden = true; } else if (d.act) ACT[d.act]?.(b);
  });
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || modal.open) return; const typing = e.target.matches('input:not([type=range]):not([type=checkbox]):not([type=radio]),textarea');
    if (typing) { if (e.key === 'Enter' && e.target.id === 'bet-number') { e.preventDefault(); T?.send('raise'); e.target.blur(); } return; }
    const k = e.key.toLowerCase(); if (k === 'escape') return void (drawer.hidden = true); if (k === 'm') return ACT.mute(); if (k === 'h') return ACT.ranks();
    if (e.target.matches('input') && k.startsWith('arrow')) return; if (T && !e.repeat || k.startsWith('arrow')) if (T?.key(k)) e.preventDefault();
  });

  // ---- moving between screens
  const go = h => { if (location.hash.slice(1) === h) route(); else location.hash = h; };
  let last = null;
  function route() {
    const h = location.hash.slice(1) || 'home';
    if (N && h.toUpperCase() !== 'ROOM-' + N.code) { exitRoom(true); if (T) endTable(); }
    if (T && !N && h !== 'table') endTable();
    if (T && N) return;
    if (h === 'table') { if (last !== 'table' && last && last !== 'home') { last = h; return; } last = 'home'; return go('play'); }
    last = h; view.onclick = null; if (innerWidth < 1000 || h !== 'home') drawer.hidden = true; document.body.dataset.view = h.split('-')[0];
    if (h.startsWith('room-')) V.join(h.slice(5).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)); else (V[h] && h !== 'join' ? V[h] : V.home)();
    applyPrefs(); scrollTo(0, 0); $('#app').scrollTop = 0; view.scrollTop = 0;
  }
  addEventListener('hashchange', route);
  $('#sea').innerHTML = sea() + Array.from({ length: 14 }, (_, i) => `<i style="left:${(i * 37) % 100}%;--s:${6 + (i * 7) % 16}px;--d:${11 + (i * 5) % 13}s;--w:${-(i * 3.1) % 20}s"></i>`).join('');
  route();
})();
