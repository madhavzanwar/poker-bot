// DEMO ONLY. Stand-in hand evaluator so the interface has something to show.
// Replace with your own evaluator (Day 8 of the checklist). Cards are strings: 'As', 'Td', '7c'.
globalThis.PUF = globalThis.PUF || {};
(() => {
  const RANKS = '23456789TJQKA';
  const WORD = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };
  const plural = r => WORD[r] + 's';
  const val = c => RANKS.indexOf(c[0]) + 2;

  function score5(cs) {
    const v = cs.map(val).sort((a, b) => b - a);
    const flush = cs.every(c => c[1] === cs[0][1]);
    let hi = 0;
    if (new Set(v).size === 5) {
      if (v[0] - v[4] === 4) hi = v[0];
      else if (v[0] === 14 && v[1] === 5) hi = 5;           // A-2-3-4-5
    }
    const n = {}; v.forEach(x => n[x] = (n[x] || 0) + 1);
    const g = Object.keys(n).map(Number).sort((a, b) => n[b] - n[a] || b - a);
    const shape = g.map(x => n[x]).join('');
    let cat, tie = g;
    if (flush && hi) { cat = hi === 14 ? 9 : 8; tie = [hi]; }
    else if (shape === '41') cat = 7;
    else if (shape === '32') cat = 6;
    else if (flush) cat = 5;
    else if (hi) { cat = 4; tie = [hi]; }
    else if (shape === '311') cat = 3;
    else if (shape === '221') cat = 2;
    else if (shape === '2111') cat = 1;
    else cat = 0;
    let s = cat;
    for (let i = 0; i < 5; i++) s = s * 15 + (tie[i] || 0);
    return { score: s, cat, tie };
  }

  function best(cards) {
    if (cards.length < 5) return null;
    let top = null;
    const n = cards.length, pick = [];
    (function go(i) {
      if (pick.length === 5) {
        const r = score5(pick);
        if (!top || r.score > top.score) top = { ...r, cards: pick.slice() };
        return;
      }
      for (let k = i; k <= n - (5 - pick.length); k++) { pick.push(cards[k]); go(k + 1); pick.pop(); }
    })(0);
    top.name = label(top);
    return top;
  }

  function label({ cat, tie }) {
    switch (cat) {
      case 9: return 'Royal flush';
      case 8: return `Straight flush, ${WORD[tie[0]]} high`;
      case 7: return `Four ${plural(tie[0])}`;
      case 6: return `Full house, ${plural(tie[0])} full of ${plural(tie[1])}`;
      case 5: return `Flush, ${WORD[tie[0]]} high`;
      case 4: return `Straight, ${WORD[tie[0]]} high`;
      case 3: return `Three ${plural(tie[0])}`;
      case 2: return `Two pair, ${plural(tie[0])} and ${plural(tie[1])}`;
      case 1: return `Pair of ${plural(tie[0])}`;
      default: return `${WORD[tie[0]]} high`;
    }
  }

  // What the player holds right now, before or after the flop.
  function hint(hole, board) {
    if (board.length >= 3) { const b = best([...hole, ...board]); return { name: b.name, cat: b.cat, cards: b.cards }; }
    const [a, b] = hole.map(val).sort((x, y) => y - x);
    if (a === b) return { name: `Pocket ${plural(a)}`, cat: 1, cards: hole };
    return { name: `${WORD[a]}-${WORD[b]} ${hole[0][1] === hole[1][1] ? 'suited' : 'offsuit'}`, cat: 0, cards: [] };
  }

  PUF.eval = { best, hint, score5, val, RANKS };
})();
