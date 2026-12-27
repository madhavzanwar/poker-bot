"""TEMPORARY. Lets the site run before core/engine.py exists. Spoilers: write yours before you read this."""


class Hand:
    def __init__(self, stacks, button, sb, bb, deck):
        n = self.n = len(stacks)
        self.stacks, self.button, self.bb, self.deck = list(stacks), button, bb, list(deck)
        self.bets, self.total, self.folded, self.allin = [0] * n, [0] * n, [False] * n, [False] * n
        self.acted, self.level, self.board = [False] * n, [0] * n, []
        s = button if n == 2 else (button + 1) % n
        b = (s + 1) % n
        self.blinds = [(s, self._put(s, sb), "small blind"), (b, self._put(b, bb), "big blind")]
        self.hole = [[] for _ in range(n)]
        for _ in range(2):
            for k in range(1, n + 1):
                self.hole[(button + k) % n].append(self.deck.pop(0))
        self.current = self.min_raise = bb
        self.last = b                                             # the scan for who is next starts after this seat

    def _put(self, i, x):
        x = min(x, self.stacks[i])
        self.stacks[i] -= x; self.bets[i] += x; self.total[i] += x
        self.allin[i] = self.stacks[i] == 0
        return x

    def _live(self):
        return [i for i in range(self.n) if not self.folded[i]]

    @property
    def pot(self):
        return sum(self.total)

    @property
    def over(self):
        return len(self._live()) == 1

    def _target(self, i):
        return min(self.current, max(self.bets[j] + self.stacks[j] for j in self._live() if j != i))

    @property
    def to_act(self):
        if self.over:
            return None
        can = [i for i in self._live() if not self.allin[i]]
        for k in range(1, self.n + 1):
            i = (self.last + k) % self.n
            if i in can and (self.bets[i] < self._target(i) or (not self.acted[i] and len(can) > 1)):
                return i
        return None

    def legal(self):
        i = self.to_act
        call = max(0, min(self.stacks[i], self._target(i) - self.bets[i]))
        top = self.bets[i] + self.stacks[i]
        rival = any(j != i and not self.allin[j] for j in self._live())
        fresh = not self.acted[i] or self.current - self.level[i] >= self.min_raise
        return {"to_call": call, "can_check": call == 0, "can_raise": rival and fresh and top > self.current,
                "min_to": min(top, self.current + self.min_raise), "max_to": top}

    def act(self, action, to=None):
        i, L, before = self.to_act, self.legal(), self.current
        if action == "fold":
            self.folded[i] = True
        elif action == "call":
            self._put(i, L["to_call"])
        elif action == "raise":
            self._put(i, to - self.bets[i])
            self.min_raise = max(self.min_raise, self.bets[i] - before)
            self.current = max(before, self.bets[i])
            action = "raise" if before else "bet"
        self.acted[i], self.level[i], self.last = True, self.current, i
        return action

    def end_round(self):
        a, b = sorted(range(self.n), key=lambda i: -self.bets[i])[:2]
        extra, back = self.bets[a] - self.bets[b], None
        if extra:
            self.stacks[a] += extra; self.total[a] -= extra; self.allin[a] = False
            back = (a, extra)
        self.bets = [0] * self.n
        return back

    def next_street(self):
        self.deck.pop(0)
        k = 1 if self.board else 3
        cards, self.deck = self.deck[:k], self.deck[k:]
        self.board += cards
        self.acted, self.level = [False] * self.n, [0] * self.n
        self.current, self.min_raise, self.last = 0, self.bb, self.button
        return cards

    def pots(self):
        out, prev, live = [], 0, self._live()
        for lv in sorted({self.total[i] for i in live}):
            amount = sum(max(0, min(t, lv) - prev) for t in self.total)
            if amount:
                out.append([amount, [i for i in live if self.total[i] >= lv]])
            prev = lv
        out[-1][0] += sum(max(0, t - prev) for t in self.total)
        return [tuple(p) for p in out]

    def settle(self, evaluate):
        res, live = [], self._live()
        if len(live) == 1:
            self.stacks[live[0]] += self.pot
            return [(self.pot, [(live[0], self.pot)])]
        score = {i: evaluate(self.hole[i] + self.board).score for i in live}
        for amount, who in self.pots():
            top = max(score[i] for i in who)
            win = sorted((i for i in who if score[i] == top), key=lambda i: (i - self.button - 1) % self.n)
            each, odd = divmod(amount, len(win))
            paid = [(i, each + (k < odd)) for k, i in enumerate(win)]
            for i, x in paid:
                self.stacks[i] += x
            res.append((amount, paid))
        return res
