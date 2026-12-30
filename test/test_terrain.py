"""Terrain names -> the map's ground classes. Run: venv/Scripts/python test/test_terrain.py"""
import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
import extract as X


class Terrain(unittest.TestCase):
    def cls(self, name):
        ids = [int(k) for k in X.TERR if X.name_of(X.TERR, k) == name]
        self.assertTrue(ids, name)
        return {X.terr_class(i) for i in ids}

    def test_ground_cover_is_not_forest(self):
        for n in ('Jungle Grass', 'NEW Leaves, Jungle', 'Dry Grass'):
            self.assertEqual(self.cls(n), {0}, n)

    def test_trees_are_forest(self):
        for n in ('Pine Forest', 'Forest, Autumn', 'Show Autumn'):
            self.assertEqual(self.cls(n), {1}, n)


if __name__ == '__main__':
    unittest.main()
