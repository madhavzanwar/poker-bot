"""TEMPORARY for Puffer (write core/bot.py), and the everyday rules for the other sea creatures."""
import random
from .evaluator import evaluate

#            name      plays hands, bets hard, bluffs
STYLE = {"puffer": (.52, .66, .42), "shark": (.32, .82, .24), "crab": (.14, .42, .05), "whale": (.82, .56, .3),
         "guppy": (.8, .1, .03), "eel": (.74, .92, .62), "turtle": (.3, .3, .08)}
DECK = [r + s for r in "23456789TJQKA" for s in "shdc"]


def equity(hole, board, rivals, runs=110):
    left, won = [c for c in DECK if c not in hole and c not in board], 0
    for _ in range(runs):
        x = random.sample(left, 5 - len(board) + 2 * rivals)
        full = board + x[2 * rivals:]
        me = evaluate(hole + full).score
        them = [evaluate(x[2 * r:2 * r + 2] + full).score for r in range(rivals)]
        if me >= max(them):
            won += 1 / (1 + them.count(me))
    return won / runs


def decide(v, name="puffer"):
    loose, aggro, bluff = STYLE[name]
    n = max(1, min(v["rivals"], 3))
    e, fair, roll = equity(v["hole"], v["board"], n), 1 / (n + 1), random.random()
    edge, call, pot = (e - fair) / (1 - fair), v["to_call"], v["pot"]

    def size():
        to = round((v["bet"] + call + random.choice([.5, .75, 1]) * (pot + call)) / v["sb"]) * v["sb"]
        return "raise", v["max_to"] if to > v["max_to"] * .75 else max(v["min_to"], min(v["max_to"], to))
    if call == 0:
        if v["can_raise"] and (edge > .28 - loose * .12 and roll < .35 + aggro * .6 or edge < .1 and roll < bluff * .5):
            return size()
        return "check", None
    price = call / (pot + call)
    if v["can_raise"] and (edge > .5 and roll < aggro * .85 or edge < .2 and price < .4 and roll < bluff * .16):
        return size()
    need = price + .16 - loose * .24 + min(.16, call / (v["bb"] * 200))
    return ("call" if e > need else "fold"), None
