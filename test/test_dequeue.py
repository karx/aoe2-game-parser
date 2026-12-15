"""Dequeue marking in tools/extract.py. Run: venv\\Scripts\\python -m unittest test.test_dequeue"""
import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'tools'))
import extract


class Dequeue(unittest.TestCase):
    def test_claims_most_recent_queue_on_that_building(self):
        a = dict(t=8000, k='DE_QUEUE', name='Villager', c='vil', n=1)
        b = dict(t=9000, k='DE_QUEUE', name='Spearman', c='mil', n=3)
        queued = {805: [a, b]}
        row = dict(t=28422, k='SPECIAL', order=4, slot=0)
        extract.claim_dequeue(queued, row, [805])
        self.assertEqual((row['dq'], row['dq_unit'], row['dq_n']), (1, 'Spearman', 1))
        self.assertEqual((b['n'], b['n0']), (2, 3))        # one unit off the entry, original kept
        extract.claim_dequeue(queued, dict(k='SPECIAL'), [805])
        extract.claim_dequeue(queued, dict(k='SPECIAL'), [805])
        self.assertEqual(b['n'], 0)
        self.assertEqual(queued[805], [a])                 # a spent entry is never claimed again

    def test_unknown_building_is_still_a_dequeue(self):
        row = dict(t=1, k='SPECIAL', order=4, slot=0)
        extract.claim_dequeue({}, row, [999])
        self.assertEqual(row['dq'], 1)
        self.assertNotIn('dq_unit', row)


if __name__ == '__main__':
    unittest.main()
