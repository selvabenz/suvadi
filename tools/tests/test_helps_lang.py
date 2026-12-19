"""Tests for tools/build_helps_lang.py: translated Translation Words articles."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import build_helps_lang as bh  # noqa: E402

TAMIL = """
# கிருபை, கிருபையுள்ள 

## வரையறை: 

"கிருபை" என்ற வார்த்தை உதவியைக் குறிக்கிறது.

* [பாவம்](../kt/sin.md) உள்ளவர்களுக்கு இலவசப் பரிசு.

(மேலும் பார்க்க: [இரக்கம்](../kt/mercy.md), [இல்லாதது](../kt/gone.md))

## வேதாகமக் குறிப்புகள்: 

* [அப்போஸ்தலர் 4:32-33](rc://ta/tn/help/act/04/32)

## சொல் தரவு: 

* Strong's: H2580, G5485
"""


class ParseTwLocal(unittest.TestCase):
    def test_keeps_the_article_and_drops_what_the_reader_does_not_show(self):
        title, body, see = bh.parse_tw_local(TAMIL)
        self.assertEqual(title, "கிருபை, கிருபையுள்ள")
        self.assertIn("## வரையறை", body)
        self.assertIn("[பாவம்](tw:sin)", body)
        self.assertNotIn("Strong", body)
        self.assertNotIn("rc://", body)
        self.assertNotIn("மேலும் பார்க்க", body)
        self.assertEqual(see, ["mercy", "gone"])

    def test_headings_closed_with_hashes_and_short_strong_numbers(self):
        md = "# अबीमेलेक #\n\n## तथ्य: ##\n\nराजा था।\n\n## शब्द तथ्य: ##\n\n* Strong's: H40\n"
        title, body, _ = bh.parse_tw_local(md)
        self.assertEqual(title, "अबीमेलेक")
        self.assertEqual(body, "## तथ्य\n\nराजा था।")

    def test_links_to_articles_the_reader_lacks_become_plain_text(self):
        md = "see [a](tw:sin), [b](tw:gone) and [c](ta:figs-metaphor), [d](ta:nope)"
        self.assertEqual(bh.known_links(md, {"sin"}, {"figs-metaphor"}), "see [a](tw:sin), b and [c](ta:figs-metaphor), d")


if __name__ == "__main__":
    unittest.main()
