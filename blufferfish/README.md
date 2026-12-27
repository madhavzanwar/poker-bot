# Blufferfish

Play Texas Hold'em against a bot that learns to bluff, or send one link and play with friends. Play chips only.

## Run it

```bash
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
uvicorn server.main:app --reload
```

Open http://localhost:8000. Two browser tabs are two different players, so you can test rooms alone.

## What is where

| Folder | What it does |
| --- | --- |
| `core/` | **The poker brain, written by hand.** Evaluator, betting engine, bot. Empty until written |
| `standin/` | Temporary versions, so the site runs before `core/` is finished. Contains spoilers |
| `server/` | Rooms, invites, timers, reconnecting, and running each hand (FastAPI, WebSockets) |
| `web/` | The site. Plain HTML, CSS and JavaScript, no build step |
| `tests/` | Judges `core/`, and checks the server with real connections |

## Writing the core

Each file in `core/` explains exactly what goes in and what must come out. Work in this order:

1. `core/evaluator.py`, then `pytest tests/test_evaluator.py --mine -x`
2. `core/engine.py`, then `pytest tests/test_engine.py --mine -x`
3. `core/bot.py`, then `pytest tests/test_bot.py --mine -x`

When a file passes, set `READY = True` in it. The site uses it from the next start, and the start-up log says which parts are yours.
If your code crashes during a game, the server prints the error, cancels that hand and gives everyone their chips back.

Your bot plays as **Puffer**. Measure it with `python -m tests.duel 2000`, in big blinds per 100 hands.
Save hands to train on with `HAND_LOG=hands.jsonl uvicorn server.main:app`. The file holds everyone's cards but no names.

## Put it online

`Dockerfile` runs anywhere that runs containers. `render.yaml` sets up Render: New, Blueprint, pick the repo.

- Run **one** instance with **one** worker. Rooms live in memory, so a restart closes them.
- Site hosted somewhere else? Set `server` in `web/js/config.js`, and `ALLOWED_ORIGINS=https://your-site.com` on the server.

## Messages

Page to server: `join`, `seen`, `action {action, to}`, `show {cards}`, `rebuy`, `back`, `say`, `leave`; host only: `start`, `add_bot`, `kick`, `showBots`; solo games only: `pause`, `speed`.

Server to page: `welcome`, `room`, `sync`, `seats`, then per hand `hand_start`, `blind`, `deal`, `hint`, `turn`, `action`, `refund`, `collect`, `street`, `reveal`, `odds`, `showdown`, `win`, `peek`, `may_show`, `show`, `hand_end`. Events with a number `n` are answered with `seen`, so the dealer waits for slow screens.

## Useful open source

[OpenSpiel](https://github.com/google-deepmind/open_spiel) (reference CFR), [PokerKit](https://github.com/uoftcprg/pokerkit) (rules to compare your engine with), [RLCard](https://github.com/datamllab/rlcard) (card game environments).

## Credits

Court cards and Ace of Spades: Byron Knoll's Vector Playing Cards, public domain. Fonts: Bagel Fat One, Figtree, Rokkitt.
