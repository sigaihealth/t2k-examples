import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {DataFactory as f} from "n3";
import {deriveOwlLineage,verifyOwlLineage} from "@t2kai/core/owl-lineage";
import {parseScoped} from "./query-bindings.mjs";
import {pharmaProofGate} from "./pharma-proof-gate.mjs";
import {ENGINE} from "./core-release.mjs";
import {runExample} from "./run.mjs";
import {summarizeIndustry} from "./cli.mjs";

const ns="https://example.org/t2k/pharma-story/";
const p="50580-496-60", sibling="50580-496-98", other="50580-458-11";
const listing=ns+"listing/50580-496_52cd19e4-a4b4-ecee-e063-6394a90ac33b";
const otherListing=ns+"listing/50580-458_49576408-6940-93c6-e063-6394a90a6fa8";
const packageIri=ns+"package/"+p,ingredient=ns+"ingredient/362O9ITL9D";
const target=ns+"listedIngredientOfPackage";
const dir=new URL("../examples/pharma/",import.meta.url);
const read=name=>fs.readFile(new URL(name,dir),"utf8");
const [data,ontology,shapes]=await Promise.all(["fixture.ttl","ontology.ttl","shapes.ttl"].map(async (name,i)=>parseScoped(await read(name),["data","ontology","shape"][i])));
const records=JSON.parse(await read("case-data.json")).observedRecords;
const statement=(s,p,o)=>f.quad(f.namedNode(s),f.namedNode(p),o);
const without=(s,p,object)=>data.filter(q=>!(q.subject.value===s&&q.predicate.value===p&&(object===undefined||q.object.value===object)));
const row=(gate,p)=>gate.rows.find(r=>r.packageNdc===p);
const evaluate=(d=data,o=ontology,r=records,s=shapes)=>pharmaProofGate(d,o,s,deriveOwlLineage([...d,...o]),r);
function abstained(gate,p,reason){
  const r=row(gate,p);
  assert.equal(r.status,"unknown");
  assert.equal(r.reason,reason);
  assert.deepEqual(Object.keys(r).sort(),["packageNdc","reason","status"]);
  assert.equal(gate.authorization,"not_authorized");
}
test("four exact selected package reports require actual Core direct property-chain proof; removing one link is unknown", async()=>{
  const report=await runExample("pharma");
  assert.equal(report.engine,ENGINE);
  const {baseline,afterRemovingEvidence:after}=report.domainProofGate;
  assert.equal(baseline.rows.length,4);assert.equal(after.rows.length,4);
  assert.deepEqual(baseline.rows.map(r=>[r.packageNdc,r.listing.productNdc,r.status]),[
    ["50580-458-11","50580-458","reported_listing_association"],["50580-458-50","50580-458","reported_listing_association"],
    [p,"50580-496","reported_listing_association"],[sibling,"50580-496","reported_listing_association"]]);
  assert.notEqual(row(baseline,p).listing.splSetId,row(baseline,other).listing.splSetId);
  assert.equal(row(baseline,p).listedIngredient.unii,row(baseline,other).listedIngredient.unii);
  assert.notEqual(row(baseline,p).listing.dosageForm,row(baseline,other).listing.dosageForm);
  assert.deepEqual(row(baseline,p).proof.derivations[0].premises,[
    {s:listing,p:ns+"package",o:packageIri},{s:listing,p:ns+"ingredient",o:ingredient}]);
  assert.deepEqual(row(baseline,p).proof.conclusion,{s:packageIri,p:target,o:ingredient});
  assert.equal(row(baseline,p).source.responseSha256,records[0].responseSha256);
  assert.equal(row(baseline,p).proof.derivations[0].rule,"propertyChain");
  assert.equal(baseline.directProofRowCount,4);assert.equal(after.directProofRowCount,3);
  assert(baseline.exactReplayVerified&&baseline.directProofRowsVerified&&after.exactReplayVerified&&after.directProofRowsVerified);
  assert(report.shapesBefore.conforms&&report.shapesAfter.conforms);
  assert.deepEqual(report.queries[0].baseline,[{listingCount:"2",packageCount:"4"}]);
  assert.deepEqual(report.queries[0].afterRemovingEvidence,[{listingCount:"2",packageCount:"3"}]);
  abstained(after,p,"missing_or_conflicting_listing_package_premise");
  for(const id of [sibling,other,"50580-458-50"]) assert.deepEqual(row(after,id),row(baseline,id));
  assert.deepEqual(report,await runExample("pharma"));
  assert.match(summarizeIndustry(report),/50580-496-60 \| unknown \| missing_or_conflicting_listing_package_premise/);
});
test("stale and altered lineage are rejected even when local shapes still pass",async()=>{
  const report=deriveOwlLineage([...data,...ontology]);
  const changed=without(listing,ns+"package",packageIri);
  assert(!verifyOwlLineage([...changed,...ontology],report));
  await assert.rejects(pharmaProofGate(changed,ontology,shapes,report,records),/rejected altered report/);
  const forged=structuredClone(report);
  forged.facts.find(x=>x.s===packageIri&&x.p===target).derivations[0].premises[0].s=otherListing;
  await assert.rejects(pharmaProofGate(data,ontology,shapes,forged,records),/rejected altered report/);
});
test("unique package and listing identity must come from exact local source; conflicts cannot emit association",async()=>{
  const cases=[
    [without(packageIri,ns+"packageNdc"),"missing_or_duplicate_package_identity"],
    [[...data,statement(ns+"package/fictional",ns+"packageNdc",f.literal(p))],"missing_or_duplicate_package_identity"],
    [[...data,statement(ns+"listing/fictional",ns+"productNdc",f.literal("50580-496","en"))],"missing_or_conflicting_listing_identity_or_fields"],
    [[...without(listing,ns+"strength"),statement(listing,ns+"strength",f.literal("500 mg/1"))],"missing_or_conflicting_listing_identity_or_fields"],
    [[...without(listing,ns+"dosageForm"),statement(listing,ns+"dosageForm",f.literal("TABLET","en"))],"missing_or_conflicting_listing_identity_or_fields"],
    [[...without(listing,ns+"source"),statement(listing,ns+"source",f.namedNode("https://example.org/other-source"))],"missing_or_conflicting_source_binding"],
    [without(listing,ns+"responseSha256"),"missing_or_conflicting_listing_identity_or_fields"],
    [[...data,statement(otherListing,ns+"package",f.namedNode(packageIri))],"missing_or_conflicting_listing_package_premise"],
    [without(listing,ns+"ingredient"),"missing_or_conflicting_listed_ingredient_premise"],
    [[...data,statement(listing,ns+"ingredient",f.namedNode(ns+"ingredient/fictional"))],"missing_or_conflicting_listed_ingredient_premise"],
    [[...data,statement(packageIri,target,f.namedNode(ingredient))],"missing_or_conflicting_exact_core_proof"],
    [[...data,statement(packageIri,target,f.namedNode(ns+"ingredient/fictional"))],"missing_or_conflicting_exact_core_proof"],
  ];
  for(const [d,reason] of cases){
    const g=await evaluate(d);
    abstained(g,p,reason);
  }
});
test("correct asserted source facts and SHACL are insufficient without the actual Core proof; no source rows is unknown",async()=>{
  const noChain=ontology.filter(q=>q.predicate.value!=="http://www.w3.org/2002/07/owl#propertyChainAxiom");
  const gate=await evaluate(data,noChain);
  assert(gate.localShapeConforms);
  assert.equal(gate.directProofRowCount,0);
  for(const r of gate.rows)abstained(gate,r.packageNdc,"missing_or_conflicting_exact_core_proof");
  const none=await evaluate([]);
  assert.equal(none.rows.length,4);
  for(const r of none.rows)abstained(none,r.packageNdc,"missing_or_duplicate_package_identity");
});
test("invalid reviewed inventory or a new applicable local shape fails closed",async()=>{
  const forged=structuredClone(records);
  forged[0].packageNdcs.push(forged[1].packageNdcs[0]);
  await assert.rejects(evaluate(data,ontology,forged),/Duplicate or inconsistent selected package NDC/);
  const wrongSource=structuredClone(records);wrongSource[0].sourceUrl=wrongSource[1].sourceUrl;
  await assert.rejects(evaluate(data,ontology,wrongSource),/Malformed selected source identity/);
  const extraShape=parseScoped(`@prefix sh: <http://www.w3.org/ns/shacl#> . <urn:test:shape> a sh:NodeShape; sh:targetNode <${packageIri}>; sh:property [sh:path <urn:test:unprovided>;sh:minCount 1].`,"extra");
  abstained(await evaluate(data,ontology,records,[...shapes,...extraShape]),p,"local_shape_gap");
});
