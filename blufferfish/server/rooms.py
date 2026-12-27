"""Rooms, seats and connections."""
import asyncio, json, re, secrets, time
from .table import Table

BOTS = {"puffer": "Puffer", "shark": "Shark", "crab": "Crab", "whale": "Whale", "guppy": "Guppy", "eel": "Eel", "turtle": "Turtle"}
LOOKS = ("diver", "penguin", "jelly", "star", "seal")
CHAT = ("Nice hand", "You’re bluffing", "Ouch", "One more?", "Good game", "Hmm…")
LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
HOLD_SEAT = 300            # seconds a dropped player's seat is kept
MAX_ROOMS = 300
rooms = {}


class Player:
    def __init__(self, id, name, avatar=None, bot=None, stack=0):
        self.id, self.name, self.avatar, self.bot, self.stack = id, name, avatar, bot, stack
        self.token = None if bot else secrets.token_urlsafe(18)
        self.ws = self.queue = self.move = None
        self.seen = self.slow = self.missed = 0
        self.away = self.left = self.asked = False
        self.reveal, self.dropped, self.last_say = (), time.monotonic(), 0

    @property
    def here(self):
        return self.ws is not None and not self.left

    @property
    def ready(self):
        return self.stack > 0 and (bool(self.bot) or (self.here and not self.away))

    def send(self, e):
        if self.queue:
            try:
                self.queue.put_nowait(json.dumps(e))
            except asyncio.QueueFull:                      # the connection is stuck: let them reconnect
                self.queue = None
                if self.ws:
                    asyncio.create_task(self.ws.close(1013))


class Room(Table):
    def __init__(self, o):
        self.code = next(c for c in iter(lambda: "".join(secrets.choice(LETTERS) for _ in range(6)), None) if c not in rooms)
        self.set(o)
        self.solo, self.seats, self.host = o.solo, [], None
        self.host_key = secrets.token_urlsafe(18)
        self.speed, self.paused, self.n, self.hand_no, self.button_at, self.button = 1, False, 0, 0, -1, None
        self.task, self.waiting, self.count, self.touched = None, True, 0, time.monotonic()
        self.players, self.open_hands, self.asking, self.asking_until = [], {}, None, 0
        for b in o.bots:
            self.add_bot(b)
        rooms[self.code] = self

    def set(self, o):
        self.title, self.max, self.sb, self.bb, self.buy_in = o.title or "Poker night", o.seats, o.sb, o.bb, o.buyIn
        self.timer, self.show_bots = o.timer, o.showBots

    def by_id(self, id):
        return next((p for p in self.seats if p.id == id), None)

    # ---- who is sitting here
    def cast(self):
        return [{"id": p.id, "name": p.name, "avatar": p.avatar, "bot": p.bot, "stack": p.stack, "host": p is self.host, "here": bool(p.bot) or p.here} for p in self.seats if not p.left]

    def lobby(self):
        return {"type": "room", "code": self.code, "title": self.title, "max": self.max, "blinds": [self.sb, self.bb], "buyIn": self.buy_in, "timer": self.timer,
                "showBots": self.show_bots, "solo": self.solo, "started": self.task is not None, "host": self.host.id if self.host else None, "seats": self.cast()}

    def changed(self):
        e = self.lobby()
        for p in self.seats:
            p.send(e)

    def add_bot(self, b):
        if b in BOTS and not self.by_id(b) and len(self.seats) < self.max - (0 if self.host else 1):
            self.seats.append(Player(b, BOTS[b], bot=b, stack=self.buy_in))

    def join(self, name, avatar, token):
        """Return (player, None) or (None, reason). The same token gives the same seat back."""
        p = next((p for p in self.seats if p.token and token and secrets.compare_digest(p.token, token)), None)
        if p and not p.left:
            return p, None
        if sum(not q.left for q in self.seats) >= self.max:
            return None, "full"
        self.count += 1
        name = re.sub(r"[\x00-\x1f\u200b-\u200f\u202a-\u202e<>]", "", str(name or "")).strip()[:12] or "Guest %d" % self.count
        used = {q.name.lower() for q in self.seats if not q.left}
        if name.lower() in used:
            name = next(x for x in ("%s %d" % (name[:10], k) for k in range(2, 99)) if x.lower() not in used)
        p = Player("p%d" % self.count, name, avatar if avatar in LOOKS else "diver", stack=self.buy_in)
        if token and secrets.compare_digest(token, self.host_key) or not self.host:
            self.host = p
        self.seats.append(p)
        return p, None

    def leave(self, p):
        p.left = True
        if p.move and not p.move.done():
            p.move.set_result(("fold", None))
        if p.reveal is None:
            p.reveal = ()
        if p is self.host:
            self.host = next((q for q in self.seats if not q.bot and q.here), None) or next((q for q in self.seats if not q.bot and not q.left), None)
        if not self.hand:
            self.tidy()
        self.changed()

    def tidy(self):
        """Between hands: take away people who left or were gone too long. Tell the table if the seats changed."""
        now = time.monotonic()
        for p in self.seats:
            if not p.bot and not p.here and not p.left and now - p.dropped > HOLD_SEAT:
                p.left = True
                if p is self.host:
                    self.host = next((q for q in self.seats if q.here), None)
        if any(p.left for p in self.seats):
            at = self.seats[self.button_at] if 0 <= self.button_at < len(self.seats) else None
            keep = [p for p in self.seats if not p.left]
            self.button_at = sum(not p.left for p in self.seats[:self.button_at + 1]) - 1 if at else -1
            self.seats = keep
        now_seats = [p.id for p in self.seats]
        if self.task and now_seats != getattr(self, "told", None):
            self.told = now_seats
            for p in self.seats:
                p.send({"type": "seats", "seats": self.cast()})
            self.changed()

    # ---- messages from a player
    def receive(self, p, m):
        t, self.touched = m.get("type"), time.monotonic()
        boss = p is self.host
        if t == "seen" and isinstance(m.get("n"), int):
            p.seen = max(p.seen, min(m["n"], self.n)); p.slow = 0
        elif t == "action" and p.move and not p.move.done() and self.asking and self.asking["seat"] == p.id and m.get("action") in ("fold", "check", "call", "raise"):
            to = m.get("to")
            p.move.set_result((m["action"], int(to) if isinstance(to, (int, float)) and abs(to) < 1e12 else None))
        elif t == "show" and p.reveal is None and isinstance(m.get("cards"), list):
            p.reveal = tuple(k for k in (0, 1) if k in m["cards"])
        elif t == "rebuy" and p.stack <= 0 and p.asked:
            p.stack, p.asked = self.buy_in, False
            for q in self.seats:
                q.send({"type": "rebuy", "seat": p.id, "stack": p.stack})
        elif t == "back":
            p.away, p.missed = False, 0
        elif t == "say" and m.get("text") in CHAT and time.monotonic() - p.last_say > 1.5:
            p.last_say = time.monotonic()
            for q in self.seats:
                q.send({"type": "say", "seat": p.id, "text": m["text"]})
        elif t == "leave":
            self.leave(p)
        elif t == "start" and boss and not self.task and len(self.seats) > 1:
            self.told = [q.id for q in self.seats]
            self.task = asyncio.create_task(self.run())
            self.changed()
            for q in self.seats:
                q.send(self.snapshot(q))
        elif t == "add_bot" and boss:
            self.add_bot(m.get("bot")); self.changed()
        elif t == "kick" and boss and (q := self.by_id(m.get("seat"))) and q is not p:
            q.send({"type": "kicked"})
            self.leave(q)
        elif t in ("pause", "speed") and self.solo:
            if t == "pause":
                self.paused = bool(m.get("on"))
            elif isinstance(m.get("value"), (int, float)):
                self.speed = max(.5, min(3, m["value"]))
        elif t == "showBots" and boss:
            self.show_bots = bool(m.get("on"))

    def close(self):
        if self.task:
            self.task.cancel()
        rooms.pop(self.code, None)


async def sweep():
    """Throw away rooms nobody is using."""
    while True:
        await asyncio.sleep(20)
        now = time.monotonic()
        for r in list(rooms.values()):
            people = [p for p in r.seats if not p.bot and not p.left]
            if any(p.here for p in people):
                r.touched = max(r.touched, now - 60)
            elif now - r.touched > (600 if people or not r.task else 30):
                r.close()
