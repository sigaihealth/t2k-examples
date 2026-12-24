// Apache-2.0. All variations are explicitly fictional local copies.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {Parser,DataFactory as f} from "n3";
import {deriveOwlLineage} from "@t2kai/core/owl-lineage";
import {financeProofGate,runExample,verifySnapshotInputs,checkShapes} from "./run.mjs";

const ns="https://example.org/t2k/finance-story/",xsd="http://www.w3.org/2001/XMLSchema#";
const risk=ns+"fictional/observation/fictional-risk-feed/2";
const desk=ns+"fictional/observation/fictional-desk-ledger/1";
const pos1=ns+"fictional/position/POS-1",pos2=ns+"fictional/position/POS-2";
const type="http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
const dir=new URL("../examples/finance/",import.meta.url);
const lock=JSON.parse(await fs.readFile(new URL("../snapshot-lock.json",import.meta.url),"utf8"));
const pinned=await verifySnapshotInputs(lock.examples.finance,name=>fs.readFile(new URL(name,dir)));
const source=JSON.parse(pinned.get("case-data.json"));
const [data,ontology,shapes]=["fixture.ttl","ontology.ttl","shapes.ttl"].map(name=>new Parser().parse(pinned.get(name)));
const baseline=deriveOwlLineage([...data,...ontology]);
const quad=(s,p,o)=>f.quad(f.namedNode(s),f.namedNode(p),o);
const lit=(v,t="string")=>f.literal(v,f.namedNode(xsd+t));
const remove=(s,p,o)=>data.filter(q=>!(q.subject.value===s&&q.predicate.value===p&&(o===undefined||q.object.value===o)));
const replace=(s,p,o)=>[...remove(s,p),quad(s,p,o)];
const run=async graph=>(await financeProofGate(graph,ontology,shapes,deriveOwlLineage([...graph,...ontology]),source)).rows[0];
function assertUnknown(row){
  assert.equal(row.status,"unknown");assert.equal(typeof row.reason,"string");
  assert(!Object.hasOwn(row,"amount")&&!Object.hasOwn(row,"proofs")&&!Object.hasOwn(row,"naiveObservationSumUSD"));
}

test("finance gate totals proof-backed exact synthetic rows, not merely normalized SPARQL amounts",async()=>{
  const report=await runExample("finance");
  const {baseline:before,afterRemovingEvidence:after}=report.domainProofGate;
  assert.equal(before.authorization,"not_authorized");
  const [row]=before.rows;
  assert.equal(row.status,"reviewed_fixture_total");
  assert.equal(row.amount,"2000000");assert.equal(row.naiveObservationSumUSD,"3200000");
  assert.equal(row.distinctPositions,2);assert.equal(row.suppliedObservations,3);
  assert.equal(row.currency,"USD");assert.equal(row.proofs.length,3);
  assert.deepEqual(row.proofs.map(p=>p.positionId),["POS-1","POS-1","POS-2"]);
  for(const p of row.proofs){
    assert.equal(p.proof.conclusion.s,p.reviewedAnchor);
    assert.equal(p.proof.conclusion.p,ns+"describesFictionalPosition");
    assert.equal(p.proof.conclusion.o,ns+"fictional/position/"+p.positionId);
    assert(p.proof.derivations.some(d=>d.rule==="inverse"));
  }
  assertUnknown(after.rows[0]);
  assert.equal(after.localShapeConforms,true);
  assert.deepEqual(report.queries[0].baseline,report.queries[0].afterRemovingEvidence);
  assert.equal(report.queries[0].baseline[0].grossUSD,"2000000");
  assert.equal(report.queries[1].baseline[0].assetsChangeUSDmillions,"45307");
});
test("finance gate refuses stale or forged reports; directly asserting inverse cannot bypass proof",async()=>{
  const edited=remove(pos1,ns+"observation",risk);
  await assert.rejects(financeProofGate(edited,ontology,shapes,baseline,source),/rejected altered report/);
  const forged=structuredClone(baseline);
  forged.facts.find(x=>x.s===risk&&x.p===ns+"describesFictionalPosition").derivations[0].depth+=1;
  await assert.rejects(financeProofGate(data,ontology,shapes,forged,source),/rejected altered report/);
  assertUnknown(await run([...data,quad(risk,ns+"describesFictionalPosition",f.namedNode(pos1))]));
  assertUnknown(await run(edited));
  assert((await checkShapes(edited,shapes)).conforms,"SHACL is not the completeness gate for this local batch");
});
test("finance gate fails closed on missing, conflicting or differently typed evidence",async()=>{
  for(const graph of [
    remove(risk,ns+"amount"),
    replace(risk,ns+"amount",lit("1300000","integer")),
    replace(risk,ns+"amount",lit("1200000")),
    [...data,quad(risk,ns+"amount",lit("1300000","integer"))],
    replace(risk,ns+"currency",lit("EUR")),
    replace(risk,ns+"asOf",lit("2026-12-22","date")),
    replace(risk,ns+"asOf",lit("2026-12-23")),
    replace(risk,ns+"assumedCounterpartyCik",lit("320193")),
    replace(risk,ns+"row",lit("1")),
    replace(desk,ns+"source",lit("unreviewed-feed")),
    replace(pos1,ns+"amount",lit("1300000","integer")),
    replace(pos1,ns+"positionId",lit("POS-2")),
    [...data,quad(pos2,ns+"observation",f.namedNode(risk))],
    [...data,quad(pos1,ns+"observation",f.namedNode(ns+"foreign-observation"))],
    remove(risk,type,ns+"FictionalObservation"),
    data.filter(q=>q.predicate.value!==ns+"observation"),
    [...data,quad(ns+"foreign-position",type,f.namedNode(ns+"FictionalPosition"))],
    [...data,quad(ns+"foreign-observation",type,f.namedNode(ns+"FictionalObservation"))],
  ])assertUnknown(await run(graph));
});
test("finance gate does not substitute public issuer balances or invent a scope from an empty source",async()=>{
  const onlyPublic=data.filter(q=>q.subject.value.includes("/public/"));
  assertUnknown(await run(onlyPublic));
  const invalidScope=structuredClone(source);invalidScope.fictionalScenario.rows=[];
  assertUnknown((await financeProofGate(data,ontology,shapes,baseline,invalidScope)).rows[0]);
});
