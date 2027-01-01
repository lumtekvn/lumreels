"""Draft caption timing. Run with python edit/test/captions-check.py (standard library only)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "py"))
from lumedit import caption_cards, hook_timeline
from fx.core.timeline import Timeline


class DraftCaptionsTest(unittest.TestCase):
    def cards(self, hook, keep=((0, 5),)):
        words = [
            {"i": 0, "w": "Intro.", "start": 0.2, "end": 0.7},
            {"i": 1, "w": "Try", "start": 2.1, "end": 2.6},
            {"i": 2, "w": "this!", "start": 2.85, "end": 2.95},
        ]
        tl = hook_timeline(Timeline, keep, hook, 5)
        return caption_cards({"captions": {"words": words, "maxWords": 3}, "hook": hook}, tl)

    def test_repeat(self):
        cards = self.cards({"start": 2, "end": 3, "repeat": True})
        self.assertEqual([[w["i"] for w in c["words"]] for c in cards], [[1, 2], [0], [1, 2]])
        self.assertAlmostEqual(cards[0]["start"], 0.1)
        self.assertAlmostEqual(cards[0]["word_out"][1], 0.85)
        self.assertAlmostEqual(cards[2]["word_out"][1], 3.85)

    def test_hook_end_caps_minimum_display_time(self):
        cards = self.cards({"start": 2.5, "end": 3, "repeat": True})
        self.assertEqual([w["i"] for w in cards[0]["words"]], [2])
        self.assertAlmostEqual(cards[0]["end"], 0.5)

    def test_move_without_repeat(self):
        cards = self.cards({"start": 2, "end": 3, "repeat": False}, ((0, 2), (3, 5)))
        self.assertEqual([[w["i"] for w in c["words"]] for c in cards], [[1, 2], [0]])
        self.assertAlmostEqual(cards[0]["word_out"][1], 0.85)
        self.assertLessEqual(cards[0]["end"], 1)

    def test_hook_only_words_are_not_repeated_after_a_cut(self):
        cards = self.cards({"start": 2, "end": 3, "repeat": True}, ((0, 2), (3, 5)))
        self.assertEqual([[w["i"] for w in c["words"]] for c in cards], [[1, 2], [0]])

    def test_no_hook(self):
        cards = self.cards(None)
        self.assertEqual([[w["i"] for w in c["words"]] for c in cards], [[0], [1, 2]])
        self.assertAlmostEqual(cards[1]["word_out"][1], 2.85)


if __name__ == "__main__":
    unittest.main()
