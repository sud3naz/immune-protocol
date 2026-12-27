import unittest,json
from pathlib import Path
from score import load,score
d=Path(__file__).parent
class Scores(unittest.TestCase):
    def setUp(self):
        self.l=load(d/'labels.json')
        self.p=load(d/'predictions.json')
    def test_fixture(self):
        r=score(self.l,self.p,"model-1")
        self.assertTrue(r["eligible"])
        self.assertEqual(r["points"],8636)
    def test_missing_and_late(self):
        del self.p["c1"]
        self.p["c24"]["recorded"]=201
        h=score(self.l,self.p,"model-1")["history"]
        self.assertEqual((h['offline_bad'],h['offline_good']),(1,1))
    def test_wrong_model(self):
        with self.assertRaises(ValueError):score(self.l,self.p,"new-version")
    def test_lookahead(self):
        self.l['c1']['released']=150
        with self.assertRaises(ValueError):score(self.l,self.p,"model-1")
    def test_always_allow(self):
        for p in self.p.values():p['vote']='allow'
        self.assertFalse(score(self.l,self.p,"model-1")['eligible'])
if __name__=='__main__':unittest.main()
