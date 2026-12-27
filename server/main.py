"""Start with:  uvicorn server.main:app --reload   then open http://localhost:8000"""
import asyncio, json, logging, os, time
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlparse
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, model_validator
from .pieces import yours
from .rooms import BOTS, MAX_ROOMS, Room, rooms, sweep

logging.basicConfig(level=logging.INFO)
# Only needed when the website is hosted somewhere else than this server, for example "https://my-site.com"
ALLOWED = [x.strip() for x in os.getenv("ALLOWED_ORIGINS", "").split(",") if x.strip()]


@asynccontextmanager
async def life(app):
    for part, ok in yours.items():
        logging.getLogger("poker").info("%-9s %s", part, "yours (core/)" if ok else "stand-in, waiting for core/%s.py" % part)
    t = asyncio.create_task(sweep())
    yield
    t.cancel()
    for r in list(rooms.values()):
        r.close()

app = FastAPI(lifespan=life, docs_url=None, redoc_url=None, openapi_url=None)
if ALLOWED:
    app.add_middleware(CORSMiddleware, allow_origins=ALLOWED, allow_methods=["GET", "POST"], allow_headers=["content-type"])


class NewRoom(BaseModel):
    title: str = Field("", max_length=24)
    seats: int = Field(6, ge=2, le=8)
    sb: int = Field(10, ge=1, le=500_000)
    bb: int = Field(20, ge=2, le=1_000_000)
    buyIn: int = Field(2000, ge=10, le=1_000_000_000)
    timer: int = Field(25, ge=0, le=120)
    bots: list[str] = Field([], max_length=7)
    showBots: bool = True
    solo: bool = False

    @model_validator(mode="after")
    def fits(self):
        if self.sb > self.bb or self.buyIn < self.bb * 5:
            raise ValueError("The buy-in must be at least 5 big blinds, and the small blind no more than the big blind")
        self.bots = [b for b in dict.fromkeys(self.bots) if b in BOTS][:self.seats - 1]
        return self


recent = {}


@app.post("/api/rooms")
async def create(o: NewRoom, request: Request):
    ip, now = request.client.host if request.client else "?", time.monotonic()
    recent[ip] = [t for t in recent.get(ip, []) if now - t < 60]
    if len(recent[ip]) >= 20 or len(rooms) >= MAX_ROOMS:
        raise HTTPException(429, "Too many new rooms. Try again in a minute.")
    recent[ip].append(now)
    if len(recent) > 5000:
        recent.clear()
    r = Room(o)
    return {"code": r.code, "token": r.host_key}


@app.get("/api/rooms/{code}")
async def look(code: str):
    r = rooms.get(code.upper())
    if not r or r.solo:
        raise HTTPException(404, "No such room")
    return {"code": r.code, "title": r.title, "blinds": [r.sb, r.bb], "buyIn": r.buy_in, "timer": r.timer, "taken": len(r.cast()), "max": r.max, "names": [s["name"] for s in r.cast()]}


@app.get("/api/status")
async def status():
    return {"ok": True, "yours": yours}


@app.websocket("/ws/{code}")
async def play(ws: WebSocket, code: str):
    origin = ws.headers.get("origin")
    if origin and origin not in ALLOWED and urlparse(origin).netloc != ws.headers.get("host"):
        return await ws.close(1008)
    await ws.accept()
    r, p = rooms.get(code.upper()), None

    async def refuse(why):
        await ws.send_json({"type": "refused", "why": why})
        await ws.close(4004)
    writer = None
    try:
        hello = json.loads(await asyncio.wait_for(ws.receive_text(), 10))
        if not isinstance(hello, dict) or hello.get("type") != "join":
            return await ws.close(1008)
        if not r:                                          # answered only after their hello, so the reply cannot get lost
            return await refuse("closed")
        token = hello.get("token")
        p, why = r.join(hello.get("name"), hello.get("avatar"), token if isinstance(token, str) else None)
        if not p:
            return await refuse(why)
        old, p.ws, p.queue, p.seen, p.slow = p.ws, ws, asyncio.Queue(600), r.n, 0
        if old:
            asyncio.create_task(old.close(4000))           # the same player opened the room in another tab
        if r.solo:
            r.paused = False
        queue = p.queue

        async def write():
            while True:
                await ws.send_text(await queue.get())
        writer = asyncio.create_task(write())
        p.send({"type": "welcome", "id": p.id, "token": p.token, "code": r.code})
        r.changed()
        if r.task:
            p.send(r.snapshot(p))
        budget, last = 60.0, time.monotonic()
        while True:
            text = await ws.receive_text()
            now = time.monotonic()
            budget, last = min(60.0, budget + (now - last) * 20), now
            budget -= 1
            if budget < 0 or len(text) > 2000:
                await ws.close(1008)
                break
            m = json.loads(text)
            if isinstance(m, dict):
                r.receive(p, m)
            if p.left:
                await asyncio.sleep(.2)
                await ws.close(4001)
                break
    except (WebSocketDisconnect, RuntimeError, ValueError, TypeError, asyncio.TimeoutError):
        pass
    finally:
        if writer:
            writer.cancel()
        if p and p.ws is ws:
            p.ws = p.queue = None
            p.dropped = time.monotonic()
            r.changed()


app.mount("/", StaticFiles(directory=Path(__file__).parent.parent / "web", html=True))
