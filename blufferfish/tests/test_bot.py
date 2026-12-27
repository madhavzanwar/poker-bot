"""Checks that core/bot.py plays legal, quick moves. It cannot tell you whether the bot is good:
for that, play thousands of hands against the stand-ins with  python -m tests.duel"""
import random, time
import pytest
import core.bot, standin.bots
from standin.engine import Hand
from standin.evaluator import evaluate


@pytest.fixture(params=["mine", "standin"])
def decide(request):
    if request.param == "mine":
        if not (core.bot.READY or request.config.getoption("--mine")):
            pytest.skip("core/bot.py is not ready yet")
        return core.bot.decide
    return standin.bots.decide


def view(h, i, street, history, button):
    return {**h.legal(), "hole": list(h.hole[i]), "board": list(h.board), "street": street, "pot": h.pot, "stack": h.stacks[i], "bet": h.bets[i], "sb": 10, "bb": 20,
            "seat": i, "button": button, "players": len(h.stacks), "rivals": sum(not f for f in h.folded) - 1, "stacks": list(h.stacks), "bets": list(h.bets), "folded": list(h.folded), "history": list(history)}


def one_hand(players, stacks, button, rng):
    deck = [r + s for r in "23456789TJQKA" for s in "shdc"]; rng.shuffle(deck)
    h, history = Hand(stacks, button, 10, 20, deck), []
    for k, street in enumerate(["preflop", "flop", "turn", "river"]):
        if k:
            h.next_street()
        while h.to_act is not None:
            i, L = h.to_act, h.legal()
            action, to = players[i](view(h, i, street, history, button))
            assert action in ("fold", "check", "call", "raise"), action
            assert action != "check" or L["can_check"], "checked when there was a bet to call"
            assert action != "raise" or (L["can_raise"] and L["min_to"] <= to <= L["max_to"]), "illegal raise to %s: %s" % (to, L)
            h.act("check" if action == "call" and L["can_check"] else action, to)
            history.append({"street": street, "seat": i, "action": action, "to": h.bets[i]})
        h.end_round()
        if h.over:
            break
    h.settle(evaluate)
    return h.stacks


def test_legal_and_quick(decide):
    rng, slowest = random.Random(1), 0

    def timed(v):
        nonlocal slowest
        t = time.perf_counter(); a = decide(v); slowest = max(slowest, time.perf_counter() - t)
        return a
    for k in range(25):
        one_hand([timed, timed], [rng.choice([100, 400, 2000])] * 2, k % 2, rng)
    assert slowest < 2, "one move took %.1f seconds" % slowest
