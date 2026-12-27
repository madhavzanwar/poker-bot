"""YOURS TO WRITE: the bot. It plays as Puffer, the pufferfish. The other sea creatures keep their simple rules.

When it plays legal moves (pytest tests/test_bot.py), set READY = True. Load your trained strategy at import time,
not inside decide(), so every move is quick. The server gives up and checks or folds after 8 seconds.
"""
READY = False


def decide(view: dict) -> tuple:
    """Return ("fold", None), ("check", None), ("call", None) or ("raise", total bet on this street).

    view = {
      "hole": ["As", "Td"], "board": ["9c", "8h", "2d"], "street": "flop",
      "pot": 240, "stack": 1860, "bet": 40, "to_call": 60,
      "can_check": False, "can_raise": True, "min_to": 160, "max_to": 1900,
      "sb": 10, "bb": 20, "seat": 0, "button": 1, "players": 2, "rivals": 1,
      "stacks": [1860, 1840], "bets": [40, 100], "folded": [False, False],
      "history": [{"street": "preflop", "seat": 1, "action": "raise", "to": 60}, ...],
    }
    It never contains the other players' cards.
    """
    raise NotImplementedError
