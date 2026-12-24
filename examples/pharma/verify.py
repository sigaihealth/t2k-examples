"""Project factual selected JSON fields into original local RDF; no IDMP-O inference."""
from pathlib import Path
import json, hashlib
from rdflib import Graph, Namespace, RDF, Literal, URIRef, XSD
from pyshacl import validate
HERE=Path(__file__).resolve().parent
EX=Namespace("https://example.org/t2k/pharma-story/")
raw=(HERE/"case-data.json").read_bytes()
assert hashlib.sha256(raw).hexdigest()=="ef278010d84724f6086461d9e55cdb75abf2552ccaf57e9e6aa97e3d577bfc3a","source fixture differs from reviewed snapshot"
data=json.loads(raw)
shapes=Graph().parse(HERE/"shapes.ttl")
query=(HERE/"question.rq").read_text()

def project():
    g=Graph();g.bind("ex", EX);g.bind("xsd",XSD)
    for r in data["observedRecords"]:
        p=EX["listing/"+r["productId"]]
        g.add((p,RDF.type,EX.PublicListing))
        for k in ["productNdc","splId","splSetId","brand","labeler","strength","dosageForm","sourceLastUpdated","responseSha256"]:
            g.add((p,EX[k],Literal(r[k])))
        g.add((p,EX.source,URIRef(r["sourceUrl"])))
        g.add((p,EX.checked,Literal(r["checkedUtc"],datatype=XSD.date)))
        for route in r["route"]:g.add((p,EX.route,Literal(route)))
        for rx in r["rxcui"]:g.add((p,EX.rxcui,Literal(rx)))
        for unii in r["unii"]:
            ing=EX["ingredient/"+unii];g.add((ing,RDF.type,EX.Ingredient));g.add((ing,EX.unii,Literal(unii)))
            g.add((ing,EX.name,Literal(r["activeIngredient"])));g.add((p,EX.ingredient,ing))
        for ndc in r["packageNdcs"]:
            pkg=EX["package/"+ndc];g.add((pkg,RDF.type,EX.Package));g.add((pkg,EX.packageNdc,Literal(ndc)));g.add((p,EX.package,pkg))
    return g

def checked(g):
    conforms,_,_=validate(g,shacl_graph=shapes,inference="none")
    if not conforms:return {"status":"needs_review","value":None}
    row=next(iter(g.query(query)))
    return {"status":"complete","value":{"distinctListings":int(row.listingCount),"distinctPackages":int(row.packageCount)}}

def clone(g):
    return Graph().parse(data=g.serialize(format="nt"),format="nt")

g=project()
path=HERE/"fixture.ttl"
if "--write-fixture" in __import__("sys").argv:
    g.serialize(destination=path,format="turtle")
assert set(Graph().parse(path))==set(g),"fixture differs from source-derived projection"
result=checked(g)
assert result=={"status":"complete","value":{"distinctListings":2,"distinctPackages":4}}
r=data["observedRecords"][0];p=EX["listing/"+r["productId"]]
assert data["fictionalConflict"]["productNdc"]==r["productNdc"] and data["fictionalConflict"]["splId"]==r["splId"]
bad=clone(g)
# Invented test only, never serialized as real listing facts.
bad.add((p,EX.strength,Literal(data["fictionalConflict"]["strength"])))
bad.add((p,EX.dosageForm,Literal(data["fictionalConflict"]["dosageForm"])))
assert checked(bad)=={"status":"needs_review","value":None}
missing=clone(g);missing.remove((p,EX.strength,None))
assert checked(missing)=={"status":"needs_review","value":None}
# A plausible edited fixture can conform; exact projection equality prevents treating that as original data.
tampered=clone(g);tampered.set((p,EX.labeler,Literal("Invented change")))
assert set(tampered)!=set(project())
output={"classification":"Actual selected NDC fields; fictional conflict only in test copy. No IDMP-O conformance or clinical decision.",
 "sourceSha256":hashlib.sha256((HERE/"case-data.json").read_bytes()).hexdigest(),
 "assertedTriples":len(g),"shaclAndSparql":result,"fictionalConflict":checked(bad),"missingStrength":checked(missing),"editedProjectionRejected":True}
(HERE/"verified-result.json").write_text(json.dumps(output,indent=2)+"\n")
print(json.dumps(output,indent=2))
