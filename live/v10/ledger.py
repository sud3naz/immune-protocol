"""Offline Beancount adapter. Run from live/ with a dedicated payable export."""

import json, re, sys
from decimal import Decimal
from pathlib import Path
from beancount import loader
from beancount.core import data


def parse(text):
    if re.search(r"(?im)^\s*(include|plugin|option)\b", text):
        raise ValueError("Only standalone books supported")
    rows, errors, _ = loader.load_string(text)
    if errors:
        raise ValueError(str(errors))
    return rows


def invoices(text, asset):
    out, seen = [], set()
    for row in parse(text):
        if isinstance(row, data.Open):
            continue
        if (
            not isinstance(row, data.Transaction)
            or row.flag != "*"
            or row.narration != "invoice"
            or len(row.postings) != 2
        ):
            raise ValueError("Expected posted vendor invoices only")
        a, b = row.postings
        if (a.account, b.account) != (
            "Expenses:Services",
            "Liabilities:Payable",
        ) or any(p.cost or p.price or p.units.currency != "XLM" for p in (a, b)):
            raise ValueError("Wrong postings or currency")
        value = a.units.number * Decimal(10000000)
        if value <= 0 or value != int(value) or a.units.number != -b.units.number:
            raise ValueError("Invalid precision or amount")
        key = (row.payee, row.meta["invoice"])
        if key in seen or any(not re.fullmatch("[A-Z0-9-]{1,48}", k) for k in key):
            raise ValueError("Duplicate or invalid invoice")
        seen.add(key)
        out.append(
            dict(
                supplier=key[0],
                invoice=key[1],
                nonce=row.meta["nonce"],
                to=row.meta["recipient"],
                amount=str(int(value)),
                until=int(row.meta["until"]),
                asset=asset,
            )
        )
    if not out:
        raise ValueError("Empty journal")
    return out


def read(p):
    return json.loads(Path(p).read_text())


def reconcile(text, bills, outcomes):
    if len(outcomes) != len(bills):
        raise ValueError("Incomplete reconciliation")
    entries = []
    for bill, result in zip(bills, outcomes):
        if (
            bill != result["bill"]
            or type(result["paid"]) != bool
            or not re.fullmatch("[a-f0-9]{64}", result["hash"])
        ):
            raise ValueError("Unbound audit")
        if result["paid"]:
            amount = Decimal(bill["amount"]) / 10000000
            entries.append(f"""{result["date"]} * "{bill["supplier"]}" "settlement"
  invoice: "{bill["invoice"]}"
  stellar: "{result["hash"]}"
  Liabilities:Payable  {amount:.7f} XLM
  Assets:Stellar  -{amount:.7f} XLM
""")
    journal = "\n".join(entries)
    parse(text + "\n" + journal)
    return journal


if __name__ == "__main__":
    export = sys.argv[1:2] in (["export"], ["single"])
    text = Path(sys.argv[2] if export else "v10/trial.beancount").read_text()
    bills = invoices(text, read("site/net.json")["asset"])
    if export:
        matches = [b for b in bills if b["invoice"] == sys.argv[3]]
        if len(matches) != 1:
            raise ValueError("Missing or ambiguous bill")
        if sys.argv[1] == "single":
            print(reconcile(text, matches, json.load(sys.stdin)), end="")
        else:
            print(json.dumps(matches[0]))
    elif len(sys.argv) == 1:
        print(json.dumps(bills, indent=2))
    else:
        if bills != read("site/bills10.json"):
            raise ValueError("Book snapshot changed")
        if sys.argv[1] == "post":
            Path("v10/settlements.beancount").write_text(
                reconcile(text, bills, json.load(sys.stdin))
            )
        else:
            print(json.dumps(bills[int(sys.argv[1])]))
