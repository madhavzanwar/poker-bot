"""Words for hands: "Pair of 9s", "Ace-7 offsuit"."""
WORD = {"T": "10", "J": "Jack", "Q": "Queen", "K": "King", "A": "Ace"}
RANKS = "23456789TJQKA"


def w(card):
    return WORD.get(card[0], card[0])


def made(r):
    a, b = w(r.best[0]), w(r.best[3])
    return ["%s high" % a, "Pair of %ss" % a, "Two pair, %ss and %ss" % (a, w(r.best[2])), "Three %ss" % a, "Straight, %s high" % a,
            "Flush, %s high" % a, "Full house, %ss full of %ss" % (a, b), "Four %ss" % a, "Straight flush, %s high" % a, "Royal flush"][r.category]


def describe(hole, board, evaluate):
    """What the player holds right now, as {name, cat}."""
    if board:
        r = evaluate(hole + board)
        return {"name": made(r), "cat": r.category}
    a, b = sorted(hole, key=lambda c: -RANKS.index(c[0]))
    if a[0] == b[0]:
        return {"name": "Pair of %ss" % w(a), "cat": 1}
    return {"name": "%s-%s %s" % (w(a), w(b), "suited" if a[1] == b[1] else "offsuit"), "cat": 0}
