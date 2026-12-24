import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {Parser} from "n3";
import {EXAMPLES,runExample,verifySnapshotInputs,checkShapes} from "./run.mjs";
for(const name of EXAMPLES) test(name+" — actual Core lineage, SPARQL, SHACL, tamper & removal",async()=>{
  const report=await runExample(name);
  assert.equal(report.engine,"@t2kai/core@0.10.0");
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
