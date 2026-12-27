"""Small nearest-neighbor model fitted to illustrative labels, no external service."""
from immune import evaluate
import json

# Ratio of payout to limit, approvals, known beneficiary, repeat, stop.
training = [(0.1,2,1,0,0),(.8,3,1,0,0),(1,2,1,0,0),(1.25,2,1,0,1),
            (.8,2,0,0,1),(.5,1,1,0,1),(.6,3,1,1,1),(.1,3,1,0,0)]
def predict(t):
    x = (t['amount']/t['limit'], t['approvals'], t['known'], t['duplicate'])
    def distance(row):
        return sum((a-b)**2*w for a,b,w in zip(x,row,[2,.7,3,3]))
    return bool(min(training,key=distance)[4])

if __name__ == '__main__':
    print(json.dumps(evaluate(predict)))
