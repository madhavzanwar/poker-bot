"""How good is your bot? Heads-up against each stand-in.   python -m tests.duel [hands]
bb/100 is big blinds won per 100 hands: the usual way to measure a poker player. Luck is large, so read the error too."""
import random, sys
import core.bot, standin.bots
from .test_bot import one_hand

if __name__ == "__main__":
    if not core.bot.READY:
        sys.exit("Write core/bot.py and set READY = True first.")
    hands, rng = int(sys.argv[1]) if len(sys.argv) > 1 else 1000, random.Random()
    for name in standin.bots.STYLE:
        won = []
        for k in range(hands):
            end = one_hand([core.bot.decide, lambda v: standin.bots.decide(v, name)], [400, 400], k % 2, rng)
            won.append((end[0] - 400) / 20)
        mean = sum(won) / hands
        err = 1.96 * (sum((x - mean) ** 2 for x in won) / hands / hands) ** .5
        print("vs %-7s %+7.0f bb/100  (give or take %.0f)" % (name, 100 * mean, 100 * err))
