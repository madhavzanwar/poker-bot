"""YOURS TO WRITE: the rules of one hand of No-Limit Hold'em.

No networking, timers or drawing here: the server calls these methods and tells the players what happened.
Seats are numbers, 0 to n-1, going clockwise. When the tests pass (pytest tests/test_engine.py), set READY = True.
"""
READY = False


class Hand:
    # The server reads these. Keep them up to date.
    stacks: list       # chips behind, per seat
    bets: list         # chips bet on this street, per seat
    folded: list       # True or False per seat
    allin: list        # True or False per seat
    hole: list         # two cards per seat
    board: list        # 0, 3, 4 or 5 cards
    blinds: list       # what was posted: [(seat, amount, "small blind"), (seat, amount, "big blind")]

    def __init__(self, stacks: list, button: int, sb: int, bb: int, deck: list):
        """Post the blinds and deal two cards each, one at a time, starting left of the button.

        deck[0] is the top card. With two players the button posts the small blind and acts first before the flop.
        """
        raise NotImplementedError

    @property
    def pot(self) -> int:
        """Every chip in the middle, this street's bets included."""
        raise NotImplementedError

    @property
    def to_act(self):
        """The seat that must act now, or None when this betting round is finished."""
        raise NotImplementedError

    @property
    def over(self) -> bool:
        """True when everyone but one player has folded."""
        raise NotImplementedError

    def legal(self) -> dict:
        """What the player to act may do.

        {"to_call": 40, "can_check": False, "can_raise": True, "min_to": 100, "max_to": 980}
        min_to and max_to are total bets on this street. max_to is all-in. An all-in may be smaller than a full raise,
        and then players who already acted may call or fold but not raise again.
        """
        raise NotImplementedError

    def act(self, action: str, to: int = None) -> str:
        """Apply "fold", "check", "call" or "raise" (up to a total of `to`) for the player to act.

        Return what it was: "fold", "check", "call", "bet" (first bet of the street) or "raise".
        The server only sends moves that legal() allows.
        """
        raise NotImplementedError

    def end_round(self):
        """Close the betting round: hand back an uncalled bet and set all bets to 0.

        Return (seat, amount) for the chips handed back, or None.
        """
        raise NotImplementedError

    def next_street(self) -> list:
        """Burn one card, deal the flop, turn or river, start its betting round. Return the new cards."""
        raise NotImplementedError

    def pots(self) -> list:
        """The main pot first, then side pots: [(amount, [seats that can win it]), ...]."""
        raise NotImplementedError

    def settle(self, evaluate) -> list:
        """Pay the winners into stacks. `evaluate` is your evaluator.

        Return one entry per pot, as in pots(): [(amount, [(seat, amount won), ...]), ...].
        Split pots evenly. Odd chips go one each to the winners closest to the left of the button.
        """
        raise NotImplementedError
