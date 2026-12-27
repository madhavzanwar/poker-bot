"""Real connections against a real server: rooms, rules of who sees what, and coming back after a drop."""
import asyncio, json, socket, threading, time, urllib.request, urllib.error
import pytest, uvicorn, websockets
from server.main import app
from server.rooms import rooms


@pytest.fixture(scope="module")
def port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    srv = uvicorn.Server(uvicorn.Config(app, port=port, log_level="warning"))
    threading.Thread(target=srv.run, daemon=True).start()
    while not srv.started:
        time.sleep(.02)
    yield port
    srv.should_exit = True


def post(port, **o):
    r = urllib.request.Request("http://127.0.0.1:%d/api/rooms" % port, json.dumps(o).encode(), {"content-type": "application/json"})
    return json.load(urllib.request.urlopen(r))


class Friend:
    """A player that draws instantly and, unless told otherwise, checks or calls."""
    def __init__(self, port, code, name="", token=None, auto="call"):
        self.url, self.hello, self.auto, self.got = "ws://127.0.0.1:%d/ws/%s" % (port, code), {"type": "join", "name": name, "avatar": "seal", "token": token}, auto, []

    async def __aenter__(self):
        self.ws = await websockets.connect(self.url)
        await self.send(**self.hello)
        self.task = asyncio.create_task(self.read())
        return self

    async def __aexit__(self, *a):
        self.task.cancel(); await self.ws.close()

    async def send(self, **m):
        await self.ws.send(json.dumps(m))

    async def read(self):
        async for t in self.ws:
            e = json.loads(t); self.got.append(e)
            if e["type"] == "welcome":
                self.id, self.token = e["id"], e["token"]
            if "n" in e:
                await self.send(type="seen", n=e["n"])
            if e["type"] == "turn" and e["seat"] == self.id and self.auto:
                await self.send(type="action", action="fold" if self.auto == "fold" else "check" if e["canCheck"] else "call")
            if e["type"] == "busted":                      # two callers can both go broke on hand one: buy back in, or the table rightly waits
                await self.send(type="rebuy")
            if e["type"] == "may_show":
                await self.send(type="show", cards=[])

    async def wait(self, type, k=1, secs=25, **match):
        end = time.time() + secs
        while time.time() < end:
            hit = [e for e in self.got if e["type"] == type and all(e.get(a) == b for a, b in match.items())]
            if len(hit) >= k:
                return hit[k - 1]
            await asyncio.sleep(.02)
        raise AssertionError("%s never came. Last: %s" % (type, [e["type"] for e in self.got[-25:]]))


def run(f):
    asyncio.run(asyncio.wait_for(f, 90))


def test_friends_play_and_only_see_their_own_cards(port):
    async def go():
        r = post(port, title="Friday", seats=4, bots=["shark"], buyIn=1000)
        async with Friend(port, r["code"], "Asha", r["token"]) as a, Friend(port, r["code"].lower(), "Asha") as b:
            await a.wait("welcome"); await b.wait("welcome")
            assert {s["name"] for s in (await b.wait("room"))["seats"]} == {"Shark", "Asha", "Asha 2"}
            await b.send(type="start"); await asyncio.sleep(.2)
            assert not rooms[r["code"]].task                # only the host can start
            await a.send(type="start")
            await a.wait("hand_end", 2, 60); await b.wait("hand_end", 2, 60)
            for me in (a, b):
                for e in me.got:
                    if e["type"] == "deal":
                        assert set(e["cards"]) == {me.id}
                    if e["type"] in ("hint", "may_show", "busted"):
                        assert e["seat"] == me.id          # private messages stay private
                    if e["type"] == "hand_end":
                        assert sum(e["stacks"].values()) % 1000 == 0
    run(go())


def test_reconnect_gets_the_same_seat_and_cards_back(port):
    async def go():
        r = post(port, seats=3, bots=["turtle"], timer=0)
        async with Friend(port, r["code"], "Host", r["token"]) as a:
            await a.wait("welcome")
            async with Friend(port, r["code"], "Dev", auto=None) as b:
                await b.wait("welcome"); await a.send(type="start")
                t = await b.wait("turn", seat=b.id, secs=40)
                cards, token, me = (await b.wait("deal"))["cards"][b.id], b.token, b.id
            await a.wait("room")
            async with Friend(port, r["code"], "Dev", token, auto="call") as c:
                s = await c.wait("sync")
                assert c.id == me and s["hand"]["cards"] == {me: cards} and s["hand"]["turn"]["seat"] == me
                await c.send(type="action", action="fold")
                await c.wait("action", seat=me, action="fold")
                await c.wait("hand_end")
    run(go())


def test_leaving_mid_hand_folds_and_the_host_role_moves_on(port):
    async def go():
        r = post(port, seats=3, timer=0)
        async with Friend(port, r["code"], "Host", r["token"], auto=None) as a, Friend(port, r["code"], "B") as b, Friend(port, r["code"], "C") as c:
            for f in (a, b, c):
                await f.wait("welcome")
            await a.send(type="start"); await a.wait("turn", seat=a.id)
            await a.send(type="leave")
            await b.wait("action", seat=a.id, action="fold"); await b.wait("hand_end", 2, 60)
            assert [e for e in b.got if e["type"] == "room"][-1]["host"] == b.id
            assert {s["id"] for s in [e for e in b.got if e["type"] == "seats"][-1]["seats"]} == {b.id, c.id}
    run(go())


def test_late_friend_is_dealt_in_next_hand(port):
    async def go():
        r = post(port, seats=4, bots=["crab"])
        async with Friend(port, r["code"], "Host", r["token"]) as a:
            await a.wait("welcome"); await a.send(type="start"); await a.wait("deal")
            async with Friend(port, r["code"], "Late") as b:
                s = await b.wait("sync")
                assert b.id not in s["hand"]["seats"] and not s["hand"]["cards"]
                d = await b.wait("deal", secs=40)
                assert b.id in d["cards"]
    run(go())


def test_bust_and_buy_back_in(port):
    async def go():
        r = post(port, seats=2, bots=["whale"], buyIn=100, solo=True)
        async with Friend(port, r["code"], "Me", r["token"]) as a:
            await a.wait("welcome"); await a.send(type="speed", value=3); await a.send(type="start"); await a.wait("hand_start")
            rooms[r["code"]].by_id(a.id).stack = 0          # skip ahead
            room = rooms[r["code"]]
            await a.wait("hand_end")
            room.by_id(a.id).stack = 0
            await a.wait("busted"); await a.send(type="rebuy")
            assert (await a.wait("rebuy", seat=a.id))["stack"] == 100
            await a.wait("hand_start", 2)
    run(go())


def test_a_crash_in_the_core_cancels_the_hand(port, monkeypatch):
    from server import pieces
    good, calls = pieces.Hand, []

    class Broken(good):
        def next_street(self):
            calls.append(1)
            if len(calls) == 1:
                raise ZeroDivisionError("bug")
            return super().next_street()
    monkeypatch.setattr(pieces, "Hand", Broken)

    async def go():
        r = post(port, seats=2, bots=["guppy"], buyIn=500, solo=True)
        async with Friend(port, r["code"], "Me", r["token"]) as a:
            await a.wait("welcome"); await a.send(type="speed", value=3); await a.send(type="start")
            assert set((await a.wait("void", secs=60))["stacks"].values()) == {500}
            await a.wait("hand_end", secs=60)
    run(go())


def test_bad_input(port):
    for bad in ({"seats": 99}, {"sb": 50, "bb": 10}, {"buyIn": 20, "bb": 20, "sb": 10}):
        with pytest.raises(urllib.error.HTTPError) as e:
            post(port, **bad)
        assert e.value.code == 422
    with pytest.raises(urllib.error.HTTPError) as e:
        urllib.request.urlopen("http://127.0.0.1:%d/api/rooms/NOPE99" % port)
    assert e.value.code == 404

    async def go():
        async with Friend(port, "NOPE99") as f:
            assert (await f.wait("refused"))["why"] == "closed"
        r = post(port, seats=2)
        async with Friend(port, r["code"], "<b>A\u202e</b>", r["token"]) as a, Friend(port, r["code"], "B") as b, Friend(port, r["code"], "C") as c:
            assert (await c.wait("refused"))["why"] == "full"
            assert "<" not in (await a.wait("room"))["seats"][0]["name"]
            await b.wait("welcome")
            for junk in ({"type": "action", "action": "raise", "to": "x"}, {"type": "show", "cards": "zz"}, {"type": "kick", "seat": a.id}, {"type": None}, {"type": "seen", "n": 10 ** 9}):
                await b.send(**junk)
            await b.ws.send("[1,2]")
            await asyncio.sleep(.2)
            assert len(rooms[r["code"]].cast()) == 2
        with pytest.raises(Exception):
            async with websockets.connect("ws://127.0.0.1:%d/ws/%s" % (port, r["code"]), origin="https://evil.example") as w:
                await w.recv()
    run(go())
