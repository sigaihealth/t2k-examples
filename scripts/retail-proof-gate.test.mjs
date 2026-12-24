import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {DataFactory as f} from "n3";
import {deriveOwlLineage} from "@t2kai/core/owl-lineage";
import {runExample,retailProofGate} from "./run.mjs";
import {parseScoped} from "./query-bindings.mjs";
const ns="https://t2k.ai/examples/retail/";
const type="http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
const dir=new URL("../examples/retail-cpg/",import.meta.url);
const [data,ontology,shapes]=await Promise.all(["fixture.ttl","ontology.ttl","shapes.ttl"].map(async (n,i)=>parseScoped(await fs.readFile(new URL(n,dir),"utf8"),["data","ontology","shapes"][i])));
const derive=graph=>deriveOwlLineage([...graph,...ontology]);
const gate=graph=>retailProofGate(graph,ontology,shapes,derive(graph));
const short=s=>s.split("/").at(-1);
const row=(g,s)=>g.rows.find(r=>r.store===ns+s);
const named=s=>f.namedNode(ns+s);
const edge=(s,p,o)=>f.quad(named(s),p==="type"?f.namedNode(type):named(p),typeof o==="string"?named(o):o);
const remove=(s,p)=>data.filter(q=>!(q.subject.value===ns+s&&q.predicate.value===(p==="type"?type:ns+p)));
const unknown=(g,s,reason)=>{
  const r=row(g,s); assert.equal(r.status,"unknown");
  assert.equal(r.reason,reason);
  assert(!("lot" in r)&&!("proof" in r)&&!("selectedReceiptCount" in r));
};
test("retail product-specific accepted receipts classify four pinned stores; retry is not another receipt",async()=>{
  const result=await runExample("retail-cpg");
  const {baseline,afterRemovingEvidence:after}=result.domainProofGate;
  assert.deepEqual(baseline.rows.map(r=>[short(r.store),r.status]),[
    ["storeA","review_candidate"],["storeB","review_candidate"],["storeC","unknown"],["storeD","scoped_recorded_nonmatch"]]);
  assert.deepEqual(after.rows.map(r=>[short(r.store),r.status]),[
    ["storeA","review_candidate"],["storeB","unknown"],["storeC","unknown"],["storeD","scoped_recorded_nonmatch"]]);
  for(const g of [baseline,after]){
    assert.equal(g.product,ns+"P-42");
    assert.equal(g.authorization,"not_authorized");
    assert(g.exactReplayVerified&&g.directProofRowsVerified);
    for(const r of g.rows.filter(r=>r.status!=="unknown")){
      assert.equal(r.selectedReceiptCount,1);
      assert.equal(r.proof.directWitness.via,r.receipt);
      assert.equal(r.proof.directWitness.rule,"propertyChainFF");
      assert(r.proof.derivations.some(d=>d.rule==="propertyChain"&&d.premises.some(p=>p.s===r.receipt&&p.p===ns+"lot"&&p.o===r.lot)));
    }
  }
  assert.deepEqual(row(baseline,"storeA").deliveryReferences.map(short),["delivery1","retry1"]);
  assert.equal(row(baseline,"storeA").eventId,"R1");
  unknown(after,"storeB","missing_or_conflicting_lot");
  assert.deepEqual(row(after,"storeA"),row(baseline,"storeA"));
  assert.deepEqual(row(after,"storeD"),row(baseline,"storeD"));
  assert(result.lineage.exactReplayVerified&&result.lineage.tamperedReplayRejected&&result.lineage.changedGraphReplayRejected);
  const summary=execFileSync(process.execPath,["scripts/run.mjs","retail-cpg","--summary"],{encoding:"utf8"});
  assert.match(summary,/Core-backed P-42 accepted-receipt review/);
  assert.match(summary,/storeB \| unknown/);
  assert.match(summary,/event=R1 \| 1 selected receipt; 2 delivery reference/);
  assert.match(summary,/nonmatch is not store-wide clearance/);
});
test("retail: unchanged generic inference cannot cross product scope; absent, conflicting, wrong-type, and duplicate evidence abstains",async()=>{
  const cases=[
    [[...remove("R2","product"),edge("R2","product","P-99")],"missing_conflicting_or_other_product"],
    [remove("R2","product"),"missing_conflicting_or_other_product"],
    [[...data,edge("R2","product","P-99")],"missing_conflicting_or_other_product"],
    [[...remove("R2","product"),edge("R2","product",f.literal(ns+"P-42"))],"missing_conflicting_or_other_product"],
    [[...data,edge("R2","lot","L-8")],"missing_or_conflicting_lot"],
    [[...remove("R2","lot"),edge("R2","lot",f.literal(ns+"L-7"))],"missing_or_conflicting_lot"],
    [remove("R2","eventId"),"missing_or_conflicting_event_id"],
    [[...data,edge("R2","eventId",f.literal("duplicate"))],"missing_or_conflicting_event_id"],
    [[...data,edge("shadow-receipt","eventId",f.literal("R2"))],"duplicate_event_id"],
    [[...data,edge("storeB","acceptedReceipt","R4")],"missing_or_ambiguous_accepted_receipt"],
    [remove("storeB","acceptedReceipt"),"missing_or_ambiguous_accepted_receipt"],
    [remove("R2","type"),"missing_or_ambiguous_accepted_receipt"],
    [remove("storeB","type"),"missing_store_identity"],
    [[...data,edge("storeX","acceptedReceipt","R2")],"ambiguous_receipt_store"],
    [[...data,edge("deliveryB","referencesEvent","R2"),edge("deliveryB","referencesEvent","R4")],"ambiguous_delivery_reference"],
    [[...data,edge("storeB","hasAcceptedReceiptLot","L-7")],"no_unique_inferred_lot"]
  ];
  assert(derive(cases[0][0]).facts.some(x=>x.s===ns+"storeB"&&x.p===ns+"hasAcceptedReceiptLot"&&x.o===ns+"L-7"&&!x.asserted),"Generic OWL chain still exists for other product");
  for(const [changed,reason] of cases){
    const result=await gate(changed);
    unknown(result,"storeB",reason);
    assert.equal(row(result,"storeA").status,"review_candidate");
  }
});
test("retail stale and tampered reports fail closed; repeated RDF statement and delivery references do not inflate receipt count",async()=>{
  const original=derive(data),changed=remove("R2","lot");
  await assert.rejects(retailProofGate(changed,ontology,shapes,original),/rejected altered report/);
  const forged=structuredClone(original);
  forged.facts.find(x=>x.s===ns+"storeB"&&x.p===ns+"hasAcceptedReceiptLot").derivations[0].depth+=1;
  await assert.rejects(retailProofGate(data,ontology,shapes,forged),/rejected altered report/);
  const repeated=[...data,edge("storeA","acceptedReceipt","R1"),edge("retry1","referencesEvent","R1"),edge("retry2","referencesEvent","R1")];
  const result=await gate(repeated);
  assert.equal(row(result,"storeA").status,"review_candidate");
  assert.equal(row(result,"storeA").selectedReceiptCount,1);
  assert.equal(row(result,"storeA").deliveryReferences.length,3);
  // No remaining inference: report abstentions instead of a misleading nonmatch.
  const noLots=data.filter(q=>q.predicate.value!==ns+"lot");
  assert((await gate(noLots)).rows.every(r=>r.status==="unknown"));
});
