"""Runs the game at one table: asks the engine what happens, tells the players, waits for their moves.

The poker rules are not here. They are in core/engine.py (or the stand-in).
"""
import asyncio, json, logging, os, random, secrets, time
from . import pieces
from .names import describe, made

log = logging.getLogger("poker")
STREETS = ["preflop", "flop", "turn", "river"]
DECK = [r + s for r in "23456789TJQKA" for s in "shdc"]
GRACE = 15                 # seconds a dropped player gets to come back when it is their turn
HAND_LOG = os.getenv("HAND_LOG")   # set to a file name to save every hand as one JSON line, handy for training


class Table:
    """The playing half of a room. Room (rooms.py) adds seats, people and connections."""
    hand = None

    async def sleep(self, secs):
        left = secs / self.speed
        while left > 0:
            await asyncio.sleep(min(.05, left))
            if not self.paused:
                left -= .05

    async def tell(self, e, only=None):
        """Send an event to everyone, then wait until their screens have drawn it, so nobody falls behind."""
        self.n += 1
        e["n"] = self.n
        n, people = self.n, [p for p in self.seats if p.here and only in (None, p)]
        for p in people:
            p.send(e)
        end = time.monotonic() + 7
        while any(p.here and p.seen < n and p.slow < 3 for p in people):
            if time.monotonic() > end:
                for p in people:
                    p.slow = p.slow + 1 if p.seen < n else 0
                break
            await asyncio.sleep(.02)
        while self.paused:
            await asyncio.sleep(.05)

    async def run(self):
        while True:
            self.tidy()
            for p in self.seats:
                if p.stack <= 0 and p.bot:
                    p.stack = self.buy_in
                    await self.tell({"type": "rebuy", "seat": p.id, "stack": p.stack})
                elif p.stack <= 0 and p.here and not p.asked:
                    p.asked = True
                    p.send({"type": "busted", "seat": p.id, "buyIn": self.buy_in})
            ready = [p for p in self.seats if p.ready]
            if len(ready) < 2 or all(p.bot for p in ready):
                self.waiting = True
                await asyncio.sleep(.2)
                continue
            self.waiting = False
            before = {p: p.stack for p in ready}
            try:
                await self.play(ready)
            except asyncio.CancelledError:
                raise
            except Exception:                              # a bug in the engine or evaluator: undo the hand, keep the table alive
                log.exception("Hand %s stopped with an error and was cancelled", self.hand_no)
                for p, chips in before.items():
                    p.stack = chips
                self.hand = None
                await self.tell({"type": "void", "stacks": self.stacks()})
                await self.sleep(2)
            await self.sleep(1.2)

    def stacks(self):
        return {p.id: p.stack for p in self.seats}

    def view(self, h, i):
        L = h.legal()
        return {"seat": self.players[i].id, "street": STREETS[self.street], "toCall": L["to_call"], "canCheck": L["can_check"], "canRaise": L["can_raise"],
                "minTo": L["min_to"], "maxTo": L["max_to"], "pot": h.pot, "bet": h.bets[i], "stack": h.stacks[i], "currentBet": max(h.bets)}

    async def play(self, ready):
        self.hand_no += 1
        # the button moves to the next person who can play
        order = self.seats[self.button_at + 1:] + self.seats[:self.button_at + 1] if self.button_at < len(self.seats) else self.seats
        dealer = next(p for p in order if p in ready)
        self.button_at, self.button = self.seats.index(dealer), dealer.id
        P = self.players = ready
        deck = DECK[:]
        secrets.SystemRandom().shuffle(deck)
        start = [p.stack for p in P]
        self.street, self.runout, self.open_hands, self.history, self.asking = 0, False, {}, [], None
        out = [p.id for p in self.seats if p not in P]
        h = pieces.Hand(start, P.index(dealer), self.sb, self.bb, deck)
        self.hand = h
        await self.tell({"type": "hand_start", "hand": self.hand_no, "button": dealer.id, "sb": self.sb, "bb": self.bb, "stacks": self.stacks(), "out": out})
        pot = 0
        for i, amount, kind in h.blinds:
            pot += amount
            await self.tell({"type": "blind", "seat": P[i].id, "kind": kind, "amount": amount, "bet": amount, "stack": start[i] - amount, "pot": pot})
        b = P.index(dealer)
        self.n += 1
        ids = [p.id for p in P[b + 1:] + P[:b + 1]]
        for p in self.seats:                               # each player's own cards go to that player only
            p.send({"type": "deal", "n": self.n, "order": ids, "cards": {p.id: h.hole[P.index(p)]} if p in P else {}})
        await self.hints(h)

        for self.street in range(4):
            if self.street:
                cards = h.next_street()
                await self.tell({"type": "street", "street": STREETS[self.street], "cards": cards, "board": list(h.board), "pot": h.pot})
                await self.hints(h)
                if self.runout:
                    await self.odds(h)
            while h.to_act is not None:
                await self.turn(h)
            back = h.end_round()
            if back:
                i, amount = back
                await self.tell({"type": "refund", "seat": P[i].id, "amount": amount, "bet": 0, "stack": h.stacks[i], "pot": h.pot})
            await self.tell({"type": "collect", "pot": h.pot, "pots": [a for a, _ in h.pots()]})
            if h.over:
                break
            live = [i for i in range(len(P)) if not h.folded[i]]
            if self.street < 3 and not self.runout and sum(not h.allin[i] for i in live) < 2:   # nobody left to bet: turn the cards over
                self.runout = True
                self.open_hands = {P[i].id: h.hole[i] for i in live}
                await self.tell({"type": "reveal", "reason": "allin", "hands": [{"seat": s, "cards": c} for s, c in self.open_hands.items()]})
                await self.odds(h)
                await self.sleep(.7)
            if self.runout:
                await self.sleep(.7)
        await self.finish(h, live=[i for i in range(len(P)) if not h.folded[i]])
        self.save(h, start, P)
        self.hand = None

    async def hints(self, h):
        for i, p in enumerate(self.players):
            if p.here and not h.folded[i]:
                p.send({"type": "hint", "seat": p.id, **describe(h.hole[i], h.board, pieces.evaluate)})

    async def odds(self, h):
        P, live = self.players, [i for i in range(len(self.players)) if not h.folded[i]]
        board, holes = list(h.board), {i: list(h.hole[i]) for i in live}

        def work():
            left = [c for c in DECK if c not in board and all(c not in x for x in holes.values())]
            need, win, runs, end = 5 - len(board), dict.fromkeys(live, 0), 0, time.monotonic() + .5
            decks = [[]] if not need else [[c] for c in left] if need == 1 else (random.sample(left, need) for _ in range(800))
            for extra in decks:
                sc = {i: pieces.evaluate(holes[i] + board + extra).score for i in live}
                top = max(sc.values())
                tied = [i for i in live if sc[i] == top]
                for i in tied:
                    win[i] += 1 / len(tied)
                runs += 1
                if need > 1 and time.monotonic() > end:
                    break
            return {P[i].id: round(100 * win[i] / runs) for i in live}
        await self.tell({"type": "odds", "odds": await asyncio.to_thread(work)})

    async def turn(self, h):
        i = h.to_act
        p, v = self.players[i], self.view(h, i)
        limit = 0 if p.bot else self.timer
        p.move = asyncio.get_running_loop().create_future()
        self.asking = {"type": "turn", "time": limit * 1000, **v}
        since = time.monotonic()
        self.asking_until = since + limit if limit else 0
        if p.bot:
            think = asyncio.create_task(self.bot_move(h, i, p))
            await self.tell(dict(self.asking))
            await self.sleep(.6 + random.random() * .9)
            a, timed_out = await think, False
        else:
            await self.tell(dict(self.asking))
            a, timed_out = await self.person_move(p, v, limit)
        kind, to = a
        # keep every move legal, whatever was sent
        if kind == "raise" and not v["canRaise"]:
            kind = "call"
        if kind == "call" and v["canCheck"]:
            kind = "check"
        if kind == "check" and not v["canCheck"]:
            kind = "fold"
        to = max(v["minTo"], min(v["maxTo"], to if to is not None else v["minTo"])) if kind == "raise" else None
        self.asking = None
        kind = h.act(kind, to)
        self.history.append({"street": STREETS[self.street], "seat": i, "action": kind, "to": h.bets[i]})
        await self.tell({"type": "action", "seat": p.id, "action": kind, "allin": h.allin[i] and kind != "fold", "bet": h.bets[i], "stack": h.stacks[i], "pot": h.pot, "timeout": timed_out})

    async def bot_move(self, h, i, p):
        L = h.legal()
        view = {**L, "hole": list(h.hole[i]), "board": list(h.board), "street": STREETS[self.street], "pot": h.pot, "stack": h.stacks[i], "bet": h.bets[i],
                "sb": self.sb, "bb": self.bb, "seat": i, "button": self.players.index(self.by_id(self.button)), "players": len(self.players),
                "rivals": sum(not f for f in h.folded) - 1, "stacks": list(h.stacks), "bets": list(h.bets), "folded": list(h.folded), "history": [dict(x) for x in self.history]}
        try:
            kind, to = await asyncio.wait_for(asyncio.to_thread(pieces.decide, p.bot, view), 8)
            if kind not in ("fold", "check", "call", "raise"):
                raise ValueError("decide() returned %r" % (kind,))
            return kind, None if to is None else int(to)
        except Exception:
            log.exception("%s could not decide, so it checks or folds", p.name)
            return "check" if L["can_check"] else "fold", None

    async def person_move(self, p, v, limit):
        gone, left = 0, limit + 1.5
        while not p.move.done():
            await asyncio.wait([p.move], timeout=.1)
            if self.paused:
                self.asking_until += .1 if limit else 0
                continue
            left -= .1
            gone = 0 if p.here else gone + .1
            if p.left or gone > GRACE or (limit and left <= 0):
                break
        if p.move.done():
            p.missed = 0
            return p.move.result(), False
        p.missed += 1
        if p.missed >= 2 and p.here and not p.left and not self.solo:            # asleep: stop dealing them in until they tap "I'm back"
            p.away = True
            p.send({"type": "sitout"})
        return ("check" if v["canCheck"] else "fold", None), True

    async def finish(self, h, live):
        P = self.players
        won = set()
        if len(live) > 1:
            res = {i: pieces.evaluate(h.hole[i] + h.board) for i in live}
            self.open_hands = {P[i].id: h.hole[i] for i in live}
            await self.tell({"type": "showdown", "hands": [{"seat": P[i].id, "cards": h.hole[i], "name": made(res[i]), "cat": res[i].category, "best": res[i].best} for i in live]})
        pots = []
        for amount, winners in h.settle(pieces.evaluate):
            won |= {i for i, _ in winners}
            e = {"amount": amount, "winners": [{"seat": P[i].id, "amount": x} for i, x in winners]}
            if len(live) > 1:
                r = res[winners[0][0]]
                e.update(name=made(r), best=r.best)
            pots.append(e)
        for i, p in enumerate(P):
            p.stack = h.stacks[i]
        await self.tell({"type": "win", "pots": pots, "stacks": self.stacks()})

        def card_info(i):
            return {"seat": P[i].id, "cards": h.hole[i], **describe(h.hole[i], h.board, pieces.evaluate)}
        if self.show_bots:
            peek = [card_info(i) for i in live if P[i].bot and P[i].id not in self.open_hands]
            if peek:
                await self.tell({"type": "peek", "hands": peek})
        # people whose cards nobody saw may show one, both or none
        ask = [i for i, p in enumerate(P) if p.here and p.id not in self.open_hands]
        for i in ask:
            P[i].reveal = None
            P[i].send({"type": "may_show", "seat": P[i].id, "cards": h.hole[i], "ms": 5000 / self.speed})
        waited = 0
        while waited < 5 and any(P[i].here and P[i].reveal is None for i in ask):
            await self.sleep(.1)
            waited += .1
        for i in ask:
            pick, P[i].reveal = P[i].reveal, ()
            if pick:
                e = {"type": "show", "won": i in won, **(card_info(i) if len(pick) == 2 else {"seat": P[i].id})}
                e["cards"] = [c if k in pick else None for k, c in enumerate(h.hole[i])]
                await self.tell(e)
        await self.tell({"type": "hand_end", "hand": self.hand_no, "stacks": self.stacks()})

    def save(self, h, start, P):
        if HAND_LOG:
            with open(HAND_LOG, "a") as f:
                f.write(json.dumps({"sb": self.sb, "bb": self.bb, "button": P.index(self.by_id(self.button)) if self.by_id(self.button) else 0, "players": [p.bot or "person" for p in P], "stacks": start,
                                    "hole": h.hole, "board": h.board, "actions": self.history, "result": [a - b for a, b in zip(h.stacks, start)]}) + "\n")

    def snapshot(self, p):
        """Everything one player may know right now, for joining late or reconnecting."""
        e = {"type": "sync", "me": p.id, "sb": self.sb, "bb": self.bb, "buyIn": self.buy_in, "seats": self.cast(), "hand": None, "away": p.away, "busted": p.stack <= 0 and self.hand is None}
        h = self.hand
        if h:
            cards = dict(self.open_hands)
            if p in self.players:
                cards[p.id] = h.hole[self.players.index(p)]
            s = {q.id: {"stack": h.stacks[i], "bet": h.bets[i], "folded": h.folded[i]} for i, q in enumerate(self.players)}
            e["hand"] = {"hand": self.hand_no, "button": self.button, "board": list(h.board), "pot": h.pot, "seats": s, "cards": cards, "open": list(self.open_hands)}
            if p in self.players and not h.folded[self.players.index(p)]:
                e["hand"]["hint"] = describe(h.hole[self.players.index(p)], h.board, pieces.evaluate)
            if self.asking:
                left = max(500, (self.asking_until - time.monotonic()) * 1000) if self.asking_until else 0
                e["hand"]["turn"] = {**self.asking, "time": left}
        return e
