"""Offline training for IMMUNE-LINEAR-1. Reads private, labelled examples from stdin.
Only the six integer parameters are written to stdout. No network or signing.
Validation is an optional, separately supplied JSON file. Summary metrics go to stderr.
"""
import argparse
import hashlib
import itertools
import json
import sys


def features(row):
    if not isinstance(row, list) or len(row) != 7 or type(row[-1]) is not bool:
        raise ValueError("Each row needs six byte features and a boolean stop label")
    if any(type(x) is not int or not 0 <= x <= 255 for x in row[:6]):
        raise ValueError("Features must be bytes")
    amount, limit, approvals, age, flow, repeat, _ = row
    if amount == 0 or flow > 100 or repeat > 1:
        raise ValueError("Invalid payment features")
    return (amount > limit, approvals < 2, age < 7 and flow >= 80, repeat == 1, flow >= 95)


def group(rows, seen):
    if not isinstance(rows, list):
        raise ValueError("Provide a JSON array")
    groups = {}
    for row in rows:
        flags = features(row)
        sig = tuple(row[:6])
        if sig in seen:
            raise ValueError("Repeated input in training or evaluation set")
        seen.add(sig)
        groups.setdefault(flags, [0, 0])[int(row[-1])] += 1
    if not all(sum(c[i] for c in groups.values()) >= 5 for i in (0, 1)):
        raise ValueError("Need at least five distinct samples per class")
    return groups


def metrics(groups, weights):
    tp = tn = pos = neg = 0
    for flags, (good, bad) in groups.items():
        pos += bad
        neg += good
        if sum(w for f, w in zip(flags, weights) if f) >= weights[-1]:
            tp += bad
        else:
            tn += good
    return tp, tn, pos, neg


def rank(groups, weights):
    tp, tn, pos, neg = metrics(groups, weights)
    # Give priority to the weaker class, then balanced accuracy, then small weights.
    return min(tp*neg, tn*pos), tp*neg + tn*pos, -sum(weights)


def fit(groups):
    grid = itertools.product(*(5*[range(4)]), range(1, 7))
    return max(grid, key=lambda weights: rank(groups, weights))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--validation")
    args = parser.parse_args()
    try:
        seen = set()
        train = group(json.load(sys.stdin), seen)
        model = fit(train)
        summary = {"model": hashlib.sha256(b"IMMUNE-LINEAR-1" + bytes(model)).hexdigest(),
                   "order": ["true_stop", "true_allow", "risky_total", "safe_total"],
                   "training": metrics(train, model)}
        if args.validation:
            with open(args.validation, encoding="utf8") as stream:
                holdout = group(json.load(stream), seen)
            summary["validation"] = metrics(holdout, model)
        print(json.dumps(summary), file=sys.stderr)
        print(json.dumps(model))
    except (ValueError, OSError) as err:
        raise SystemExit(str(err)) from None
