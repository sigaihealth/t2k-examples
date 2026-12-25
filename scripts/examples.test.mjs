import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {Parser} from "n3";
import {ENGINE} from "./core-release.mjs";
import {EXAMPLES,runExample,verifySnapshotInputs,checkShapes} from "./run.mjs";
for(const name of EXAMPLES) test(name+" — actual Core lineage, SPARQL, SHACL, tamper & removal",async()=>{
  const report=await runExample(name);
  assert.equal(report.engine,ENGINE);
  assert.equal(report.authorization,"not_authorized");
  assert(report.lineage.exactReplayVerified && report.lineage.tamperedReplayRejected && report.lineage.changedGraphReplayRejected);
  assert(report.lineage.directProofsVerified && report.lineage.directTargetWitnessed && report.lineage.lostCount>0);
  assert.equal(report.sourceIntegrity.status,"matches_reviewed_local_snapshot");
  assert.equal(report.sourceIntegrity.externalAuthenticityVerified,false);
});


test("all shipped source files, manifests, queries, shapes and ontologies are pinned", async()=>{
  const lock=JSON.parse(await fs.readFile(new URL("../snapshot-lock.json",import.meta.url),"utf8"));
  assert.deepEqual(Object.keys(lock.examples).sort(),[...EXAMPLES].sort());
  for(const slug of EXAMPLES){
    const dir=new URL("../examples/"+slug+"/",import.meta.url);
    const files=(await fs.readdir(dir)).filter(name=>/\.(json|ttl|rq)$/.test(name)).sort();
    const pins=lock.examples[slug];
    assert.deepEqual(Object.keys(pins).sort(),files);
    const read=f=>fs.readFile(new URL(f,dir));
    await verifySnapshotInputs(pins,read);
    for(const altered of files){
      await assert.rejects(verifySnapshotInputs(pins,async name=>
        name===altered?Buffer.concat([await read(name),Buffer.from("\n")]):read(name)),
      /Released snapshot input changed/);
    }
  }
});

test("finance shape rejects contradictory raw observation instead of trusting normalized amount",async()=>{
  const dir=new URL("../examples/finance/",import.meta.url);
  const source=await fs.readFile(new URL("fixture.ttl",dir),"utf8");
  const shapes=new Parser().parse(await fs.readFile(new URL("shapes.ttl",dir),"utf8"));
  assert((await checkShapes(new Parser().parse(source),shapes)).conforms);
  const start=source.indexOf("<https://example.org/t2k/finance-story/fictional/observation/fictional-risk-feed/2> a ex:FictionalObservation");
  assert(start>=0);
  const altered=source.slice(0,start)+source.slice(start).replace("ex:amount 1200000","ex:amount 1300000");
  assert.notEqual(altered,source);
  const report=await checkShapes(new Parser().parse(altered),shapes);
  assert.equal(report.conforms,false);
  assert(report.violations.some(v=>v.component?.endsWith("EqualsConstraintComponent")));
});

test("reviewed re-pin alone cannot hide divergence between selected factual fields and RDF",async()=>{
  const {checkSourceProjection}=await import("./source-projection.mjs");
  const cases=[
    ["pharma","case-data.json",d=>d.observedRecords[0].strength="900 mg/1"],
    ["finance","case-data.json",d=>d.fictionalScenario.rows[1].amount=1300000],
    ["ocean","case-data.json",d=>d.rows[1].rawWTMP="0"],
    ["payer","source-facts.json",d=>d.observations.eligibilityExample.allowedMoney.value="900"],
    ["utility","source-facts.json",d=>d.observations.rows[3].generatorCount=0],
  ];
  for(const [slug,file,mutate] of cases){
    const dir=new URL("../examples/"+slug+"/",import.meta.url);
    const m=JSON.parse(await fs.readFile(new URL("example.json",dir),"utf8"));
    const q=new Parser().parse(await fs.readFile(new URL(m.data,dir),"utf8"));
    const raw=await fs.readFile(new URL(file,dir),"utf8"),json=JSON.parse(raw);
    assert(checkSourceProjection(slug,q,new Map([[file,raw]])).checks>0);
    mutate(json);
    assert.throws(()=>checkSourceProjection(slug,q,new Map([[file,JSON.stringify(json)]])),/Source projection/);
  }
});

test("exact decimal projection rejects precision loss even after deliberate local re-pin",async()=>{
  const {checkSourceProjection}=await import("./source-projection.mjs");
  const {exactNumeric}=await import("./exact-numeric.mjs");
  const {createHash}=await import("node:crypto");
  const dir=new URL("../examples/utility/",import.meta.url);
  const lock=JSON.parse(await fs.readFile(new URL("../snapshot-lock.json",import.meta.url),"utf8"));
  const verified=await verifySnapshotInputs(lock.examples.utility,name=>fs.readFile(new URL(name,dir)));
  const data=verified.get("data.ttl");
  assert(checkSourceProjection("utility",new Parser().parse(data),verified).checks>0);
  const changed=data.replace("151206.0","151206.000000000001");
  assert.notEqual(changed,data);
  // Same JS Number, different exact XSD decimal; not queried by the example's
  // SPARQL, but part of the factual projection that must match.
  assert.equal(Number("151206.0"),Number("151206.000000000001"));
  const bytes=Buffer.from(changed);
  const modifiedPins={...lock.examples.utility,"data.ttl":createHash("sha256").update(bytes).digest("hex")};
  const repinned=await verifySnapshotInputs(modifiedPins,name=>name==="data.ttl"?bytes:fs.readFile(new URL(name,dir)));
  assert.throws(()=>checkSourceProjection("utility",new Parser().parse(repinned.get("data.ttl")),repinned),/Source projection value differs/);
  const xsd="http://www.w3.org/2001/XMLSchema#";
  assert.equal(exactNumeric("+001.8000",xsd+"decimal"),exactNumeric("1.8",xsd+"decimal"));
  assert.notEqual(exactNumeric("9007199254740992",xsd+"integer"),exactNumeric("9007199254740993",xsd+"integer"));
  assert.throws(()=>exactNumeric("0x10",xsd+"integer"),/invalid integer/);
  assert.throws(()=>exactNumeric("1e2",xsd+"decimal"),/invalid decimal/);
  const invalid=Buffer.from([0xff]),invalidPins={...lock.examples.utility,"data.ttl":createHash("sha256").update(invalid).digest("hex")};
  await assert.rejects(verifySnapshotInputs(invalidPins,name=>name==="data.ttl"?invalid:fs.readFile(new URL(name,dir))),/not valid UTF-8/);
});

test("automotive Core conclusion drives the assembly review gate, and lost proof becomes unknown",async()=>{
  const r=await runExample("automotive");
  const {baseline,afterRemovingEvidence:edited}=r.domainProofGate;
  const labels=g=>g.rows.map(x=>[x.assembly.split("/").at(-1),x.status]);
  assert.deepEqual(labels(baseline),[
    ["ASSEMBLY-100","review_candidate"],["ASSEMBLY-200","review_candidate"],
    ["ASSEMBLY-300","unknown"],["ASSEMBLY-400","scoped_recorded_nonmatch"]
  ]);
  assert.deepEqual(labels(edited),[
    ["ASSEMBLY-100","review_candidate"],["ASSEMBLY-200","unknown"],
    ["ASSEMBLY-300","unknown"],["ASSEMBLY-400","scoped_recorded_nonmatch"]
  ]);
  for(const gate of [baseline,edited]){
    assert.equal(gate.authorization,"not_authorized");
    assert(gate.exactReplayVerified&&gate.directProofRowsVerified);
    for(const row of gate.rows) {
      if(row.status==="unknown"){assert(!row.lot&&!row.proof);continue;}
      assert(row.proof.derivations.some(d=>d.rule==="propertyChain"));
      assert.equal(row.proof.conclusion.o,row.lot);
    }
  }
});

test("automotive gate rejects stale or forged lineage, withholding ambiguous and merely asserted lots",async()=>{
  const {automotiveProofGate}=await import("./run.mjs");
  const {deriveOwlLineage}=await import("@t2kai/core/owl-lineage");
  const {DataFactory:f}=await import("n3");
  const ns="https://t2k.ai/examples/automotive/";
  const dir=new URL("../examples/automotive/",import.meta.url);
  const [data,ontology,shapes]=await Promise.all(["fixture.ttl","ontology.ttl","shapes.ttl"].map(async n=>new Parser().parse(await fs.readFile(new URL(n,dir),"utf8"))));
  const report=deriveOwlLineage([...data,...ontology]);
  const changed=[...data,f.quad(f.namedNode(ns+"PART-02"),f.namedNode(ns+"fromLot"),f.namedNode(ns+"LOT-B"))];
  await assert.rejects(automotiveProofGate(changed,ontology,shapes,report),/rejected altered report/);
  const forged=structuredClone(report);forged.facts.find(r=>r.s===ns+"ASSEMBLY-200"&&r.p===ns+"containsPartFromLot").derivations[0].depth+=1;
  await assert.rejects(automotiveProofGate(data,ontology,shapes,forged),/rejected altered report/);
  const mixed=await automotiveProofGate(changed,ontology,shapes,deriveOwlLineage([...changed,...ontology]));
  assert.equal(mixed.rows.find(r=>r.assembly===ns+"ASSEMBLY-200").status,"unknown");
  const assertedOnly=[...data,f.quad(f.namedNode(ns+"ASSEMBLY-300"),f.namedNode(ns+"containsPartFromLot"),f.namedNode(ns+"LOT-A"))];
  const gate=await automotiveProofGate(assertedOnly,ontology,shapes,deriveOwlLineage([...assertedOnly,...ontology]));
  assert.equal(gate.rows.find(r=>r.assembly===ns+"ASSEMBLY-300").status,"unknown");
});

test("industrial gate reconciles diagnostic w4 pass with duplicate identity and exact Core machine proof",async()=>{
  const r=await runExample("industrial-manufacturing");
  assert.equal(r.queries[0].baseline.find(row=>row.weld.endsWith("/w4")).disposition,"pass");
  assert.equal(r.queries[1].baseline[0].recordCount,"2");
  const states=gate=>gate.rows.map(row=>[row.weld.split("/").at(-1),row.status]);
  assert.deepEqual(states(r.domainProofGate.baseline),[["w1","pass-record-supplied"],["w2","fail-record-supplied"],["w3","unknown"],["w4","unknown"]]);
  assert.deepEqual(states(r.domainProofGate.afterRemovingEvidence),[["w1","unknown"],["w2","fail-record-supplied"],["w3","unknown"],["w4","unknown"]]);
  assert.equal(r.domainProofGate.baseline.rows[3].reason,"duplicate_record_id");
  assert.equal(r.domainProofGate.baseline.authorization,"not_authorized");
  assert(r.domainProofGate.baseline.rows[0].proof.derivations.some(d=>d.rule==="propertyChain"));
});

test("industrial gate rejects altered proof and withholds missing provenance, future timestamp and conflicting label",async()=>{
  const {manufacturingProofGate}=await import("./run.mjs");
  const {deriveOwlLineage}=await import("@t2kai/core/owl-lineage");
  const {DataFactory:f}=await import("n3");
  const ns="https://example.org/t2k/story/manufacturing/";
  const dir=new URL("../examples/industrial-manufacturing/",import.meta.url);
  const [data,ontology,shapes]=await Promise.all(["data.ttl","ontology.ttl","shapes.ttl"].map(async n=>new Parser().parse(await fs.readFile(new URL(n,dir),"utf8"))));
  const report=deriveOwlLineage([...data,...ontology]);
  const without=p=>data.filter(q=>!(q.subject.value===ns+"e1"&&q.predicate.value===ns+p));
  for(const change of [
    without("sourceAnchor"),
    [...without("observedAt"),f.quad(f.namedNode(ns+"e1"),f.namedNode(ns+"observedAt"),f.literal("2026-12-02T00:00:00Z",f.namedNode("http://www.w3.org/2001/XMLSchema#dateTime")))],
    [...data,f.quad(f.namedNode(ns+"e1"),f.namedNode(ns+"disposition"),f.literal("fail"))],
  ]){
    await assert.rejects(manufacturingProofGate(change,ontology,shapes,report),/rejected altered report/);
    const g=await manufacturingProofGate(change,ontology,shapes,deriveOwlLineage([...change,...ontology]));
    assert.equal(g.rows.find(row=>row.weld===ns+"w1").status,"unknown");
  }
});

test("payer proof gates reported allowance and separate claim gap, never invents a balance",async()=>{
  const r=await runExample("payer"),{baseline,afterRemovingEvidence:after}=r.domainProofGate;
  const row=(g,q)=>g.rows.find(x=>x.question===q);
  assert.deepEqual([row(baseline,"reported-allowance").amount,row(baseline,"reported-allowance").currency],["2000","SAR"]);
  assert.equal(row(baseline,"reported-allowance").proof.derivations[0].rule,"inverse");
  assert.deepEqual([row(baseline,"separate-claim-gap").amount,row(baseline,"separate-claim-gap").currency],["10","USD"]);
  assert.equal(row(baseline,"remaining-balance").status,"unknown");
  assert.equal(row(after,"reported-allowance").status,"unknown");
  assert.equal(row(after,"separate-claim-gap").amount,"10");
  for(const g of [baseline,after]){
    assert.equal(g.authorization,"not_authorized");
    assert.equal(g.exactReplayVerified,true);
    for(const r of g.rows.filter(r=>r.status==="unknown"))assert(!("amount" in r)&&!("proof" in r));
  }
});
test("payer gate rejects forged/stale evidence and refuses unsupported locally asserted usage",async()=>{
  const {payerProofGate}=await import("./run.mjs");
  const {deriveOwlLineage}=await import("@t2kai/core/owl-lineage");
  const {DataFactory:f}=await import("n3");
  const ns="https://example.org/t2k/healthcare-story/",xsd="http://www.w3.org/2001/XMLSchema#";
  const dir=new URL("../examples/payer/",import.meta.url);
  const [data,ontology,shapes]=await Promise.all(["data.ttl","ontology.ttl","shapes.ttl"].map(async n=>new Parser().parse(await fs.readFile(new URL(n,dir),"utf8"))));
  const report=deriveOwlLineage([...data,...ontology]);
  const claim=f.namedNode(ns+"E2501-F3");
  const added=[...data,
    f.quad(claim,f.namedNode(ns+"usedAmount"),f.literal("50",f.namedNode(xsd+"decimal"))),
    f.quad(claim,f.namedNode(ns+"usedCurrency"),f.literal("SAR")),
    f.quad(claim,f.namedNode(ns+"historyComplete"),f.literal("true",f.namedNode(xsd+"boolean"))),
    f.quad(claim,f.namedNode(ns+"benefitPeriodVerified"),f.literal("true",f.namedNode(xsd+"boolean")))];
  await assert.rejects(payerProofGate(added,ontology,shapes,report),/rejected altered report/);
  const local=await payerProofGate(added,ontology,shapes,deriveOwlLineage([...added,...ontology]));
  assert.equal(local.rows.find(x=>x.question==="remaining-balance").status,"unknown");
  const forged=structuredClone(report),fact=forged.facts.find(x=>x.o===claim.value&&x.p===ns+"isSourceOfMappedObservation");
  fact.derivations[0].depth+=1;
  await assert.rejects(payerProofGate(data,ontology,shapes,forged),/rejected altered report/);
});
