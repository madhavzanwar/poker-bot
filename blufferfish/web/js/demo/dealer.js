// DEMO ONLY. A local, single-browser dealer for No-Limit Hold'em.
// Your real server replaces this file: keep the same events and the interface keeps working. See README.md.
(() => {
  const STREETS = ['preflop', 'flop', 'turn', 'river'];
  const wait = ms => new Promise(r => setTimeout(r, ms));

  class DemoDealer {
    // opts: { seats:[{id,name,avatar,bot?,stack}], me, sb, bb, buyIn, timer, showBots, speed, send }
    constructor(opts) {
      Object.assign(this, { speed: 1, timer: 0, showBots: true }, opts);
      this.seats = opts.seats.map(s => ({ ...s, away: false }));
      this.button = Math.floor(Math.random() * this.seats.length);
      this.handNo = 0; this.running = false; this.paused = false;
    }
    emit(e) { return this.send(e); }                       // resolves when the interface has finished drawing it
    async sleep(ms) {
      let left = ms / this.speed;
      while (left > 0 && this.running) { const t = Math.min(60, left); await wait(t); if (!this.paused) left -= t; }
    }
    stop() { this.running = false; this._answer?.({ action: 'fold' }); this._rebuy?.(false); this._show?.([]); this._wake?.(); }
    pause(on) { this.paused = on; }

    // Messages from the interface
    receive(m) {
      if (m.type === 'action') this._answer?.(m);
      if (m.type === 'rebuy') this._rebuy?.(true);
      if (m.type === 'show') this._show?.(m.cards || []);              // which of your two cards to show: [], [0], [1] or [0, 1]
      if (m.type === 'pause') this.pause(m.on);
      if (m.type === 'speed') this.speed = m.value;
      if (m.type === 'showBots') this.showBots = m.on;
    }

    async run() {
      this.running = true;
      while (this.running) {
        for (const s of this.seats) if (s.stack <= 0) {
          if (s.bot) { s.stack = this.buyIn; await this.emit({ type: 'rebuy', seat: s.id, stack: s.stack }); }
          else {
            await this.emit({ type: 'busted', seat: s.id, buyIn: this.buyIn });
            const again = await new Promise(r => this._rebuy = r); this._rebuy = null;
            if (!again || !this.running) return;
            s.stack = this.buyIn; await this.emit({ type: 'rebuy', seat: s.id, stack: s.stack });
          }
        }
        await this.hand();
        if (this.running) await this.sleep(1500);
      }
    }

    next(i) { return (i + 1) % this.seats.length; }
    live() { return this.seats.filter(s => !s.folded); }
    pot() { return this.seats.reduce((n, s) => n + s.total, 0); }

    put(s, n) { n = Math.min(n, s.stack); s.stack -= n; s.bet += n; s.total += n; if (!s.stack) s.allin = true; return n; }

    async hand() {
      this.handNo++;
      this.button = this.next(this.button);
      this.board = []; this.deck = PUF.bot.shuffle(PUF.bot.deck());
      for (const s of this.seats) Object.assign(s, { bet: 0, total: 0, folded: false, allin: false, acted: false, level: 0, cards: [], shown: false });
      const N = this.seats.length;
      const sb = N === 2 ? this.button : this.next(this.button), bb = this.next(sb);   // heads-up: the button is the small blind
      await this.emit({ type: 'hand_start', hand: this.handNo, button: this.seats[this.button].id, sb: this.sb, bb: this.bb, stacks: this.stacks() });
      for (const [i, amt, kind] of [[sb, this.sb, 'small blind'], [bb, this.bb, 'big blind']]) {
        const s = this.seats[i], n = this.put(s, amt);
        await this.emit({ type: 'blind', seat: s.id, kind, amount: n, bet: s.bet, stack: s.stack, pot: this.pot() });
      }
      const order = []; for (let k = 0, i = this.next(this.button); k < N; k++, i = this.next(i)) order.push(this.seats[i]);
      for (let r = 0; r < 2; r++) for (const s of order) s.cards.push(this.deck.pop());
      const me = this.seats.find(s => s.id === this.me);
      await this.emit({ type: 'deal', order: order.map(s => s.id), cards: me ? { [me.id]: me.cards } : {} });
      await this.hint();

      this.currentBet = this.bb; this.minRaise = this.bb;
      let first = N === 2 ? sb : this.next(bb);
      for (let st = 0; st < 4 && this.running; st++) {
        if (st > 0) {
          const cards = [0, 3, 1, 1][st]; this.deck.pop();                              // burn one
          const fresh = this.deck.splice(-cards).reverse(); this.board.push(...fresh);
          for (const s of this.seats) Object.assign(s, { bet: 0, acted: false, level: 0 });
          this.currentBet = 0; this.minRaise = this.bb;
          await this.emit({ type: 'street', street: STREETS[st], cards: fresh, board: this.board.slice(), pot: this.pot() });
          await this.hint();
          if (this.runout) await this.odds();
          first = this.next(this.button);
        }
        await this.betting(first, STREETS[st]);
        if (!this.running) return;
        await this.settleBets();
        if (this.live().length === 1) break;
        const canAct = this.live().filter(s => !s.allin).length;
        if (canAct <= 1 && st < 3 && !this.runout) {                                    // nobody left to bet: turn the cards over
          this.runout = true;
          await this.emit({ type: 'reveal', hands: this.live().map(s => ({ seat: s.id, cards: s.cards })), reason: 'allin' });
          for (const s of this.live()) s.shown = true;
          await this.odds(); await this.sleep(700);
        }
        if (this.runout) await this.sleep(700);
      }
      if (!this.running) return;
      await this.finish(); this.runout = false;
    }

    stacks() { return Object.fromEntries(this.seats.map(s => [s.id, s.stack])); }
    async hint() {
      const me = this.seats.find(s => s.id === this.me);
      if (me && !me.folded) await this.emit({ type: 'hint', seat: me.id, ...PUF.eval.hint(me.cards, this.board) });
    }
    async odds() {
      const ls = this.live(), used = new Set([...this.board, ...ls.flatMap(s => s.cards)]);
      const left = PUF.bot.deck().filter(c => !used.has(c)), need = 5 - this.board.length, win = ls.map(() => 0);
      const tally = extra => {
        const sc = ls.map(s => PUF.eval.best([...s.cards, ...this.board, ...extra]).score), top = Math.max(...sc), k = sc.filter(x => x === top).length;
        sc.forEach((x, i) => { if (x === top) win[i] += 1 / k; });
      };
      let runs = 0;
      if (need === 0) { tally([]); runs = 1; }
      else if (need === 1) for (const c of left) { tally([c]); runs++; }
      else if (need === 2) for (let i = 0; i < left.length; i++) for (let j = i + 1; j < left.length; j++) { tally([left[i], left[j]]); runs++; }
      else for (; runs < 900; runs++) { for (let i = 0; i < need; i++) { const j = i + Math.floor(Math.random() * (left.length - i)); [left[i], left[j]] = [left[j], left[i]]; } tally(left.slice(0, need)); }
      await this.emit({ type: 'odds', odds: Object.fromEntries(ls.map((s, i) => [s.id, Math.round(100 * win[i] / runs)])) });
    }

    // The most this player can be asked to match: nobody pays more than a rival can cover.
    target(p) {
      const most = Math.max(...this.seats.filter(s => s !== p && !s.folded).map(s => s.bet + s.stack));
      return Math.min(this.currentBet, most);
    }
    needs(p) {
      if (p.folded || p.allin) return false;
      if (p.bet < this.target(p)) return true;
      return !p.acted && this.live().filter(s => !s.allin).length > 1;
    }
    legal(p) {
      const target = this.target(p), toCall = Math.max(0, Math.min(p.stack, target - p.bet));
      const rivals = this.live().filter(s => s !== p && !s.allin);
      const maxTo = p.bet + p.stack;
      const reopened = !p.acted || this.currentBet - p.level >= this.minRaise;          // a short all-in does not reopen the betting
      const canRaise = rivals.length > 0 && reopened && maxTo > this.currentBet;
      const minTo = Math.min(maxTo, this.currentBet + this.minRaise);
      return { toCall, canRaise, minTo, maxTo, canCheck: toCall === 0 };
    }

    async betting(start, street) {
      let i = start;
      for (let idle = 0; idle < this.seats.length && this.running && this.live().length > 1;) {
        const p = this.seats[i]; i = this.next(i);
        if (!this.needs(p)) { idle++; continue; }
        idle = 0;
        const L = this.legal(p);
        const answer = await this.ask(p, L, street);
        if (!this.running) return;
        await this.apply(p, L, answer);
      }
    }

    async ask(p, L, street) {
      const view = { ...L, pot: this.pot(), bet: p.bet, stack: p.stack, currentBet: this.currentBet };
      const limit = p.bot ? 0 : this.timer * 1000;
      await this.emit({ type: 'turn', seat: p.id, street, time: limit, ...view });
      if (p.bot) {
        await this.sleep(600 + Math.random() * 900 + (L.toCall > this.bb * 6 ? 500 : 0));
        return PUF.bot.decide({ ...view, hole: p.cards, board: this.board, rivals: this.live().length - 1, bb: this.bb, unit: this.sb }, PUF.bots.find(b => b.id === p.bot));
      }
      return new Promise(res => {
        let left = limit, id;
        const done = a => { clearInterval(id); this._answer = null; res(a); };
        this._answer = done;
        if (limit) id = setInterval(() => { if (!this.paused && (left -= 100) <= -400) done({ action: L.canCheck ? 'check' : 'fold', timeout: true }); }, 100);
      });
    }

    async apply(p, L, a) {
      let kind = a.action, before = this.currentBet;
      if (kind === 'raise' && !L.canRaise) kind = 'call';
      if (kind === 'call' && L.toCall === 0) kind = 'check';
      if (kind === 'check' && L.toCall > 0) kind = 'fold';
      if (kind === 'fold') p.folded = true;
      else if (kind === 'call') this.put(p, L.toCall);
      else if (kind === 'raise') {
        let to = Math.round(Number(a.to) || L.minTo);
        to = Math.max(L.minTo, Math.min(L.maxTo, to));
        this.put(p, to - p.bet);
        const by = p.bet - this.currentBet;
        if (by >= this.minRaise) this.minRaise = by;
        this.currentBet = Math.max(this.currentBet, p.bet);
        if (before === 0) kind = 'bet';
      }
      p.acted = true; p.level = this.currentBet;
      await this.emit({ type: 'action', seat: p.id, action: kind, allin: p.allin && kind !== 'fold', bet: p.bet, stack: p.stack, pot: this.pot(), timeout: !!a.timeout });
    }

    // Hand back any part of a bet that nobody called, then sweep bets into the middle.
    async settleBets() {
      const top = [...this.seats].sort((a, b) => b.bet - a.bet), extra = top[0].bet - top[1].bet;
      if (extra > 0) {
        const s = top[0]; s.stack += extra; s.bet -= extra; s.total -= extra; s.allin = s.stack === 0;
        await this.emit({ type: 'refund', seat: s.id, amount: extra, bet: s.bet, stack: s.stack, pot: this.pot() });
      }
      await this.emit({ type: 'collect', pot: this.pot(), pots: this.pots().map(p => p.amount) });
    }

    pots() {
      const levels = [...new Set(this.live().map(s => s.total))].sort((a, b) => a - b), out = [];
      let prev = 0;
      for (const lv of levels) {
        const amount = this.seats.reduce((n, s) => n + Math.max(0, Math.min(s.total, lv) - prev), 0);
        const who = this.live().filter(s => s.total >= lv);
        if (amount) out.push({ amount, who });
        prev = lv;
      }
      const over = this.seats.reduce((n, s) => n + Math.max(0, s.total - prev), 0);      // folded players who put in more
      if (over && out.length) out[out.length - 1].amount += over;
      return out;
    }

    async finish() {
      const ls = this.live(), wins = [];
      if (ls.length === 1) {
        const s = ls[0], amount = this.pot(); s.stack += amount;
        wins.push({ amount, winners: [{ seat: s.id, amount }], uncontested: true });
      } else {
        const res = new Map(ls.map(s => [s, PUF.eval.best([...s.cards, ...this.board])]));
        await this.emit({ type: 'showdown', hands: ls.map(s => ({ seat: s.id, cards: s.cards, name: res.get(s).name, cat: res.get(s).cat, best: res.get(s).cards })) });
        for (const s of ls) s.shown = true;
        for (const pot of this.pots()) {
          const top = Math.max(...pot.who.map(s => res.get(s).score));
          let ws = pot.who.filter(s => res.get(s).score === top);
          ws = ws.sort((a, b) => this.fromButton(a) - this.fromButton(b));               // odd chip goes left of the button
          const share = Math.floor(pot.amount / ws.length); let odd = pot.amount - share * ws.length;
          wins.push({ amount: pot.amount, name: res.get(ws[0]).name, best: res.get(ws[0]).cards,
            winners: ws.map(s => { const n = share + (odd-- > 0 ? 1 : 0); s.stack += n; return { seat: s.id, amount: n }; }) });
        }
      }
      await this.emit({ type: 'win', pots: wins, stacks: this.stacks() });
      if (this.showBots) {
        const hidden = this.seats.filter(s => s.bot && !s.shown && (!s.folded));
        if (hidden.length) await this.emit({ type: 'peek', hands: hidden.map(s => ({ ...PUF.eval.hint(s.cards, this.board), seat: s.id, cards: s.cards })) });
      }
      // Nobody has seen your cards: offer to show one, both or none
      const me = this.seats.find(s => s.id === this.me);
      if (me && !me.shown && me.cards.length && this.running) {
        const answer = new Promise(r => this._show = r), won = wins.some(p => p.winners.some(w => w.seat === me.id));
        this.emit({ type: 'may_show', seat: me.id, cards: me.cards, ms: 5000 / this.speed });
        const pick = [...new Set(await Promise.race([answer, this.sleep(5000).then(() => [])]))].filter(i => i === 0 || i === 1); this._show = null;
        if (pick.length && this.running) await this.emit({ ...(pick.length === 2 ? PUF.eval.hint(me.cards, this.board) : {}), type: 'show', seat: me.id, cards: me.cards.map((c, i) => pick.includes(i) ? c : null), won });
      }
      await this.emit({ type: 'hand_end', hand: this.handNo, stacks: this.stacks() });
    }
    fromButton(s) { const N = this.seats.length, i = this.seats.indexOf(s); return (i - this.button - 1 + N) % N; }
  }
  PUF.DemoDealer = DemoDealer;
})();
