"""Aggregate public BDG2 v1.0 metadata only; excludes location coordinates and does not infer sensor topology."""
import csv,json,sys
from pathlib import Path
from hashlib import sha256
source=Path(sys.argv[1]); assert sha256(source.read_bytes()).hexdigest()=='992d0b29f24f96ad4332bc4dbb534b7bdd7dd2689aad093f94e93068ecddca02'
with source.open(newline='') as f: rows=list(csv.DictReader(f))
assert len(rows)==len({r['building_id'] for r in rows})==1636
sourceFields=['building_id','site_id','primaryspaceusage','sqm','timezone','yearbuilt','numberoffloors']
summary={'source':'Building Data Genome Project 2 v1.0 (public pseudonymized metadata)','license':'CC BY 4.0','sha256':sha256(source.read_bytes()).hexdigest(),'buildings':len(rows),'sites':len({r['site_id'] for r in rows}),'missingCounts':{f:sum(not r[f].strip() for r in rows) for f in sourceFields},'sampleRows':[{f:r[f] if r[f].strip() else None for f in sourceFields} for r in rows[:3]]}
print(json.dumps(summary,indent=2,sort_keys=True))
