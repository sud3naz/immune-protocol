from pathlib import Path
import json
data = {}
for mode, expected in [('init',6000),('limit',0)]:
    d=Path(__file__).parent/mode
    a,b,res=[json.loads((d/(x+'.json')).read_text()) for x in ('A','B','result')]
    assert a.pop('source')=='A' and b.pop('source')=='B' and a==b
    assert a['held']['in']==a['held']['out']==0
    assert a['reference']['in']==a['reference']['out']==(300000 if expected else 0)
    assert res['matched']==bool(expected) and res['paid']==expected
    assert res['reserve']==10000-expected and res['vault']==1000000
    assert res['order']['selected']==[1,2,5,3,6]
    data[mode]=dict(result=res,held=a['held'],reference=a['reference'])
Path(__file__).with_name('runs.js').write_text('const runs = '+json.dumps(data)+';\n')
print('PASS: 2 snapshot scenarios, each replayed by two local processes')
