"""Nearest-neighbour demo. Input is public features only. No label API."""
import sys, json
# exceeding remaining budget, missing approval, new + high flow, replay, stop
training = [(0,0,0,0,False),(1,0,0,0,True),(0,1,0,0,True),
            (0,0,1,0,True),(0,0,0,1,True)]
def predict(t):
    x=(t["amount"]>t["remaining"],t["approvals"]<2,
       t["ageDays"]<7 and t["outflowPercent"]>=80,t["repeat"])
    return min(training,key=lambda row:sum(a!=b for a,b in zip(row,x)))[4]
if __name__=="__main__":
    print(json.dumps([predict(t) for t in json.load(sys.stdin)]))
