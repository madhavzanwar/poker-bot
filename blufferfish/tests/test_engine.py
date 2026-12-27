"""Checks core/engine.py. Run:  pytest tests/test_engine.py --mine"""
import random
import pytest
import core.engine, standin.engine, standin.evaluator

DECK = [r + s for r in "23456789TJQKA" for s in "shdc"]


@pytest.fixture(params=["mine", "standin"])
def Hand(request):
    if request.param == "mine":
        if not (core.engine.READY or request.config.getoption("--mine")):
            pytest.skip("core/engine.py is not ready yet")
        return core.engine.Hand
    return standin.engine.Hand


def evaluate(cards):                                       # a separate evaluator, so this file tests the engine alone
    return standin.evaluator.evaluate(cards)


def deck(top=""):
    top = top.split()
    return top + [c for c in DECK if c not in top]


def play(h, moves):
    for m in moves.split():
        a, _, to = m.partition(":")
        h.act(a, int(to) if to else None)


def test_blinds_and_dealing_three_players(Hand):
    d = deck()
    h = Hand([1000] * 3, 0, 10, 20, d)
    assert list(map(tuple, h.blinds)) == [(1, 10, "small blind"), (2, 20, "big blind")]
    assert list(h.stacks) == [1000, 990, 980] and list(h.bets) == [0, 10, 20] and h.pot == 30
    assert [list(x) for x in h.hole] == [[d[2], d[5]], [d[0], d[3]], [d[1], d[4]]]
    assert h.to_act == 0 and not h.over
    assert h.legal() == {"to_call": 20, "can_check": False, "can_raise": True, "min_to": 40, "max_to": 1000}


def test_heads_up_button_is_small_blind(Hand):
    h = Hand([500, 500], 1, 10, 20, deck())
    assert [tuple(b)[0] for b in h.blinds] == [1, 0] and h.to_act == 1
    play(h, "call check")
    assert h.to_act is None
    h.end_round(); h.next_street()
    assert h.to_act == 0                                   # after the flop the button acts last


def test_big_blind_may_raise_after_calls(Hand):
    h = Hand([1000] * 3, 0, 10, 20, deck())
    play(h, "call call")
    assert h.to_act == 2 and h.legal()["can_check"] and h.legal()["can_raise"]
    assert h.act("raise", 60) == "raise"
    assert h.to_act == 0


def test_streets_burn_one_card(Hand):
    d = deck()
    h = Hand([1000] * 2, 0, 10, 20, d)
    play(h, "call check"); h.end_round()
    assert h.next_street() == d[5:8]                       # d[4] is burned
    play(h, "check check"); h.end_round()
    assert h.next_street() == [d[9]]
    play(h, "check check"); h.end_round()
    assert h.next_street() == [d[11]] and list(h.board) == d[5:8] + [d[9], d[11]]


def test_first_bet_is_called_bet_and_sets_the_minimum_raise(Hand):
    h = Hand([1000] * 2, 0, 10, 20, deck())
    play(h, "call check"); h.end_round(); h.next_street()
    assert h.legal()["min_to"] == 20
    assert h.act("raise", 50) == "bet"
    assert h.legal()["min_to"] == 100
    assert h.act("raise", 180) == "raise"
    assert h.legal()["min_to"] == 310                      # 180 + the last raise of 130


def test_everyone_folds(Hand):
    h = Hand([1000] * 3, 0, 10, 20, deck())
    play(h, "raise:60 fold fold")
    assert h.over and h.to_act is None
    assert tuple(h.end_round()) == (0, 40)                 # nobody called the last 40
    assert h.pot == 50
    assert [(a, list(map(tuple, w))) for a, w in h.settle(evaluate)] == [(50, [(0, 50)])]
    assert list(h.stacks) == [1030, 990, 980]


def test_short_all_in_does_not_reopen_raising(Hand):
    h = Hand([1000, 1000, 1000, 130], 0, 10, 20, deck())   # seat 3 acts first and has 130
    play(h, "call raise:100 fold fold")
    assert h.to_act == 3 and h.legal()["min_to"] == 130 and h.legal()["max_to"] == 130
    play(h, "raise:130")
    assert h.allin[3]
    L = h.legal() if h.to_act is not None else None
    assert h.to_act == 0 and L["to_call"] == 30 and not L["can_raise"]


def test_full_all_in_reopens_raising(Hand):
    h = Hand([1000, 1000, 1000, 300], 0, 10, 20, deck())
    play(h, "call raise:100 call fold raise:300")
    assert h.to_act == 0 and h.legal()["can_raise"] and h.legal()["min_to"] == 500


def test_never_pays_more_than_a_rival_can_match(Hand):
    h = Hand([1000, 200], 0, 10, 20, deck())
    play(h, "raise:1000")
    assert h.legal()["to_call"] == 180
    play(h, "call")
    assert h.to_act is None and tuple(h.end_round()) == (0, 800) and h.pot == 400


def test_short_blind(Hand):
    h = Hand([1000, 1000, 5], 0, 10, 20, deck())
    assert tuple(h.blinds[1]) == (2, 5, "big blind") and h.allin[2]
    assert h.to_act == 0 and h.legal()["to_call"] == 20


#   seats: 0 button, 1 small blind, 2 big blind. Dealing starts at seat 1.
def test_side_pots(Hand):
    #            1  2  0  1  2  0 | burn flop      | burn turn | burn river
    d = deck("Ks Qs As Kd Qd Ad 2c 7h 8h 3d 2d 4c 2s 9s")
    h = Hand([100, 300, 1000], 0, 10, 20, d)
    play(h, "raise:100 raise:300 call")
    h.end_round()
    assert [(a, sorted(s)) for a, s in h.pots()] == [(300, [0, 1, 2]), (400, [1, 2])]
    for _ in range(3):
        h.next_street()
        assert h.to_act is None
        h.end_round()
    paid = [(a, [tuple(x) for x in w]) for a, w in h.settle(evaluate)]
    assert paid == [(300, [(0, 300)]), (400, [(1, 400)])]
    assert list(h.stacks) == [300, 400, 700]


def test_split_pot_odd_chip_goes_left_of_the_button(Hand):
    d = deck("2s 3s 2h 3h 4d 5d 4c As Ks Qd 5h Jd 5c Td")   # the board is a straight: everyone ties
    h = Hand([1000, 1000, 1000], 0, 5, 11, d)
    play(h, "call fold check")                             # pot 27: seat 1 folded its 5
    h.end_round()
    for _ in range(3):
        h.next_street(); play(h, "check check"); h.end_round()
    assert h.pot == 27
    assert [tuple(x) for x in h.settle(evaluate)[0][1]] == [(2, 14), (0, 13)]


def test_random_hands_never_lose_a_chip(Hand):
    rng = random.Random(4)
    for _ in range(1500):
        n = rng.randint(2, 8)
        start = [rng.choice([3, 15, 40, 200, 1000, 5000]) for _ in range(n)]
        d = DECK[:]; rng.shuffle(d)
        h = Hand(start, rng.randrange(n), 10, 20, d)
        for street in range(4):
            if street:
                h.next_street()
            steps = 0
            while h.to_act is not None:
                i, L = h.to_act, h.legal()
                assert not h.folded[i] and not h.allin[i]
                assert L["can_check"] == (L["to_call"] == 0) and 0 <= L["to_call"] <= h.stacks[i]
                if L["can_raise"]:
                    assert L["min_to"] <= L["max_to"] == h.bets[i] + h.stacks[i]
                pick = rng.random()
                if pick < .3 and L["can_raise"]:
                    h.act("raise", rng.choice([L["min_to"], L["max_to"], rng.randint(L["min_to"], L["max_to"])]))
                elif pick < .45 and not L["can_check"]:
                    h.act("fold")
                else:
                    h.act("check" if L["can_check"] else "call")
                assert min(h.stacks) >= 0 and sum(h.stacks) + h.pot == sum(start)
                steps += 1
                assert steps < 400
            h.end_round()
            assert sum(h.stacks) + h.pot == sum(start) == sum(h.stacks) + sum(a for a, _ in h.pots())
            if h.over:
                break
        h.settle(evaluate)
        assert sum(h.stacks) == sum(start)
