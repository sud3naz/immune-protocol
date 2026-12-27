#!/bin/sh
set -eu
sh build.sh
python3 - <<'PY'
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
files=[Path(f) for f in ['site/ten.json','site/archive10.json','site/ten-records.json','site/history10.json','site/plan10.json','site/bills10.json','site/fingerprint10.txt','v10/README.md','v10/operator.sh','v10/reconcile.sh','v10/trial.beancount','v10/settlements.beancount','site/nine.json','site/archive9.json','site/nine-records.json','site/history9.json','site/plan9.json','site/bills9.json','site/archive8.json','site/eight.json','site/eight-records.json','site/book8.json','site/receipts.json','README.md','package.json','package-lock.json','tsconfig.json','site/net.json','site/seven.json','site/tee-probe.json','site/benchmark7.json','site/seven-records.json','site/v7trial.json','v7/package.json','v7/package-lock.json','cases.mjs','author.mjs','author-engine.mjs','offline.mjs','site/audit-v6.json','local-fit.mjs']]
for d in ('src','dist','python','tests','v7','v8','v9','v10'):
 files.extend(f for f in Path(d).iterdir() if f.suffix in {'.ts','.js','.py','.mjs'})
with ZipFile('site/guardian-kit.zip','w',ZIP_DEFLATED) as kit:
 for f in files:kit.write(f,'immune-guardian/'+str(f))
PY
