"""Picks your code from core/ when it says READY, and the stand-in otherwise."""
import core.bot, core.engine, core.evaluator
import standin.bots, standin.engine, standin.evaluator

yours = {"evaluator": core.evaluator.READY, "engine": core.engine.READY, "bot": core.bot.READY}
evaluate = (core.evaluator if core.evaluator.READY else standin.evaluator).evaluate
Hand = (core.engine if core.engine.READY else standin.engine).Hand


def decide(name, view):
    return core.bot.decide(view) if name == "puffer" and core.bot.READY else standin.bots.decide(view, name)
