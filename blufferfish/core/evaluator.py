"""YOURS TO WRITE: which poker hand is better?

Cards are two letters, rank then suit: "As", "Td", "9c". Ranks are 23456789TJQKA, suits are s h d c.
When the tests pass (pytest tests/test_evaluator.py), set READY = True and the site uses this file.
"""
from typing import NamedTuple

READY = False


class Result(NamedTuple):
    score: object      # anything you can compare: a better hand has a bigger score, equal hands have equal scores
    category: int      # 0 high card, 1 pair, 2 two pair, 3 three of a kind, 4 straight, 5 flush, 6 full house, 7 four of a kind, 8 straight flush, 9 royal flush
    best: list         # the five cards used, most important first: a full house is the three, then the pair. A-2-3-4-5 is 5,4,3,2,A


def evaluate(cards: list) -> Result:
    """Best five-card hand out of 5, 6 or 7 cards."""
    raise NotImplementedError
