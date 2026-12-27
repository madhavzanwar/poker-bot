// The poker table: draws seats, cards and chips, and plays every event in order with motion and sound.
(() => {
  const { card, chips, creature, dealer, icon, TINT } = PUF.art, snd = PUF.sound;
  const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const num = n => Math.round(n).toLocaleString('en-US');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // Seat positions in table units from the centre. Index = number of opponents. You always sit at the bottom.
  const WIDE = {
    d: [0, [-38, -23], [0, -27], [-24, -27], [0, -27], [-14, -27], [0, -27], [-14, -27]],
    s: [0, [[0, -27]], [[-49, -14], [49, -14]], [[-54, 0], [24, -27], [54, 0]], [[-54, 4], [-34, -25], [34, -25], [54, 4]], [[-54, 7], [-45, -20], [17, -27], [46, -20], [54, 7]],
      [[-37, 23], [-55, 0], [-34, -25], [34, -25], [55, 0], [37, 23]], [[-37, 23], [-55, 2], [-45, -20], [17, -27], [46, -20], [55, 2], [37, 23]]],
  };
  const TALL = {
    d: [0, [-23, -37], [0, -40], [-14, -40], [0, -40], [-14, -40], [0, -40], [-13, -41]],
    s: [0, [[2, -37]], [[-29, -24], [29, -24]], [[-30, -24], [17, -39], [31, -19]], [[-31, 13], [-29, -24], [29, -24], [31, 13]], [[-31, 13], [-31, -20], [15, -39], [31, -20], [31, 13]],
      [[-31, 17], [-31, -15], [-27, -34], [27, -34], [31, -15], [31, 17]], [[-31, 17], [-31, -14], [-29, -32], [10, -41], [30, -33], [31, -14], [31, 17]]],
  };
  const QUIPS = {
    win: { puffer: ['Got you?', 'Maybe I had it.'], shark: ['Smelled that.', 'Mine.'], crab: ['Told you I had it.'], whale: ['Splash!', 'More! More!'], guppy: ['Oh! I won?'], eel: ['Again! Faster!'], turtle: ['Slow and steady.'] },
    raise: { puffer: ['*puffs up*', 'Feeling brave?'], shark: ['Swim away.'], whale: ['Why not?'], eel: ['Raise! Raise!'] },
    fold: { crab: ['Nope.', 'I’ll wait.'], turtle: ['Not worth it.'] },
  };

  class Table {
    constructor(root, prefs) { this.root = root; this.prefs = prefs; this.queue = Promise.resolve(); this.stats = null; this.logs = []; }
    get k() { return { slow: 1.35, normal: 1, fast: .5 }[this.prefs.speed] || 1; }
    t(ms) { return calm.matches || document.hidden ? 0 : ms * this.k; }

    open(o) {
      Object.assign(this, { o, dead: false, board: [], pot: 0, turn: null, pre: false, hand: null, logs: [], potShown: 0 });
      this.seats = new Map(o.seats.map(s => [s.id, { ...s, bet: 0, folded: false }]));
      const me = this.seats.get(o.me);
      this.stats = { hands: 0, won: 0, vpip: 0, best: 0, inFor: me.stack, curve: [me.stack], start: Date.now(), vol: false };
      this.root.innerHTML = `
      <div class="stage" data-n="${o.seats.length}">
        <div class="tbl"><div class="felt"><div class="stitch"></div><div class="mark">${creature('puffer')}<b>${esc(PUF.config.brand)}</b></div></div><div class="rail"></div></div>
        <div class="spot octospot">${dealer()}</div>
        <div class="spot boardspot"><div class="board">${'<span class="slot"></span>'.repeat(5)}</div></div>
        <div class="spot potspot"><div class="pot" hidden><span class="potpile"></span><b>Pot <span class="potn">0</span></b><i class="sides"></i></div></div>
        ${o.seats.map(s => `<div class="spot bet" data-bet="${s.id}"></div>`).join('')}
        ${o.seats.map(s => this.pod(s)).join('')}
        <div class="spot puck" title="Dealer button" hidden>D</div>
        <div class="spot call" aria-live="polite"></div><div class="fx" aria-hidden="true"></div>
      </div>
      <div class="actions" data-mode="wait">
        <p class="coach" aria-live="polite">Shuffling up</p>
        <button class="act fold" data-do="fold"><b>Fold</b><kbd>F</kbd></button>
        <div class="sizer"><div class="presets">${[['min', 'Min'], ['.5', '½ pot'], ['.75', '¾ pot'], ['1', 'Pot'], ['max', 'All-in']].map(([v, l]) => `<button data-size="${v}">${l}</button>`).join('')}</div>
          <div class="slide"><button data-nudge="-1" aria-label="Smaller bet">−</button><input id="bet-range" type="range" min="0" max="1000" value="0" aria-label="Bet size"><button data-nudge="1" aria-label="Bigger bet">+</button><input id="bet-number" inputmode="numeric" autocomplete="off" aria-label="Bet amount"></div></div>
        <button class="act callb" data-do="call"><b>Check</b><kbd>C</kbd></button>
        <button class="act raise" data-do="raise"><b>Raise</b><kbd>R</kbd></button>
        <label class="pre"><input id="pre-fold" type="checkbox"><span>Check or fold for me</span></label>
        <div class="reveal"></div>
      </div>`;
      this.stage = $('.stage', this.root); this.fx = $('.fx', this.root); this.bar = $('.actions', this.root);
      this.ro?.disconnect(); this.ro = new ResizeObserver(() => this.layout()); this.ro.observe(this.stage); this.layout();
      this.bar.onclick = e => this.click(e); this.bar.oninput = e => this.input(e);
      this.enable(false);
      snd.play('seat');
    }
    // Someone joined or left between hands: redraw the seats, keep the session
    on_seats(e) {
      const { stats, logs, lines, hand, o } = this, i = e.seats.findIndex(s => s.id === o.me); if (i < 0) return;
      this.open({ ...o, seats: [...e.seats.slice(i), ...e.seats.slice(0, i)] }); Object.assign(this, { stats, logs, lines, hand });
      this.coach(e.seats.length < 2 ? 'Waiting for another player' : 'New faces at the table');
    }
    // Draw a hand that is already going on, after joining late or reconnecting
    async resume(h) {
      this.hand = h.hand; this.button = h.button; this.over = false; this.lines = this.logs[0]?.hand === h.hand ? this.logs[0].lines : []; if (this.logs[0]?.hand !== h.hand) this.logs.unshift({ hand: h.hand, lines: this.lines });
      this.board = h.board.slice(); h.board.forEach((c, i) => $$('.slot', this.root)[i].innerHTML = card(c));
      for (const s of this.seats.values()) {
        const x = h.seats[s.id], el = this.el(s.id); if (!x) { this.sit(s.id); continue; }
        Object.assign(s, x); this.stack(s.id); this.showBet(s.id, s.bet); el.classList.toggle('folded', s.folded); if (s.folded) this.tag(s.id, 'Fold', 'fold');
        const c = h.cards[s.id]; if (!s.folded || s.id === this.o.me) $('.hole', el).innerHTML = [0, 1].map(k => `<span class="tilt ${'ab'[k]}">${card(c?.[k] || null, { up: !!c })}</span>`).join('');
        if (h.open.includes(s.id)) el.classList.add('shown');
      }
      this.setPot(h.pot, true); this.puck(false); if (h.hint) this.on_hint(h.hint);
      this.coach(h.seats[this.o.me] ? 'Welcome back' : 'You’re in from the next hand'); if (h.turn) await this.on_turn(h.turn);
    }
    sit(id) { const s = this.seats.get(id); s.out = s.folded = true; this.el(id).classList.add('folded'); this.stack(id); this.tag(id, s.stack ? 'Next hand' : 'Out of chips', 'fold'); }
    on_void(e) {
      this.setTurn(null); this.enable(false); for (const s of this.seats.values()) { s.stack = e.stacks[s.id]; s.bet = 0; this.stack(s.id); this.showBet(s.id, 0); $('.hole', this.el(s.id)).innerHTML = ''; this.tag(s.id, ''); }
      $$('.slot', this.root).forEach(x => x.innerHTML = ''); this.setPot(0, true); this.coach('That hand was cancelled. Everyone has their chips back.'); this.note(null, 'Cancelled', []);
    }
    on_sitout() { this.asleep = true; this.enable(false); }
    back() { this.asleep = false; this.conn?.send({ type: 'back' }); this.enable(false); this.coach('Welcome back. You’re in from the next hand.'); }
    close() { this.dead = true; this.ro?.disconnect(); clearInterval(this.clock); this.conn?.close(); this.conn = null; }

    pod(s) {
      const me = s.id === this.o.me;
      return `<div class="spot seat ${me ? 'me' : ''}" data-seat="${s.id}"><div class="portrait" style="--tint:${TINT[s.bot || s.avatar]}">${creature(s.bot || s.avatar)}</div>
        <div class="hole"></div><div class="plate"><span class="who"><b>${esc(s.name)}</b><span class="stack">${num(s.stack)}</span></span>${me ? '<span class="hint" hidden></span>' : ''}<i class="time"></i></div><span class="did" hidden></span><span class="odds" hidden></span><span class="say" hidden></span></div>`;
    }
    el(id) { return $(`[data-seat="${id}"]`, this.root); }
    betEl(id) { return $(`[data-bet="${id}"]`, this.root); }

    layout() {
      const w = this.stage.clientWidth, h = this.stage.clientHeight; if (!w || !h) return;
      const wide = w / h > 1.02, u = wide ? Math.min(w / 136, h / 79) : Math.min(w / 79, h / 105), P = wide ? WIDE : TALL, n = this.o.seats.length - 1;
      this.stage.dataset.layout = wide ? 'wide' : 'tall'; this.stage.style.setProperty('--u', u + 'px'); this.u = u;
      const put = (el, x, y) => { el.style.left = `calc(50% + ${(x * u).toFixed(1)}px)`; el.style.top = `calc(50% + ${(y * u).toFixed(1)}px)`; };
      put($('.octospot', this.root), ...P.d[n]);
      put($('.boardspot', this.root), 0, wide ? -1.5 : -4); put($('.potspot', this.root), 0, wide ? -11.6 : -15); put($('.call', this.root), 0, wide ? 8.6 : 7);
      this.at = {};
      this.o.seats.forEach((s, i) => {
        const [x, y] = i ? P.s[n][i - 1] : [0, wide ? 28 : 37.2];
        put(this.el(s.id), x, y); this.el(s.id).dataset.side = x > 20 ? 'r' : x < -20 ? 'l' : '';
        let bx = wide ? x * .64 : x * .5, by = wide ? y * .6 : y * .62;
        if (!i) [bx, by] = wide ? [15, 13] : [0, 14];
        else if (!wide && by > -17 && by < 7) by = by < -5 ? -15 : 9;
        else if (wide && Math.abs(x) < 20) { bx = x * .9 + (x ? 6 : 15); by = -12; }
        else if (wide && Math.abs(bx) < 26 && by < 0) by = -11;
        put(this.betEl(s.id), bx, by);
        this.at[s.id] = { x, y };
      });
      this.puck(false);
    }
    puck(move = true) {
      const p = $('.puck', this.root), a = this.at?.[this.button]; if (!a) return;
      const wide = this.stage.dataset.layout === 'wide', u = this.u, me = this.button === this.o.me;
      const x = me ? (wide ? -14 : -19) : a.x * (wide ? .78 : .62) + (Math.abs(a.x) < 20 ? (wide ? -13 : -9) : 0), y = me ? (wide ? 17 : 24) : a.y * (wide ? .6 : .72) + (Math.abs(a.x) < 20 ? -3 : a.y < 0 ? 5 : -7);
      p.style.transitionDuration = move ? '' : '0s'; p.hidden = false;
      p.style.left = `calc(50% + ${x * u}px)`; p.style.top = `calc(50% + ${y * u}px)`;
    }

    // ---- motion helpers
    mid(el) { const r = el.getBoundingClientRect(), f = this.stage.getBoundingClientRect(); return { x: r.left - f.left + r.width / 2, y: r.top - f.top + r.height / 2 }; }
    pan(id) { return (this.at?.[id]?.x || 0) / 60; }
    from(el, src, ms, extra = {}) {                                    // slide an element in from another spot
      if (!this.t(ms)) return; const a = this.mid(src), b = this.mid(el);
      el.animate([{ transform: `translate(${a.x - b.x}px,${a.y - b.y}px) rotate(${extra.spin || 0}deg) scale(${extra.scale || .7})`, opacity: extra.fade ?? 1 }, { transform: 'none', opacity: 1 }], { duration: this.t(ms), delay: extra.delay || 0, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'backwards' });
    }
    fly(n, src, dst, ms = 420) {
      if (!this.t(ms)) return; const a = this.mid(src), b = this.mid(dst), e = document.createElement('div');
      e.className = 'flier'; e.innerHTML = chips(n); e.style.left = a.x + 'px'; e.style.top = a.y + 'px'; this.fx.append(e);
      const lift = -Math.min(60, Math.hypot(a.x - b.x, a.y - b.y) * .18);
      e.animate([{ transform: 'translate(-50%,-50%)' }, { transform: `translate(calc(-50% + ${(b.x - a.x) / 2}px),calc(-50% + ${(b.y - a.y) / 2 + lift}px)) scale(1.12)` }, { transform: `translate(calc(-50% + ${b.x - a.x}px),calc(-50% + ${b.y - a.y}px))` }], { duration: this.t(ms), easing: 'cubic-bezier(.35,.1,.3,1)', fill: 'forwards' });
      setTimeout(() => e.remove(), this.t(ms));
    }
    deal(right) { const a = $(right ? '.octo .r' : '.octo .l', this.root); if (this.t(1)) a?.animate([{ transform: 'none' }, { transform: `rotate(${right ? 9 : -9}deg) translateY(7px)` }, { transform: 'none' }], { duration: 230 }); }
    look(id) {                                                          // the dealer watches whoever is acting
      const a = this.at?.[id], d = this.mid($('.octospot', this.root)); if (!a) return; const b = this.mid(this.el(id)), g = Math.atan2(b.y - d.y, b.x - d.x);
      $('.octo', this.root).style.setProperty('--ex', Math.cos(g) * 5 + 'px'); $('.octo', this.root).style.setProperty('--ey', Math.sin(g) * 4 + 'px');
    }

    // ---- event queue
    push(e) { const p = this.queue.then(() => this.dead ? 0 : this.on(e)); this.queue = p.catch(err => console.error(e.type, err)); return this.queue; }
    async on(e) { const f = this['on_' + e.type]; if (f) await f.call(this, e); }

    async on_hand_start(e) {
      this.hand = e.hand; this.board = []; this.button = e.button; this.stats.vol = false; this.over = false; this.lines = [];
      this.logs.unshift({ hand: e.hand, lines: this.lines }); this.logs.length = Math.min(this.logs.length, 40);
      $$('.slot', this.root).forEach(s => s.innerHTML = ''); $('.call', this.root).innerHTML = ''; this.setPot(0, true);
      for (const s of this.seats.values()) {
        Object.assign(s, { bet: 0, folded: false, out: false, stack: e.stacks[s.id] }); const el = this.el(s.id);
        el.classList.remove('folded', 'turn', 'winner', 'dim', 'shown', 'showed'); $('.hole', el).innerHTML = ''; this.stack(s.id); this.tag(s.id, ''); $('.odds', el).hidden = true; this.puff(s.id, 0); this.showBet(s.id, 0);
      }
      const h = $('.hint', this.root); h.hidden = true; for (const id of e.out || []) if (this.seats.has(id)) this.sit(id);
      this.puck(); this.coach(this.seats.get(this.o.me).out ? 'You’re sitting this one out' : `Hand ${e.hand}`); await wait(this.t(260));
    }
    async on_blind(e) { this.money(e); this.fly(e.amount, this.el(e.seat), this.betEl(e.seat), 260); snd.play('chip', this.pan(e.seat)); await wait(this.t(170)); this.showBet(e.seat, e.bet); this.note(e.seat, `posts the ${e.kind}, ${num(e.amount)}`); }

    async on_deal(e) {
      const src = $('.octospot', this.root), step = this.t(95); let i = 0;
      for (const id of e.order) $('.hole', this.el(id)).innerHTML = `<span class="tilt a">${card(e.cards[id]?.[0] || null, { up: false })}</span><span class="tilt b">${card(e.cards[id]?.[1] || null, { up: false })}</span>`;
      for (let r = 0; r < 2; r++) for (const id of e.order) {
        const c = $$('.card', this.el(id))[r]; this.from(c, src, 330, { spin: 200, delay: i * step, fade: 0 });
        if (step) { snd.play('deal', this.pan(id), i * step / 1000); if (i % 2 === 0) setTimeout(() => this.deal(this.pan(id) > 0), i * step); } i++;
      }
      await wait(i * step + this.t(300));
      for (const id in e.cards) for (const c of $$('.card', this.el(id))) { this.flip(c); snd.play('flip', this.pan(id)); await wait(this.t(110)); }
    }
    flip(c) { c.classList.add('up'); const n = c.dataset.c; if (n) c.setAttribute('aria-label', `${n[0] === 'T' ? '10' : n[0]} of ${{ s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' }[n[1]]}`); }

    on_hint(e) { const h = $('.hint', this.root); h.textContent = e.name; h.hidden = false; this.rank = e.cat; this.preflop = !this.board.length; this.onHint?.(this.preflop && e.cat === 0 ? null : e.cat); }

    async on_street(e) {
      this.coach(e.street[0].toUpperCase() + e.street.slice(1)); this.note(null, `${e.street[0].toUpperCase() + e.street.slice(1)}`, e.cards);
      const slots = $$('.slot', this.root), src = $('.octospot', this.root); this.look(this.o.me);
      for (const c of e.cards) {
        const s = slots[this.board.length]; this.board.push(c); s.innerHTML = card(c, { up: false }); const el = s.firstChild;
        this.deal(this.board.length % 2); this.from(el, src, 300, { spin: 25 }); snd.play('board', (this.board.length - 3) * .12); await wait(this.t(190)); this.flip(el); await wait(this.t(150));
      }
      await wait(this.t(180));
    }

    async on_turn(e) {
      this.setTurn(e.seat); this.look(e.seat);
      if (e.seat !== this.o.me) { this.coach(`${this.seats.get(e.seat).name} is thinking`); this.time(e.time, e.seat); return; }
      this.turn = e; this.time(e.time);
      if (this.pre) { this.pre = false; $('#pre-fold', this.root).checked = false; return this.send(e.canCheck ? 'check' : 'fold'); }
      snd.play('turn'); this.enable(true);
    }
    async on_action(e) {
      const s = this.seats.get(e.seat), was = s.bet, me = e.seat === this.o.me; this.money(e); this.setTurn(null);
      const text = { fold: 'Fold', check: 'Check', call: `Call ${num(e.bet - was)}`, bet: `Bet ${num(e.bet)}`, raise: `Raise to ${num(e.bet)}` }[e.action];
      this.tag(e.seat, e.allin ? 'All-in' : text, e.allin ? 'allin' : e.action); this.note(e.seat, { fold: 'folds', check: 'checks', call: `calls ${num(e.bet - was)}`, bet: `bets ${num(e.bet)}`, raise: `raises to ${num(e.bet)}` }[e.action] + (e.allin ? ', all-in' : '') + (e.timeout ? ' (out of time)' : ''));
      if (me && !this.board.length && ['call', 'bet', 'raise'].includes(e.action)) this.stats.vol = true;
      const pan = this.pan(e.seat);
      if (e.action === 'fold') {
        s.folded = true; const el = this.el(e.seat); el.classList.add('folded'); snd.play('fold', pan); this.puff(e.seat, 0);
        if (!me) for (const c of $$('.card', el)) { const a = this.mid(c), b = this.mid($('.octospot', this.root)); if (this.t(1)) c.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${(b.x - a.x) * .7}px,${(b.y - a.y) * .7 + 20}px) rotate(160deg) scale(.6)`, opacity: 0 }], { duration: this.t(330), easing: 'ease-in', fill: 'forwards' }); }
        await wait(this.t(330)); if (!me) $('.hole', el).innerHTML = ''; else { $('.hint', el).hidden = true; this.coach('You folded. Watching the rest.'); }
      } else if (e.action === 'check') { snd.play('check', pan); const p = $('.plate', this.el(e.seat)); if (this.t(1)) p.animate([{ transform: 'none' }, { transform: 'translateY(4px)' }, { transform: 'none' }, { transform: 'translateY(4px)' }, { transform: 'none' }], { duration: 260 }); await wait(this.t(300)); }
      else {
        this.fly(e.bet - was, this.el(e.seat), this.betEl(e.seat), 340);
        snd.play(e.allin ? 'allin' : { call: 'chip', bet: 'bet', raise: 'raise' }[e.action], pan);
        if (e.action !== 'call') { this.puff(e.seat, Math.min(1, (e.bet - was) / Math.max(1, e.pot - (e.bet - was)) * .8 + .15)); if (s.bot === 'puffer') snd.play('puff', pan, .08); }
        await wait(this.t(300)); this.showBet(e.seat, e.bet); this.setPot(e.pot);
        if (e.allin) this.shake(); await wait(this.t(e.allin ? 520 : 170));
      }
      const q = QUIPS[e.action === 'bet' ? 'raise' : e.action]?.[s.bot]; if (q && Math.random() < .16) this.say(e.seat, q[Math.floor(Math.random() * q.length)]);
    }
    async on_refund(e) { this.money(e); this.fly(e.amount, this.betEl(e.seat), this.el(e.seat), 320); this.showBet(e.seat, e.bet); snd.play('chip', this.pan(e.seat)); this.note(e.seat, `gets ${num(e.amount)} back, uncalled`); await wait(this.t(260)); }
    async on_collect(e) {
      let any = false; for (const s of this.seats.values()) { if (s.bet) { any = true; this.fly(s.bet, this.betEl(s.id), $('.potspot', this.root), 380); } s.bet = 0; this.showBet(s.id, 0); if (!s.folded) this.tag(s.id, ''); }
      if (any) { snd.play('collect'); await wait(this.t(340)); }
      this.setPot(e.pot, true); $('.sides', this.root).textContent = e.pots.length > 1 ? e.pots.map((p, i) => `${i ? 'Side' : 'Main'} ${num(p)}`).join(' · ') : '';
      await wait(this.t(120));
    }
    async show(hands, gap = 260) {
      for (const h of hands) {
        const el = this.el(h.seat), hole = $('.hole', el); if (el.classList.contains('shown')) continue; el.classList.add('shown');
        if (h.seat !== this.o.me) { hole.innerHTML = `<span class="tilt a">${card(h.cards[0], { up: false })}</span><span class="tilt b">${card(h.cards[1], { up: false })}</span>`; await wait(this.t(60)); $$('.card', hole).forEach(c => this.flip(c)); snd.play('flip', this.pan(h.seat)); }
        await wait(this.t(gap));
      }
    }
    async on_reveal(e) { this.coach('All-in. Cards on their backs.'); await this.show(e.hands); }
    on_odds(e) { for (const id in e.odds) { const o = $('.odds', this.el(id)); o.textContent = e.odds[id] + '%'; o.hidden = false; o.classList.toggle('hot', e.odds[id] >= 50); } }
    async on_showdown(e) {
      this.setTurn(null); this.coach('Showdown'); await this.show(e.hands);
      for (const h of e.hands) { this.tag(h.seat, h.name.split(',')[0], 'made'); $('.odds', this.el(h.seat)).hidden = true; this.note(h.seat, `shows`, h.cards, h.name); }
      await wait(this.t(500));
    }
    async on_win(e) {
      const me = this.o.me; let mine = 0; this.setTurn(null); this.over = true;
      const got = {}; for (const p of e.pots) for (const w of p.winners) got[w.seat] = (got[w.seat] || 0) + w.amount;
      const main = e.pots[0], ids = Object.keys(got), names = ids.map(i => i === me ? 'You' : this.seats.get(i).name);
      if (main.best) {
        const best = new Set(main.best); this.root.classList.add('showing');
        for (const c of [...$$('.board .card', this.root), ...$$('.seat .card.up', this.root)]) { const own = c.closest('.seat')?.dataset.seat, on = best.has(c.dataset.c) && (!own || main.winners.some(w => w.seat === own)); c.classList.toggle('glow', on); c.classList.toggle('dull', !on); }
      }
      const sum = Object.values(got).reduce((a, b) => a + b, 0), verb = ids.length > 1 ? 'split' : names[0] === 'You' ? 'win' : 'wins';
      $('.call', this.root).innerHTML = `<b>${esc(names.join(' and '))} ${verb} ${num(sum)}</b>${main.name ? `<span>${esc(main.name)}</span>` : '<span>Everyone else folded</span>'}`;
      for (const id of ids) { this.el(id).classList.add('winner'); this.fly(got[id], $('.potspot', this.root), this.el(id), 620); if (id === me) mine = got[id]; }
      const big = mine >= this.o.bb * 20; snd.play(mine ? (big ? 'bigwin' : 'win') : 'collect');
      if (!mine && this.seats.get(me) && !this.seats.get(me).folded) snd.play('lose', 0, .25);
      if (mine) this.bubbles(big ? 46 : 20);
      await wait(this.t(620)); this.setPot(0, true); $('.sides', this.root).textContent = '';
      for (const s of this.seats.values()) { s.stack = e.stacks[s.id]; this.stack(s.id); this.puff(s.id, 0); }
      for (const id of ids) this.note(id, `${id === me ? 'win' : 'wins'} ${num(got[id])}${main.name && main.winners.some(w => w.seat === id) ? ` with ${main.name}` : ''}`, null, null, true);
      const q = ids.length === 1 && QUIPS.win[this.seats.get(ids[0]).bot]; if (q && Math.random() < .4) this.say(ids[0], q[Math.floor(Math.random() * q.length)]);
      const st = this.stats; if (this.seats.get(me).out) return void await wait(this.t(main.best ? 1500 : 900)); st.hands++; if (mine) { st.won++; st.best = Math.max(st.best, mine); } if (st.vol) st.vpip++;
      await wait(this.t(main.best ? 1500 : 900));
    }
    async on_peek(e) { await this.show(e.hands, 200); for (const h of e.hands) { this.tag(h.seat, h.cat ? h.name.split(',')[0] : 'Had nothing', h.cat ? 'made' : 'bluff'); this.note(h.seat, 'had', h.cards, h.name); } await wait(Math.max(700, this.t(1300))); }
    // The hand is over and nobody saw your cards: offer to show them
    on_may_show(e) {
      if (!this.prefs.askShow) return void this.conn?.send({ type: 'show', cards: [] });
      const name = c => `${c[0] === 'T' ? '10' : c[0]} of ${{ s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' }[c[1]]}`;
      $('.reveal', this.bar).innerHTML = `<div class="one">${e.cards.map((c, i) => `<button data-show="${i}" aria-label="Show only the ${name(c)}">${card(c)}</button>`).join('')}<span><b>Show your hand?</b><small>Tap one card, or show both</small></span></div>
        <button class="act callb" data-show="0,1"><b>Show both</b><kbd>S</kbd></button><button class="act next" data-show=""><b>Next hand</b><kbd>N</kbd></button><i class="left"></i>`;
      this.bar.dataset.mode = 'show'; this.coach('Only you can see these. Show a bluff, or keep them guessing.');
      this.count = $('.left', this.bar).animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: e.ms, fill: 'forwards' });
    }
    reveal(list) { if (this.bar.dataset.mode !== 'show' || this.asleep) return; this.enable(false); this.coach('Next hand coming up'); this.conn?.send({ type: 'show', cards: list }); }
    async on_show(e) {
      const s = this.seats.get(e.seat), el = this.el(e.seat), me = e.seat === this.o.me, both = e.cards.every(Boolean); this.enable(false);
      if (!me) $('.hole', el).innerHTML = e.cards.map((c, i) => `<span class="tilt ${'ab'[i]}">${card(c, { up: false })}</span>`).join('');
      el.classList.add('showed'); if (!me) el.classList.add('shown');
      $$('.card', el).forEach((c, i) => { c.classList.remove('glow'); c.classList.toggle('dull', !e.cards[i] && me); if (!e.cards[i]) return; this.flip(c); c.classList.add('offer'); snd.play('flip', this.pan(e.seat), i * .12); });
      const bluff = e.won && both && !e.cat; this.tag(e.seat, bluff ? 'Bluff!' : both ? e.name.split(',')[0] : 'Shows one', bluff ? 'bluff' : 'made');
      this.coach(bluff ? 'You showed a bluff. They’ll remember that.' : both ? `You showed ${e.name}.` : 'One card shown. Let them wonder about the other.');
      this.note(e.seat, 'shows', e.cards.filter(Boolean), both ? e.name : 'kept the other hidden');
      const bots = [...this.seats.values()].filter(x => x.bot && x.id !== e.seat), q = bluff ? ['Nothing?!', 'I knew it!', 'You got me.', 'Sneaky.'] : !both ? ['And the other one?', 'Hmm…', 'Very mysterious.'] : e.won ? ['Good fold, then.', 'Glad I left.', 'Fair enough.'] : ['Good fold.', 'I’d have paid you.', 'Close one.'];
      if (bots.length) setTimeout(() => this.dead || this.say(bots[Math.floor(Math.random() * bots.length)].id, q[Math.floor(Math.random() * q.length)]), this.t(450));
      await wait(Math.max(1100, this.t(2100)));
    }
    on_hand_end(e) { this.enable(false); this.root.classList.remove('showing'); if (!this.seats.get(this.o.me).out) this.stats.curve.push(e.stacks[this.o.me]); this.onHand?.(); }
    async on_rebuy(e) { const s = this.seats.get(e.seat); s.stack = e.stack; this.stack(e.seat); if (e.seat === this.o.me) this.stats.inFor += e.stack; snd.play('seat', this.pan(e.seat)); if (this.lines) this.note(e.seat, `${e.seat === this.o.me ? 'buy' : 'buys'} back in for ${num(e.stack)}`); if (s.bot) this.say(e.seat, 'Buying back in'); await wait(this.t(300)); }
    on_busted(e) { this.coach('Out of chips'); this.onBust?.(e); }
    on_offline() { this.enable(false); this.coach('Connection lost. Getting you back in…'); }

    // ---- drawing bits
    money(e) { const s = this.seats.get(e.seat); s.stack = e.stack; s.bet = e.bet; this.stack(e.seat); if (e.pot != null && e.type === 'blind') this.setPot(e.pot); }
    stack(id) { const s = this.seats.get(id); $('.stack', this.el(id)).textContent = s.stack ? num(s.stack) : s.out ? '0' : 'All-in'; }
    showBet(id, n) { this.betEl(id).innerHTML = n ? `${chips(n)}<b>${num(n)}</b>` : ''; }
    setPot(n, pile) { const p = $('.pot', this.root); p.hidden = !n; $('.potn', p).textContent = num(n); if (pile) $('.potpile', p).innerHTML = n ? chips(n, 7) : ''; this.pot = n; }
    tag(id, text, kind = '') { const d = $('.did', this.el(id)); d.textContent = text; d.className = 'did ' + kind; d.hidden = !text; }
    puff(id, a) { const el = this.el(id), was = +el.dataset.puff || 0; el.dataset.puff = a; el.style.setProperty('--puff', 1 + a * .55); if (was && !a && this.seats.get(id).bot === 'puffer' && this.over !== undefined && !this.over) snd.play('deflate', this.pan(id)); }
    say(id, text) { const b = $('.say', this.el(id)); b.textContent = text; b.hidden = false; snd.play('say', this.pan(id)); clearTimeout(b.t); b.t = setTimeout(() => b.hidden = true, 2600); }
    shake() { if (this.t(1)) $('.tbl', this.root).animate([{ translate: '0 0' }, { translate: '-5px 3px' }, { translate: '4px -3px' }, { translate: '-2px 2px' }, { translate: '0 0' }], { duration: 340 }); }
    bubbles(n) {
      if (!this.t(1)) return; const a = this.mid(this.el(this.o.me));
      for (let i = 0; i < n; i++) { const b = document.createElement('i'); b.className = 'bub'; const r = 8 + Math.random() * 24, x = a.x + (Math.random() - .5) * this.u * 60; b.style.cssText = `width:${r}px;height:${r}px;left:${x}px;top:${a.y}px`; this.fx.append(b); const d = 1300 + Math.random() * 1500; b.animate([{ transform: 'translateY(0) scale(.3)', opacity: 0 }, { opacity: 1, offset: .15 }, { transform: `translate(${(Math.random() - .5) * 90}px,${-a.y * (.5 + Math.random() * .5)}px) scale(1)`, opacity: 0 }], { duration: d, delay: Math.random() * 450, easing: 'ease-out', fill: 'both' }); setTimeout(() => b.remove(), d + 500); }
    }
    coach(t) { $('.coach', this.root).textContent = t; }
    note(id, text, cards, extra, strong) { this.lines?.push({ who: id ? (id === this.o.me ? 'You' : this.seats.get(id).name) : null, text: id === this.o.me ? text.replace(/^(\w+?)(es|s)\b/, (m, a, b) => ({ posts: 'post', folds: 'fold', checks: 'check', calls: 'call', bets: 'bet', raises: 'raise', shows: 'show', gets: 'get', buys: 'buy' }[m] || m)) : text, cards, extra, strong }); this.onLog?.(); }

    // ---- your turn
    setTurn(id) { $$('.seat', this.root).forEach(s => s.classList.toggle('turn', s.dataset.seat === id)); if (!id) this.time(0); }
    time(ms, id = this.o.me) {
      clearInterval(this.clock); $$('.time', this.root).forEach(b => { b.style.width = '0'; b.className = 'time'; }); if (!ms) return; const bar = $('.time', this.el(id)), mine = id === this.o.me;
      let left = ms, prev = performance.now(), beep = 6;
      this.clock = setInterval(() => { const n = performance.now(); if (!this.paused) left -= n - prev; prev = n; bar.style.width = Math.max(0, left / ms * 100) + '%'; bar.className = 'time' + (left < 5000 ? ' low' : ''); if (mine && left < 5000 && Math.ceil(left / 1000) < beep && left > 0) { beep = Math.ceil(left / 1000); snd.play('tick'); } }, 100);
    }
    enable(on) {
      if (!on && this.asleep) {
        $('.reveal', this.bar).innerHTML = '<div class="one"><span><b>You’re sitting out</b><small>You ran out of time twice, so the table plays on without you</small></span></div><button class="act callb" data-back><b>I’m back</b></button>';
        this.bar.dataset.mode = 'show'; return;
      }
      this.bar.dataset.mode = on ? 'act' : 'wait'; $$('.act,.sizer button,.sizer input', this.bar).forEach(b => b.disabled = !on); this.sure = false;
      $('.fold b', this.bar).textContent = 'Fold'; if (!on) return;
      const e = this.turn; $('.callb b', this.bar).textContent = e.canCheck ? 'Check' : `${e.toCall >= e.stack ? 'All-in' : 'Call'} ${num(e.toCall)}`;
      $$('.raise,.sizer button,.sizer input', this.bar).forEach(b => b.disabled = !e.canRaise); this.size(e.minTo);
      if (this.prefs.coach) this.coach(e.canCheck ? 'Checking is free. Bet if you want to build the pot or try a bluff.' : `Call ${num(e.toCall)} to win ${num(e.pot)}. That pays off if you win more than ${Math.ceil(100 * e.toCall / (e.pot + e.toCall))}% of the time.`);
      else this.coach('Your turn');
    }
    size(v, fromSlider) {
      const e = this.turn; if (!e?.canRaise) { $('.raise b', this.bar).textContent = 'Raise'; return; }
      const step = this.o.sb; v = Math.round(v / step) * step; this.to = v = Math.max(e.minTo, Math.min(e.maxTo, v));
      const span = e.maxTo - e.minTo; if (!fromSlider) $('#bet-range', this.bar).value = span ? Math.round(1000 * Math.sqrt((v - e.minTo) / span)) : 1000;
      $('#bet-range', this.bar).style.setProperty('--f', $('#bet-range', this.bar).value / 10 + '%');
      const n = $('#bet-number', this.bar); if (document.activeElement !== n) n.value = num(v);
      $('.raise b', this.bar).textContent = v >= e.maxTo ? `All-in ${num(v)}` : `${e.currentBet ? 'Raise to' : 'Bet'} ${num(v)}`;
      $('.raise', this.bar).classList.toggle('max', v >= e.maxTo);
    }
    preset(p) { const e = this.turn; if (!e?.canRaise) return; this.size(p === 'min' ? e.minTo : p === 'max' ? e.maxTo : e.bet + e.toCall + p * (e.pot + e.toCall)); snd.play('click'); }
    send(action) {
      const e = this.turn; if (!e) return;
      if (action === 'call' && e.canCheck) action = 'check';
      if (action === 'raise' && !e.canRaise) return;
      if (action === 'fold' && e.canCheck && !this.sure && this.bar.dataset.mode === 'act') { this.sure = true; $('.fold b', this.bar).textContent = 'Fold anyway?'; this.coach('You can check for free instead.'); return; }
      this.turn = null; this.enable(false); this.time(0); this.conn?.send({ type: 'action', action, to: action === 'raise' ? this.to : undefined });
    }
    click(e) {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.back !== undefined) return this.back();
      if (b.dataset.show !== undefined) return this.reveal(b.dataset.show ? b.dataset.show.split(',').map(Number) : []);
      if (b.dataset.do) this.send(b.dataset.do); if (b.dataset.size) this.preset(b.dataset.size); if (b.dataset.nudge) this.size(this.to + b.dataset.nudge * this.o.bb);
    }
    input(e) {
      if (e.target.id === 'bet-range') { const t = this.turn; if (t) this.size(t.minTo + (t.maxTo - t.minTo) * (e.target.value / 1000) ** 2, true); }
      if (e.target.id === 'bet-number') { const v = parseInt(e.target.value.replace(/\D/g, ''), 10); if (v) this.size(v); }
      if (e.target.id === 'pre-fold') this.pre = e.target.checked;
    }
    key(k) { if (this.bar.dataset.mode === 'show') { if (k === 's') this.reveal([0, 1]); else if (k === 'n') this.reveal([]); else return false; return true; } if (k === 'f') this.send('fold'); else if (k === 'c') this.send('call'); else if (k === 'r') this.send('raise'); else if (k === 'arrowup') this.turn && this.size(this.to + this.o.bb); else if (k === 'arrowdown') this.turn && this.size(this.to - this.o.bb); else if ('12345'.includes(k)) this.preset(['min', .5, .75, 1, 'max'][k - 1]); else return false; return true; }
  }
  PUF.Table = Table; PUF.util = { $, $$, esc, num, wait };
})();
