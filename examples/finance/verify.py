"""Public issuer facts plus separately labeled fictional position graph. No FIBO conformance."""
from pathlib import Path
import json,hashlib
from rdflib import Graph, Namespace, RDF, Literal, URIRef, XSD
from pyshacl import validate
HERE=Path(__file__).resolve().parent
EX=Namespace("https://example.org/t2k/finance-story/")
raw=(HERE/"case-data.json").read_bytes()
assert hashlib.sha256(raw).hexdigest()=="2b5acb4c59a15d96de2e37b6cfeaf2e5cd165ebb19de3778e0f1d9e39483df91","source fixture differs from reviewed snapshot"
data=json.loads(raw)
shapes=Graph().parse(HERE/"shapes.ttl")
query=(HERE/"question.rq").read_text()
public_query=(HERE/"public-assets.rq").read_text()

def add_position(g,r):
    # Fictional global position ID scheme is an explicit exercise assumption.
    p=EX["fictional/position/"+r["positionId"]]
    o=EX["fictional/observation/"+r["source"]+"/"+r["row"]]
    g.add((p,RDF.type,EX.FictionalPosition))
    g.add((o,RDF.type,EX.FictionalObservation));g.add((p,EX.observation,o))
    for k in ("source","row","displayName"):g.add((o,EX[k],Literal(r[k])))
    for k,prop in [("positionId","positionId"),("cik","assumedCounterpartyCik"),("amount","amount"),("currency","currency")]:
        g.add((p,EX[prop],Literal(r[k])));g.add((o,EX[prop],Literal(r[k])))
    g.add((p,EX.asOf,Literal(r["asOf"],datatype=XSD.date)));g.add((o,EX.asOf,Literal(r["asOf"],datatype=XSD.date)))

def project():
    g=Graph();g.bind("ex",EX);g.bind("xsd",XSD)
    e=data["publicEntity"];f=EX["public/filer/"+e["cik"]]
    g.add((f,RDF.type,EX.PublicFiler))
    for k in ("cik","legalName","ticker","accession"):g.add((f,EX[k],Literal(e[k])))
    for k in ("checkedUtc","filed","reportPeriodEnd"):g.add((f,EX[k],Literal(e[k],datatype=XSD.date)))
    g.add((f,EX.source,URIRef(e["filingIndex"])))
    for i,r in enumerate(e["facts"]):
        a=EX["public/fact/"+str(i+1)];g.add((a,RDF.type,EX.PublicReportedFact));g.add((f,EX.reportedFact,a))
        for k in ("concept","unit","value","locator"):g.add((a,EX[k],Literal(r[k])))
        for k in ("asOf","periodEnd"):
            if k in r:g.add((a,EX[k],Literal(r[k],datatype=XSD.date)))
        g.add((a,EX.source,URIRef(e["filingDocument"])))
    for r in data["fictionalScenario"]["rows"]:add_position(g,r)
    return g

def checked(g):
    conforms,_,_=validate(g,shacl_graph=shapes,inference="none")
    if not conforms:return {"status":"needs_review","value":None}
    row=next(iter(g.query(query)));return {"status":"complete","value":{"distinctPositions":int(row.distinctPositions),"grossUSD":int(row.grossUSD)}}

def clone(g):return Graph().parse(data=g.serialize(format="nt"),format="nt")
g=project()
path=HERE/"fixture.ttl"
if "--write-fixture" in __import__("sys").argv:g.serialize(destination=path,format="turtle")
assert set(Graph().parse(path))==set(g),"fixture differs from source-derived projection"
assert len(list(g.subjects(RDF.type,EX.FictionalObservation)))==3
assert len(list(g.objects(EX["fictional/position/POS-1"],EX.observation)))==2
result=checked(g);assert result=={"status":"complete","value":{"distinctPositions":2,"grossUSD":2000000}}
public_change=int(next(iter(g.query(public_query))).assetsChangeUSDmillions);assert public_change==45307
bad=clone(g);add_position(bad,data["fictionalScenario"]["conflict"])
assert checked(bad)=={"status":"needs_review","value":None}
missing=clone(g);missing.remove((EX["fictional/position/POS-1"],EX.amount,None))
assert checked(missing)=={"status":"needs_review","value":None}
wrong=clone(g);wrong.set((EX["fictional/position/POS-2"],EX.currency,Literal("EUR")))
assert checked(wrong)=={"status":"needs_review","value":None}
tampered=clone(g);tampered.set((EX["fictional/position/POS-1"],EX.amount,Literal(999999)))
assert set(tampered)!=set(project())
output={"classification":"Actual SEC reported historical facts; all positions fictional; no FIBO conformance or financial decision.",
 "sourceSha256":hashlib.sha256((HERE/"case-data.json").read_bytes()).hexdigest(),"assertedTriples":len(g),
 "publicAssetsChangeUSDmillions":public_change,"shaclAndSparql":result,"fictionalConflict":checked(bad),"missingAmount":checked(missing),
 "wrongCurrency":checked(wrong),"editedProjectionRejected":True}
(HERE/"verified-result.json").write_text(json.dumps(output,indent=2)+"\n")
print(json.dumps(output,indent=2))
