"""Checks core/evaluator.py. Run:  pytest tests/test_evaluator.py --mine
Without --mine it checks yours only once READY = True, and always checks the stand-in."""
from collections import Counter
from itertools import combinations
import pytest
import core.evaluator, standin.evaluator

DECK = [r + s for r in "23456789TJQKA" for s in "shdc"]


@pytest.fixture(params=["mine", "standin"])
def ev(request):
    if request.param == "mine":
        if not (core.evaluator.READY or request.config.getoption("--mine")):
            pytest.skip("core/evaluator.py is not ready yet")
        return core.evaluator.evaluate
    return standin.evaluator.evaluate


@pytest.mark.parametrize("cards,category,best", [
    ("As Kd 9h 7c 4s 3d 2h", 0, "As Kd 9h 7c 4s"),
    ("9s 9d Ah 7c 4s 3d 2h", 1, "9s 9d Ah 7c 4s"),
    ("Ks Kd 4h 4c 3s 3d 9h", 2, "Ks Kd 4h 4c 9h"),
    ("7s 7d 7h Kc 2s Qd 4h", 3, "7s 7d 7h Kc Qd"),
    ("As 2d 3h 4c 5s Kd Kh", 4, "5s 4c 3h 2d As"),
    ("Ts 9d 8h 7c 6s 5d 2h", 4, "Ts 9d 8h 7c 6s"),
    ("As Js 8s 6s 2s 3s Kd", 5, "As Js 8s 6s 3s"),
    ("3s 3d 3h Ac Ad Kh Kd", 6, "3s 3d 3h Ac Ad"),
    ("3s 3d 3h 8c 8d 8h Kd", 6, "8c 8d 8h 3s 3d"),
    ("Qs Qd Qh Qc 4s 4d Kh", 7, "Qs Qd Qh Qc Kh"),
    ("Ah 2h 3h 4h 5h Kh 9c", 8, "5h 4h 3h 2h Ah"),
    ("Ts Js Qs Ks As 9s 8s", 9, "As Ks Qs Js Ts"),
])
def test_category_and_best_five(ev, cards, category, best):
    r = ev(cards.split())
    assert r.category == category
    assert len(r.best) == 5 and set(r.best) <= set(cards.split())
    assert [c[0] for c in r.best] == [c[0] for c in best.split()]


@pytest.mark.parametrize("better,worse", [
    ("As Ad 9h 7c 4s", "Ks Kd Ah Qc Js"), ("As Ad Kh 7c 4s", "Ah Ac Qh Jc Ts"), ("As Ks Qs Js 9s", "Ah Kh Qh Jh 8h"),
    ("6s 5d 4h 3c 2s", "5s 4d 3h 2c As"), ("Ks Kd 2h 2c 3s", "Qs Qd Jh Jc As"), ("2s 2d 2h 3c 3d", "As Ks Qs Js 9s"),
    ("4s 4d 4h 2c 2d", "3s 3d 3h Ac Ad"), ("Ks Kd 4h 4c 5s", "Kh Kc 4s 4d 3s"),
])
def test_better_hand_has_bigger_score(ev, better, worse):
    assert ev(better.split()).score > ev(worse.split()).score


@pytest.mark.parametrize("a,b", [("As Kd Qh Jc 9s", "Ah Kc Qs Jd 9d"), ("As Kd Qh Jc Ts 2c 3d", "Ah Kc Qs Jd Tc 4h 5h"), ("As Ad Kh Qc Js 3d 2c", "Ah Ac Ks Qd Jh 4d 5c")])
def test_equal_hands_tie(ev, a, b):
    assert ev(a.split()).score == ev(b.split()).score


def test_does_not_change_its_input(ev):
    cards = "Ks Kd 4h 4c 3s 3d 9h".split()
    ev(cards)
    assert cards == "Ks Kd 4h 4c 3s 3d 9h".split()


@pytest.mark.slow
def test_every_five_card_hand(ev):
    """All 2,598,960 hands. The counts are known exactly."""
    got = Counter(ev(list(c)).category for c in combinations(DECK, 5))
    assert [got[i] for i in range(10)] == [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 36, 4]
