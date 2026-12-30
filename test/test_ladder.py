"""Ratings from the replay's closing leaderboard block. Run: venv/Scripts/python test/test_ladder.py"""
import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from extract import ladder_block

RM = {'id': 3, 'players': [{'number': 1, 'rank': -1, 'rating': 1414}, {'number': 0, 'rank': 5998, 'rating': 1383}]}
EW = {'id': 13, 'players': [{'number': 0, 'rank': 458, 'rating': 1243}, {'number': 1, 'rank': 3, 'rating': 1292}]}


class Ladder(unittest.TestCase):
    def test_random_map(self):
        self.assertEqual(ladder_block([RM]), {'id': 3, 'name': 'RM 1v1', 'players': [
            {'n': 1, 'rating': 1383, 'rank': 5998}, {'n': 2, 'rating': 1414, 'rank': None}]})

    def test_other_ladder_wins_over_random_map(self):
        self.assertEqual(ladder_block([RM, EW])['name'], 'EW 1v1')
        self.assertEqual(ladder_block([EW, RM])['players'][1]['rating'], 1292)

    def test_nothing_recorded(self):
        self.assertIsNone(ladder_block(None))
        self.assertIsNone(ladder_block([{'id': 3, 'players': []}]))


if __name__ == '__main__':
    unittest.main()
