"""Fit on train only. Input consists of per-payload accounting and Nomic features."""
import json
import sys
import time
from pathlib import Path

import numpy as np
import scipy
import sklearn
from scipy.sparse import hstack
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import fbeta_score
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

# Hidden train labels are used as targets only. Vendor is a grouping variable.
base = Path(__file__).resolve().parent
train = json.loads((base / "dataset-train.json").read_text())
y = np.array([row["hidden"]["label"] != "ALLOW" for row in train])
groups = np.array([row["payload"]["vendor_token"] for row in train])
data = json.load(sys.stdin)
assert len(y) == len(data["train"]) == 240 and len(data["test"]) == 300
columns = list(data["train"][0]["numbers"])


def features(rows):
    assert all(list(row["numbers"]) == columns for row in rows)
    return (np.array([list(row["numbers"].values()) for row in rows]),
            np.array([row["text"] for row in rows]))


x, text = features(data["train"])


def fit(indices):
    # Fit a fresh vocabulary and both calibrators within each outer split.
    tfidf = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), sublinear_tf=True)
    words = tfidf.fit_transform(text[indices])
    values, target = x[indices], y[indices]
    cv = list(GroupKFold(3).split(values, target, groups[indices]))
    tree = CalibratedClassifierCV(
        HistGradientBoostingClassifier(max_iter=70, min_samples_leaf=4,
                                       l2_regularization=0.5, random_state=13),
        method="sigmoid", cv=cv, ensemble=True).fit(values, target)
    linear = CalibratedClassifierCV(
        make_pipeline(StandardScaler(with_mean=False),
                      LogisticRegression(max_iter=800, C=0.2, solver="liblinear", random_state=13)),
        method="sigmoid", cv=cv, ensemble=True).fit(hstack([values, words]).tocsr(), target)

    def predict(values, messages):
        combined = hstack([values, tfidf.transform(messages)]).tocsr()
        return np.column_stack((tree.predict_proba(values)[:, 1],
                                linear.predict_proba(combined)[:, 1]))
    return predict, tree, linear, tfidf


oof = np.empty((len(y), 2))
for fit_ids, dev_ids in GroupKFold(4).split(x, y, groups):
    oof[dev_ids] = fit(fit_ids)[0](x[dev_ids], text[dev_ids])
_, trees, logits, vocabulary = fit(np.arange(len(y)))
scores = oof.mean(axis=1)
passes = x[:, columns.index("accounting")] == 0
# Calibrate routing for sensitivity on D passes. Decision cutoff stays at 0.5.
threshold = max(np.arange(0.1, 0.51, 0.025), key=lambda t: (
    fbeta_score(y[passes], scores[passes] >= t, beta=2), t))
result = dict(columns=columns, trainRows=len(y), trainVendors=len(set(groups)),
              sklearn=sklearn.__version__, numpy=np.__version__, scipy=scipy.__version__,
              routeThreshold=threshold, devPasses=int(passes.sum()),
              devRouteF2=fbeta_score(y[passes], scores[passes] >= threshold, beta=2))
# Only after all fits and threshold selection, transform held-out features.
test_x, test_text = features(data["test"])
outputs = []
for i in range(len(test_x)):
    start = time.perf_counter()
    folds = []
    for estimator in trees.calibrated_classifiers_:
        folds.append(estimator.predict_proba(test_x[i:i+1])[0, 1])
        if len(folds) == 1:
            first_ms = (time.perf_counter() - start) * 1000
    tree_ms = (time.perf_counter() - start) * 1000
    tree = np.mean(folds)
    words = vocabulary.transform(test_text[i:i+1])
    linear = logits.predict_proba(hstack([test_x[i:i+1], words]).tocsr())[0, 1]
    outputs.append(dict(tree=tree, linear=linear, score=(tree + linear) / 2,
                        folds=folds, firstMs=first_ms, treeMs=tree_ms,
                        ms=(time.perf_counter() - start) * 1000))
json.dump(dict(training=result, predictions=outputs), sys.stdout, allow_nan=False)
