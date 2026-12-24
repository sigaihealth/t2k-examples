"""Public UCI SECOM release, unrelated to Bosch. Count quality labels and missing values, no prediction."""
from pathlib import Path
from collections import Counter
from hashlib import sha256
from zipfile import ZipFile
import json, sys
p=Path(sys.argv[1])
assert sha256(p.read_bytes()).hexdigest()=='eea568baf3c2229096d7d294cf0b096b5502bd96d92c0b80a65b84714059be8e'
with ZipFile(p) as z:
 names={Path(n).name:n for n in z.namelist()}
 rows=[s.split() for s in z.read(names['secom.data']).decode().splitlines() if s.strip()]
 labels=[s.split(maxsplit=1) for s in z.read(names['secom_labels.data']).decode().splitlines() if s.strip()]
assert len(rows)==len(labels)==1567 and set(map(len,rows))=={590} # raw signal file 590; UCI metadata reports 591, and timestamps are separate
counts=Counter(l[0] for l in labels)
assert counts=={'-1':1463,'1':104}
print(json.dumps({'source':'UCI SECOM (2008), not Bosch data','doi':'10.24432/C54305','license':'CC BY 4.0','archiveSha256':sha256(p.read_bytes()).hexdigest(),'rows':len(rows),'rawSignalColumns':len(rows[0]),'passLabels':counts['-1'],'failLabels':counts['1'],'missingCells':sum(v.lower()=='nan' for row in rows for v in row),'rowsWithMissing':sum(any(v.lower()=='nan' for v in row) for row in rows),'sampleRows':[{'sourceRow':i+1,'timestampLexeme':l[1],'classLabel':int(l[0]),'missingSignals':sum(v.lower()=='nan' for v in r)} for i,(r,l) in enumerate(zip(rows,labels)) if i<3]},indent=2,sort_keys=True))
