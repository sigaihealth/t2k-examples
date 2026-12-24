// Apache-2.0. Test only the explicitly scoped national aggregate fixtures.
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {Parser,DataFactory as f} from "n3";
import {deriveOwlLineage} from "@t2kai/core/owl-lineage";
import {runExample,utilityProofGate} from "./run.mjs";
import {summarizeIndustry} from "./cli.mjs";
const ns="https://example.org/t2k/energy-story/",xsd="http://www.w3.org/2001/XMLSchema#";
const source="https://www.eia.gov/electricity/Annual/table.php?t=epa_04_03.html",prov="http://www.w3.org/ns/prov#wasDerivedFrom";
const dir=new URL("../examples/utility/",import.meta.url);
const [data,ontology,shapes]=await Promise.all(["data.ttl","ontology.ttl","shapes.ttl"].map(async n=>new Parser().parse(await fs.readFile(new URL(n,dir),"utf8"))));
const evaluate=d=>utilityProofGate(d,ontology,shapes,deriveOwlLineage([...d,...ontology]));
const rows=report=>Object.fromEntries(report.rows.map(r=>[r.question,r]));
const change=(subject,predicate,value)=>[...data.filter(q=>q.subject.value!==ns+subject||q.predicate.value!==ns+predicate),f.quad(f.namedNode(ns+subject),f.namedNode(ns+predicate),value)];
const unknown=row=>{assert.equal(row.status,"unknown");assert.equal(row.value,undefined);assert.equal(row.proof,undefined);assert.equal(row.supportingProofs,undefined);};
test("utility report requires genuine direct Core provenance for each supplied quantity and never authorizes action",async()=>{
 const report=await runExample("utility"),a=rows(report.domainProofGate.baseline),b=rows(report.domainProofGate.afterRemovingEvidence);
 assert.equal(report.authorization,"not_authorized");
 assert.equal(report.domainProofGate.baseline.authorization,"not_authorized");
 assert.equal(report.domainProofGate.afterRemovingEvidence.authorization,"not_authorized");
 for(const [key,value] of [["combined-pv-net-summer","211045.5"],["utility-pv-quantity-difference","937.8"],["published-pv-rounding-residual","0.1"]]){
  assert.equal(a[key].value,value);assert.equal(a[key].unit,"MW");
  assert.equal(a[key].proof.conclusion.s,source);
  assert(a[key].proof.derivations.some(d=>d.rule==="inverse"));
 }
 assert.deepEqual(a["published-pv-rounding-residual"].supportingProofs.map(p=>p.conclusion.o),[ns+"pv-utility",ns+"pv-small"]);
 unknown(a["combined-pv-generator-count"]);unknown(a["fictional-name-identity"]);
 unknown(b["combined-pv-net-summer"]);unknown(b["published-pv-rounding-residual"]);
 assert.equal(b["utility-pv-quantity-difference"].value,"937.8");
 unknown(b["combined-pv-generator-count"]);unknown(b["fictional-name-identity"]);
 const summary=summarizeIndustry(report);
 assert.match(summary,/utility aggregate provenance review/);assert.match(summary,/211045\.5 MW/);assert.match(summary,/0\.1 MW/);assert.match(summary,/not_authorized/);
});
test("wrong scope, unit, datatype, year, source release and changed value cannot produce an aggregate value",async()=>{
 const mutations=[
  ["facilityScope",f.literal("Utility Scale")],["capacityUnit",f.literal("kW")],
  ["referenceYear",f.literal("2025")],["sourceRelease",f.literal("2026-10-22",f.namedNode(xsd+"date"))],
  ["estimateStatus",f.literal("reported")],["netSummerMw",f.literal("211045.5")],
  ["netSummerMw",f.literal("211045.6",f.namedNode(xsd+"decimal"))]
 ];
 for(const [predicate,value] of mutations){
  const result=rows(await evaluate(change("pv-all",predicate,value)));
  unknown(result["combined-pv-net-summer"]);unknown(result["published-pv-rounding-residual"]);
  assert.equal(result["utility-pv-quantity-difference"].value,"937.8");
 }
 const conflict=[...data,f.quad(f.namedNode(ns+"pv-all"),f.namedNode(ns+"netSummerMw"),f.literal("211046",f.namedNode(xsd+"decimal")))];
 const r=rows(await evaluate(conflict));unknown(r["combined-pv-net-summer"]);unknown(r["published-pv-rounding-residual"]);
});
test("all three residual premises mandatory, fake asserted proof and absent provenance cannot substitute",async()=>{
 const added=[...data,f.quad(f.namedNode(source),f.namedNode(ns+"isSourceOfMappedObservation"),f.namedNode(ns+"pv-all"))];
 let r=rows(await evaluate(added));unknown(r["combined-pv-net-summer"]);unknown(r["published-pv-rounding-residual"]);
 const noSmall=data.filter(q=>!(q.subject.value===ns+"pv-small"&&q.predicate.value===prov));
 r=rows(await evaluate(noSmall));assert.equal(r["combined-pv-net-summer"].value,"211045.5");unknown(r["published-pv-rounding-residual"]);
 const wrongSource=[...data.filter(q=>!(q.subject.value===ns+"pv-all"&&q.predicate.value===prov)),f.quad(f.namedNode(ns+"pv-all"),f.namedNode(prov),f.namedNode("https://example.invalid/unverified"))];
 r=rows(await evaluate(wrongSource));unknown(r["combined-pv-net-summer"]);
 const noProvenance=data.filter(q=>q.predicate.value!==prov);
 r=rows(await evaluate(noProvenance));for(const row of Object.values(r))unknown(row);
});
test("unreported generator count and fictional display identity remain unknown even if extra facts are supplied",async()=>{
 const injected=[...data,f.quad(f.namedNode(ns+"pv-all"),f.namedNode(ns+"generatorCount"),f.literal("7999",f.namedNode(xsd+"integer")))];
 const result=rows(await evaluate(injected));unknown(result["combined-pv-generator-count"]);
 assert.equal(result["combined-pv-generator-count"].reason,"unexpected_combined_count_not_in_reviewed_table");
 unknown(result["fictional-name-identity"]);
});
test("tampered report, old graph replay, named-graph substitution fail closed",async()=>{
 const report=deriveOwlLineage([...data,...ontology]),forged=structuredClone(report);
 const fact=forged.facts.find(x=>x.s===source&&x.p===ns+"isSourceOfMappedObservation"&&x.o===ns+"pv-all");
 fact.derivations[0].depth+=1;
 await assert.rejects(utilityProofGate(data,ontology,shapes,forged),/rejected altered report/);
 const edit=data.filter(q=>!(q.subject.value===ns+"pv-all"&&q.predicate.value===prov));
 await assert.rejects(utilityProofGate(edit,ontology,shapes,report),/rejected altered report/);
 const mixed=data.map(q=>q.subject.value===ns+"pv-all"?f.quad(q.subject,q.predicate,q.object,f.namedNode("urn:unrelated-graph")):q);
 await assert.rejects(utilityProofGate(mixed,ontology,shapes,report),/requires one reviewed default graph/);
});
