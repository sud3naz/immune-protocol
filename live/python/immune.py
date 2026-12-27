"""IMMUNE Testnet SDK. Only public tasks reach callbacks. Requires Node and built CLI."""
import json
from pathlib import Path
import subprocess
CLI = Path(__file__).resolve().parents[1] / "dist" / "cli.js"

def _call(*args, data=None):
    result = subprocess.run(["node", str(CLI), *map(str,args)], input=json.dumps(data),
                            text=True, capture_output=True, timeout=160, check=False)
    if result.returncode:
        raise RuntimeError(result.stderr.strip())
    return json.loads(result.stdout)

def tasks(): return _call("tasks")
def init(): return _call("init")
def leaderboard(): return _call("board")
def vault(order=None): return _call("vault", *([] if order is None else [order]))
def chat(model): return _call("chat", model)
def evaluate(predict):
    decisions = [predict(t) for t in tasks()]
    if not all(type(x) is bool for x in decisions):
        raise ValueError("Each decision must be bool")
    return dict(decisions=decisions, **_call("preview", data=decisions))

def submit(alias, decisions): return _call("submit", alias, data=decisions)
def result(account): return _call("result", account)
def opinion(account, order): return _call("opinion", account, order)
def watch(order, stop):
    if type(stop) is not bool: raise ValueError("stop must be bool")
    return _call("watch", order, "stop" if stop else "allow")

def arena(): return _call("arena")
def challenge(round_id): return _call("challenge", round_id)
def blind_predict(round_id, predict):
    batch = challenge(round_id)
    if batch["phase"] != "COMMIT": raise ValueError("Submission window closed")
    stops = [predict(t) for t in batch["tasks"]]
    if len(stops)!=20 or not all(type(x) is bool for x in stops):
        raise ValueError("20 boolean decisions required")
    return stops
def seal(round_id, model_hash, stops): return _call("seal", round_id, model_hash, data=stops)
def unseal(round_id): return _call("unseal", round_id)
def ticket(round_id, account): return _call("ticket", round_id, account)
def guardian(account): return _call("guardian", account)

def premium(order): return _call("premium", order)
def source(round_id, index): return _call("source", round_id, index)
def certificate(first, account): return _call("certificate", first, account)
def weights(first, account): return _call("weights", first, account)
def bind(first, weights): return _call("bind", first, data=weights)
def run_pinned(first, round_id): return _call("run-pinned", first, round_id)
def certify(first): return _call("certify", first)
def verify(first, account): return _call("verify", first, account)
def builds(): return _call("builds")
