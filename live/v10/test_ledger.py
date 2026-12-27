import unittest
from pathlib import Path
from ledger import invoices, read, reconcile


class LedgerTest(unittest.TestCase):
    def setUp(self):
        self.j = Path("v10/trial.beancount").read_text()
        self.a = read("site/net.json")["asset"]
        self.b = read("site/bills10.json")

    def test_exact(self):
        self.assertEqual(invoices(self.j, self.a), self.b)

    def test_errors(self):
        for broken in (
            self.j.replace("0.0090000", "0.00900001"),
            self.j.replace("V10-002", "V10-001"),
            self.j.replace("XLM", "USD"),
            self.j.replace("0.0090000", "0.008", 1),
            'include "outside"\n' + self.j,
        ):
            with self.assertRaises(ValueError):
                invoices(broken, self.a)

    def test_only_paid(self):
        rows = [
            dict(bill=b, hash=str(i) * 64, date="2026-12-27", paid=i == 0)
            for i, b in enumerate(self.b)
        ]
        r = reconcile(self.j, self.b, rows)
        self.assertEqual(r.count("settlement"), 1)
        self.assertEqual(r, reconcile(self.j, self.b, rows))
        with self.assertRaises(ValueError):
            reconcile(self.j, self.b, rows[::-1])


if __name__ == "__main__":
    unittest.main()
