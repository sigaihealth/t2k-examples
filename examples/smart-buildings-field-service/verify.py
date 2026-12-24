"""Query explicit edges from the unmodified, licensed Brick 1.5.0 reference example. No imports/network or live BMS."""
from pathlib import Path
from hashlib import sha256
import json
from rdflib import Graph,Namespace,RDF
from pyshacl import validate
P=Path(__file__).parent
E=Namespace('http://example.com#');B=Namespace('https://brickschema.org/schema/Brick#'); R=Namespace('https://w3id.org/rec#')
def graph():return Graph().parse(P/'data.ttl',format='turtle')
def check(g):
 rows=list(g.query((P/'question.rq').read_text())); rooms={}
 for room,vav,zone,point in rows:
  name=str(room).split('#')[-1];r=rooms.setdefault(name,{'paths':set(),'points':set()});r['paths'].add((str(vav).split('#')[-1],str(zone).split('#')[-1]));
  if point is not None:r['points'].add(str(point).split('#')[-1])
 return {k:{'paths':sorted(v['paths']),'points':sorted(v['points']),'state':'point-link-present' if len(v['paths'])==len(v['points'])==1 else 'unknown'} for k,v in rooms.items()}
g=graph();before=set(g); s=Graph().parse(P/'shapes.ttl',format='turtle'); conforms,_,report=validate(g,shacl_graph=s,inference='none',do_owl_imports=False); result=check(g)
assert len(result)==4 and not conforms and set(g)==before
assert {k:v['state'] for k,v in result.items()}=={'Room1':'point-link-present','Room2':'point-link-present','Room3':'unknown','Room4':'unknown'}
x=graph();x.add((E.SecondTemp,RDF.type,B.Air_Temperature_Sensor));x.add((E.SecondTemp,B.isPointOf,E.RVAV1));assert check(x)['Room1']['state']=='unknown'
x=graph();x.remove((E.AirTempSensor_RVAV1,B.isPointOf,E.RVAV1));assert check(x)['Room2']['state']=='unknown'
x=graph();x.remove((E.MainAHU,B.feeds,E.RVAV2));assert set(check(x))=={'Room1','Room2'} # missing path is unresolved, never 'not impacted'
print(json.dumps({'kind':'upstream-reference-example-not-authorized','triples':len(g),'rooms':result,'shaclConforms':bool(conforms),'sha256':{n:sha256((P/n).read_bytes()).hexdigest() for n in ['data.ttl','BRICK-LICENSE.txt','shapes.ttl','question.rq']}},sort_keys=True,indent=2))
