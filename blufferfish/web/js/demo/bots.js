// DEMO ONLY. Rule-of-thumb opponents so the table is playable today.
// Swap decide() for your CFR strategy lookup later: same inputs, same output shape.
(() => {
  const deck = () => { const d = []; for (const r of PUF.eval.RANKS) for (const s of 'shdc') d.push(r + s); return d; };
  const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  function shuffle(d) { for (let i = d.length - 1; i > 0; i--) { const j = rnd(i + 1); [d[i], d[j]] = [d[j], d[i]]; } return d; }

  // Chance of winning against random hands, by dealing the rest of the board many times.
  function equity(hole, board, rivals, runs = 140) {
    const left = deck().filter(c => !hole.includes(c) && !board.includes(c));
    let won = 0;
    for (let k = 0; k < runs; k++) {
      const need = 5 - board.length + rivals * 2;
      for (let i = 0; i < need; i++) { const j = i + Math.floor(Math.random() * (left.length - i)); [left[i], left[j]] = [left[j], left[i]]; }
      const full = board.concat(left.slice(0, 5 - board.length));
      const me = PUF.eval.best(hole.concat(full)).score;
      let ties = 1, lost = false;
      for (let r = 0; r < rivals; r++) {
        const at = 5 - board.length + r * 2;
        const s = PUF.eval.best([left[at], left[at + 1], ...full]).score;
        if (s > me) { lost = true; break; }
        if (s === me) ties++;
      }
      if (!lost) won += 1 / ties;
    }
    return won / runs;
  }

  // view: { hole, board, pot, toCall, minTo, maxTo, canRaise, bet, rivals, bb }
  // returns { action: 'fold'|'check'|'call'|'raise', to? }
  function decide(view, t) {
    const n = Math.min(view.rivals, 3);
    const e = equity(view.hole, view.board, n);
    const fair = 1 / (n + 1), edge = (e - fair) / (1 - fair);          // 0 = average, 1 = unbeatable
    const roll = Math.random();
    const size = f => {
      const to = Math.round((view.bet + view.toCall + f * (view.pot + view.toCall)) / view.unit) * view.unit;
      if (to > view.maxTo * .75) return { action: 'raise', to: view.maxTo };
      return { action: 'raise', to: Math.max(view.minTo, Math.min(view.maxTo, to)) };
    };
    const f = [.5, .75, 1][Math.floor(Math.random() * 3)];

    if (view.toCall === 0) {
      if (view.canRaise && edge > .28 - t.loose * .12 && roll < .35 + t.aggro * .6) return size(f);
      if (view.canRaise && edge < .1 && roll < t.bluff * .5) return size(f);
      return { action: 'check' };
    }
    const price = view.toCall / (view.pot + view.toCall);
    const cost = view.toCall / Math.max(1, view.bb * 20);              // bigger bets need better hands
    const need = price + .16 - t.loose * .24 + Math.min(.16, cost * .1);
    if (view.canRaise && edge > .5 && roll < t.aggro * .85) return size(f);
    if (view.canRaise && edge < .2 && price < .4 && roll < t.bluff * .16) return size(f);
    if (e > need) return { action: 'call' };
    return { action: 'fold' };
  }
  PUF.bot = { decide, equity, deck, shuffle };
})();
