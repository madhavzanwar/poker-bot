"""TEMPORARY. Lets the site run before core/evaluator.py exists. Spoilers: write yours before you read this."""
from itertools import combinations
from core.evaluator import Result

V = {r: i for i, r in enumerate("23456789TJQKA", 2)}


def five(cards):
    vals = [V[c[0]] for c in cards]
    order = sorted(cards, key=lambda c: (vals.count(V[c[0]]), V[c[0]]), reverse=True)
    k = [V[c[0]] for c in order]
    shape = sorted((vals.count(v) for v in set(vals)), reverse=True)
    flush = len({c[1] for c in cards}) == 1
    if k == [14, 5, 4, 3, 2]:
        k, order = [5, 4, 3, 2, 1], order[1:] + order[:1]
    straight = shape[0] == 1 and k[0] - k[4] == 4
    cat = (9 if k[0] == 14 else 8) if straight and flush else 7 if shape[0] == 4 else 6 if shape == [3, 2] else 5 if flush else 4 if straight else 3 if shape[0] == 3 else 2 if shape[:2] == [2, 2] else 1 if shape[0] == 2 else 0
    return Result((cat, *k), cat, order)


def evaluate(cards):
    return max((five(c) for c in combinations(cards, 5)), key=lambda r: r.score)
