#!/bin/sh
set -eu
sh build.sh
python3 - <<'PY'
import json
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
files=[Path(f) for f in ['site/sponsored11.json','site/pilot.js','site/roaming.js','site/eleven.json','site/trial11.json','site/archive11.json','site/probe11.json','v11/participant.mjs','v11/audit.mjs','v11/qwen.mjs','v11/client.mjs','v11/probe.mjs','site/ten.json','site/archive10.json','site/ten-records.json','site/history10.json','site/plan10.json','site/bills10.json','site/fingerprint10.txt','v10/README.md','v10/operator.sh','v10/reconcile.sh','v10/trial.beancount','v10/settlements.beancount','site/nine.json','site/archive9.json','site/nine-records.json','site/history9.json','site/plan9.json','site/bills9.json','site/archive8.json','site/eight.json','site/eight-records.json','site/book8.json','site/receipts.json','README.md','package.json','package-lock.json','tsconfig.json','site/net.json','site/seven.json','site/tee-probe.json','site/benchmark7.json','site/seven-records.json','site/v7trial.json','v7/package.json','v7/package-lock.json','cases.mjs','author.mjs','author-engine.mjs','offline.mjs','site/audit-v6.json','local-fit.mjs']]
files.extend(Path(f) for f in [
 'v13-val/baselines.mjs', 'v13-val/contribution.mjs', 'v13-val/historical-dataset.mjs',
 'nova/scenarios.mjs', 'nova/financial-engine.mjs', 'nova/nova-audit.mjs',
 'nova/nova-worker.mjs', 'nova/nova-runner.mjs', 'nova/inspect-mcp.mjs',
 'v13/participant.mjs', 'v13/playground.mjs', 'v13/audit.mjs', 'v13/dataset.mjs',
 'v13/dataset-train.json', 'v13/dataset-test.json', 'v13/lab.mjs', 'v13/ml_specialist.py',
 'site/thirteen.json', 'site/trial13.json', 'site/archive13.json', 'site/benchmark13.json', 'site/contribution13.json',
 'v12/participant.mjs', 'v12/playground.mjs', 'v12/audit.mjs', 'v12/benchmark.mjs', 'v12/dataset.json',
 'site/twelve.json', 'site/trial12.json', 'site/archive12.json', 'site/benchmark12.json',
])
files.extend(Path('nova').glob('match*'))
files.extend(Path('site').glob('reconcile*.json'))
files.extend([Path('site/match-policy.js'),Path('site/match-compare.js'),Path('nova/audit-reconcile.mjs'), Path('nova/reconcile-chain.mjs')])
for d in ('src','dist','python','tests','v7','v8','v9','v10'):
 files.extend(f for f in Path(d).iterdir() if f.suffix in {'.ts','.js','.py','.mjs'})
# Never package a partial Testnet run.
evidence=Path('site/nova-evidence.json')
if evidence.is_file() and json.loads(evidence.read_text()).get('complete') is True:
 import subprocess
 subprocess.run(['node','nova/nova-audit.mjs','--offline'],check=True)
 files.extend([evidence,Path('site/nova-archive.json')])
from io import BytesIO
output=BytesIO()
with ZipFile(output,'w',ZIP_DEFLATED) as kit:
 kit.write('../LICENSE','immune-guardian/LICENSE')
 for name in ('immune_reconcile.wasm', 'immune_v13_val.wasm', 'immune_v13_nova.wasm'):
  kit.write('../'+name,'immune-guardian/'+name)
 if Path('../V13.md').is_file():
  kit.write('../V13.md','immune-guardian/V13.md')
 kit.write('../immune_v13.wasm','immune-guardian/immune_v13.wasm')
 if Path('../V12.md').is_file():
  kit.write('../V12.md','immune-guardian/V12.md')
 kit.write('../immune_v12.wasm','immune-guardian/immune_v12.wasm')
 kit.write('../V11.md','immune-guardian/V11.md')
 kit.write('../immune_v11.wasm','immune-guardian/immune_v11.wasm')
 for f in files:
  if str(f)=='README.md':
   kit.writestr('immune-guardian/README.md',f.read_text().replace('../V11.md','V11.md').replace('../V12.md','V12.md').replace('../V13.md','V13.md'))
  elif str(f)=='package-lock.json':
   package=json.loads(Path('package.json').read_text())
   lock=json.loads(f.read_text())
   lock['version']=lock['packages']['']['version']=package['version']
   lock['packages']['']['engines']=package['engines']
   kit.writestr('immune-guardian/package-lock.json',json.dumps(lock,indent=2)+'\n')
  else:kit.write(f,'immune-guardian/'+str(f))
Path('site/guardian-kit.zip').write_bytes(output.getvalue())
PY
