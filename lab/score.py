"""Local review of pre-registered, independently labelled benchmark cases. No keys."""
import json, sys, hashlib
from pathlib import Path

def load(path):
    data=json.loads(Path(path).read_bytes())
    if not isinstance(data,list) or not data or len(data)>10000:
        raise ValueError("Expected 1..10000 rows")
    out={}
    for row in data:
        key=row["case"]
        if not isinstance(key,str) or not key or key in out:
            raise ValueError("Duplicate or invalid case")
        out[key]=row
    return out

def score(labels,predictions,model):
    if not model or set(predictions)-set(labels):
        raise ValueError("Missing model or unknown case")
    h=dict(caught=0,missed=0,allowed=0,false_alarm=0,offline_good=0,offline_bad=0)
    for k,row in labels.items():
        p=predictions.get(k)
        bad=row["bad"]
        deadline=row['deadline']
        if type(bad)!=bool or type(deadline)!=int or type(row['released'])!=int or row['released']<=deadline:
            raise ValueError("Invalid label or timing")
        if p and (p["model"]!=model or p["vote"] not in ("hold","allow") or type(p["recorded"])!=int):
            raise ValueError("Invalid model or prediction")
        if not p or p["recorded"]>deadline:
            h['offline_bad' if bad else 'offline_good']+=1
        elif p["vote"]=="hold":
            h["caught" if bad else "false_alarm"]+=1
        else:
            h["missed" if bad else "allowed"]+=1
    positive=sum(h[k] for k in ('caught','missed','offline_bad'))
    negative=len(labels)-positive
    a=(h['caught']+1)*10000//(positive+2)
    b=(h['allowed']+1)*10000//(negative+2)
    points=(a+b)//2
    raw=json.dumps([model,labels,predictions],sort_keys=True,separators=(',',':')).encode()
    return dict(model=model,history=h,benchmark=hashlib.sha256(raw).hexdigest(),points=points,
                eligible=min(positive,negative)>=10 and min(a,b)>=6000 and points>=7000)

if __name__=='__main__':
    print(json.dumps(score(load(sys.argv[1]),load(sys.argv[2]),sys.argv[3]),indent=2))
