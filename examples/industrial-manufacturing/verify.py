"""Standalone synthetic evidence test, not weld quality prediction/production release."""
from pathlib import Path
from collections import Counter
from datetime import datetime, timezone
from hashlib import sha256
import json
from rdflib import Graph, Namespace, RDF, Literal, XSD
from pyshacl import validate
P=Path(__file__).parent
T=Namespace('https://example.org/t2k/story/manufacturing/')
ASOF=datetime(2026,12,1,12,tzinfo=timezone.utc)
def graph(): return Graph().parse(P/'data.ttl',format='turtle')
def single(g,s,p):
 values=list(g.objects(s,p)); return values[0] if len(values)==1 else None
def evaluate(g):
 ids=Counter(str(i) for s,i in g.subject_objects(T.recordId)); out={}
 for weld in sorted(g.subjects(RDF.type,T.WeldOperation)):
  evidence=single(g,weld,T.inspection); machine=single(g,weld,T.onMachine); status='unknown'; anchor=None; id_=None
  if machine is not None and (machine,RDF.type,T.Machine) in g and evidence is not None and (evidence,RDF.type,T.InspectionEvidence) in g and single(g,evidence,T.forOperation)==weld:
   id_=single(g,evidence,T.recordId); owner=single(g,evidence,T.sourceOwner); anchor=single(g,evidence,T.sourceAnchor); stamp=single(g,evidence,T.observedAt); disposition=single(g,evidence,T.disposition)
   time=stamp.toPython() if isinstance(stamp,Literal) and stamp.datatype==XSD.dateTime else None
   if all(isinstance(v,Literal) and str(v).strip() and (v.datatype in (None,XSD.string)) for v in [id_,owner,anchor,disposition]) and ids[str(id_)]==1 and isinstance(time,datetime) and time.tzinfo is not None and time<=ASOF:
    status={'pass':'pass-record-supplied','fail':'fail-record-supplied'}.get(str(disposition),'unknown')
  out[str(weld).split('/')[-1]]={'state':status,'evidence':str(evidence) if evidence else None,'sourceAnchor':str(anchor) if anchor else None,'recordId':str(id_) if id_ else None}
 return out

def states(g):return {k:v['state'] for k,v in evaluate(g).items()}
g=graph(); shapes=Graph().parse(P/'shapes.ttl',format='turtle'); before=set(g)
conforms,_,report=validate(g,shacl_graph=shapes,inference='none',do_owl_imports=False)
rows=list(g.query((P/'question.rq').read_text())); assert len(rows)==4
expected={'w1':'pass-record-supplied','w2':'fail-record-supplied','w3':'unknown','w4':'unknown'}
assert states(g)==expected and not conforms and set(g)==before
# No silent overwrite: conflicting records, identity mismatch, future observation and absent source anchor.
for mutation in [lambda x:x.remove((T.e1,T.sourceAnchor,None)),lambda x:(x.remove((T.e1,T.forOperation,None)),x.add((T.e1,T.forOperation,T.w2))),lambda x:(x.remove((T.e1,T.observedAt,None)),x.add((T.e1,T.observedAt,Literal('2026-12-02T00:00:00Z',datatype=XSD.dateTime)))),lambda x:x.add((T.e1,T.disposition,Literal('fail')))]:
 x=graph();mutation(x);assert states(x)['w1']=='unknown'
result={'kind':'synthetic-not-authorized','asOf':ASOF.isoformat(),'triples':len(g),'queryRows':len(rows),'shaclConforms':bool(conforms),'states':evaluate(g),'sha256':{f:sha256((P/f).read_bytes()).hexdigest() for f in ['data.ttl','shapes.ttl','question.rq']}}
print(json.dumps(result,indent=2,sort_keys=True));
