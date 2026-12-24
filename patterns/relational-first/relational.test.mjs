import test from "node:test";
import assert from "node:assert/strict";
import {runRelational} from "./run.mjs";
test("SQL snapshot → Core mapping → typed evidence and unit lineage",async()=>{
 const result=await runRelational({postgresUrl:process.env.T2K_DEMO_PG_URL});
 assert.equal(result.authorization,"not_authorized");
 assert.equal(result.readOnlyQueryTransaction,true);
 assert.equal(result.packCompilation,"valid");
 assert.deepEqual(result.sqlRows.map(r=>[r.station_id,r.temperature_c]),[["46027",null],["46041",11.8]]);
 assert.equal(result.mappingReceipts.length,2);
 assert(result.mappingReceipts.every(r=>r.status==="mapped"&&/^[a-f0-9]{64}$/.test(r.receiptHash)));
 assert.equal(result.duplicateStatus,"duplicate");assert.equal(result.driftStatus,"quarantined");assert.equal(result.changedPayloadStatus,"rejected");
 assert.equal(result.missingnessShapeGaps,1);
 assert.equal(result.inferredConclusion.asserted,false);
 assert.equal(result.counterexample.lostConclusion.o,"http://qudt.org/vocab/unit/DEG_C");
 assert.equal(result.counterexample.oldReceiptRejected,true);assert.equal(result.tamperRejected,true);
});
test("default portable local example deterministic",async()=>{
 const a=await runRelational();const b=await runRelational();
 assert.deepEqual(a,b);
});
test("refuse non-demo or remote PostgreSQL URL before connecting",async()=>{
 await assert.rejects(runRelational({postgresUrl:"postgresql://example.invalid/production"}),/loopback scratch/);
 await assert.rejects(runRelational({postgresUrl:"postgresql://localhost/production"}),/loopback scratch/);
 for(const url of [
   "postgresql://demo:x@127.0.0.1:5432/t2k_relational_demo?host=evil.invalid",
   "postgresql://demo:x@127.0.0.1:5432/t2k_relational_demo?host=/var/run/postgresql",
   "postgresql://demo:x@127.0.0.1:5432/t2k_relational_demo?sslmode=require",
   "postgresql://demo:x@127.0.0.1:5432/t2k_relational_demo?options=-c",
   "http://demo:x@127.0.0.1:5432/t2k_relational_demo",
   "postgresql://demo:x@127.0.0.1:5432/t2k_relational_demo#fragment",
   "postgresql://demo:x@localhost:5432/t2k_relational_demo",
   "postgresql://127.0.0.1:5432/t2k_relational_demo"
 ]) await assert.rejects(runRelational({postgresUrl:url}),/loopback scratch/);
});

test("locally re-pinned fixture cannot hide wrong source URI, duplicate WTMP or inconsistent row metadata",async()=>{
 const {readFileSync}=await import("node:fs"),{createHash}=await import("node:crypto");
 const {verifyFixtureInputs}=await import("./evidence-checks.mjs");
 const {checkNdbcSnapshot}=await import("../../scripts/ndbc-source.mjs");
 const raw=name=>readFileSync(new URL(name,import.meta.url),"utf8"),lock=JSON.parse(raw("fixture-lock.json"));
 const original=verifyFixtureInputs(lock,raw),fixture=JSON.parse(original.get("case-data.json"));
 assert.equal(checkNdbcSnapshot(fixture).length,2);
 for(const mutate of [
  d=>{d.rows[0].source=d.rows[1].source;},
  d=>{d.rows[0].header+=" WTMP";d.rows[0].unitHeader+=" degC";d.rows[0].rawLine+=" -5.0";},
  d=>{d.rows[0].rawLine+=" 1";},
  d=>{d.rows[0].unit="K";},
  d=>{d.rows[0].utc="2026-12-24T05:30:00Z";},
  d=>{d.retrievedUTC="2026-12-24T04:20:00Z";}
 ]){
  const changed=structuredClone(fixture);mutate(changed);
  const text=JSON.stringify(changed),newLock={...lock,sha256:{...lock.sha256,"case-data.json":createHash("sha256").update(text).digest("hex")}};
  const repinned=verifyFixtureInputs(newLock,name=>name==="case-data.json"?text:raw(name));
  assert.throws(()=>checkNdbcSnapshot(JSON.parse(repinned.get("case-data.json"))),/Source projection/);
 }
 const missing=structuredClone(lock);delete missing.sha256["presence.rq"];
 assert.throws(()=>verifyFixtureInputs(missing,raw),/inventory differs/);
 const invalid=Buffer.from([0xff]);
 const invalidLock={...lock,sha256:{...lock.sha256,"case-data.json":createHash("sha256").update(invalid).digest("hex")}};
 assert.throws(()=>verifyFixtureInputs(invalidLock,name=>name==="case-data.json"?invalid:raw(name)),/not valid UTF-8/);
});

test("SQL projection cannot replace source provenance even when locally re-pinned",async()=>{
 const {readFileSync}=await import("node:fs"),{createHash}=await import("node:crypto");
 const {verifyFixtureInputs,assertSqlProjection}=await import("./evidence-checks.mjs");
 const {checkNdbcSnapshot}=await import("../../scripts/ndbc-source.mjs");
 const {default:initSqlJs}=await import("sql.js");
 const raw=name=>readFileSync(new URL(name,import.meta.url),"utf8"),lock=JSON.parse(raw("fixture-lock.json"));
 const altered=raw("question.sql").replace("r.temperature_c, r.source_url,","r.temperature_c, 'https://example.invalid/other-source' AS source_url,");
 assert.notEqual(altered,raw("question.sql"));
 const modified={...lock,sha256:{...lock.sha256,"question.sql":createHash("sha256").update(altered).digest("hex")}};
 const verified=verifyFixtureInputs(modified,name=>name==="question.sql"?altered:raw(name));
 const frozen=checkNdbcSnapshot(JSON.parse(verified.get("case-data.json")));
 const SQL=await initSqlJs(),db=new SQL.Database();
 try{
  db.run("PRAGMA foreign_keys=ON");db.run(verified.get("schema.sql"));
  for(const row of frozen){
   db.run("INSERT INTO stations VALUES (?,?)",[row.station_id,row.display_name]);
   db.run("INSERT INTO reports VALUES (?,?,?,?,?,?)",[row.station_id,row.reported_at,row.raw_wtmp,row.temperature_c,row.source_url,row.raw_row_sha256]);
  }
  db.run("PRAGMA query_only=ON");
  function read(a,b){const stmt=db.prepare(verified.get("question.sql"));try{
    stmt.bind([frozen[0].reported_at,a,b]);const rows=[];while(stmt.step())rows.push(stmt.getAsObject());return rows;
  }finally{stmt.free();}}
  const bad={rows:read("46027","46041"),after:read("46027","46027")};
  assert.deepEqual(bad.rows.map(row=>row.temperature_c),[null,11.8]);
  assert.throws(()=>assertSqlProjection(bad,frozen,frozen[0].reported_at),/SQL projection differs/);
 }finally{db.close();}
});

test("source mapping receipt must bind exact field values and source paths, not only self-consistent hashes",async()=>{
 const {readFileSync}=await import("node:fs");
 const {compileOntologyPackSet,semanticHash}=await import("@t2kai/core/compiler");
 const {canonicalSourceMappingHash,executeSourceMapping}=await import("@t2kai/core");
 const {checkNdbcSnapshot}=await import("../../scripts/ndbc-source.mjs");
 const {verifyMappedEvidence}=await import("./evidence-checks.mjs");
 const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),"utf8"));
 const fixture=read("case-data.json"),r=checkNdbcSnapshot(fixture).find(row=>row.station_id==="46041"),p=read("ontology-pack.json");
 const c=compileOntologyPackSet({manifests:[p],roots:[{ontologyId:p.ontologyId,version:p.ontologyVersion}],mode:"deployment"});
 const m=c.definitions.find(d=>d.definitionKind==="source_mapping"&&d.localId==="sql_observation_v1").body;
 const mappingHash=canonicalSourceMappingHash(m);
 const payload={report_key:r.station_id+"@"+r.reported_at,station_id:r.station_id,reported_at:r.reported_at,raw_wtmp:r.raw_wtmp,temperature_c:r.temperature_c,source_url:r.source_url,raw_row_sha256:r.raw_row_sha256,unit:"degC",observed_at:fixture.retrievedUTC};
 const envelope={sourceSystem:"local.ndbc-snapshot",sourceLocator:"local://ndbc-snapshot/reports/"+r.station_id,sourceRecordKey:payload.report_key,sourceSchemaVersion:"ndbc-sql-v1",payload,eventTime:r.reported_at,observedTime:fixture.retrievedUTC,authenticationState:"system_asserted",authorityRef:"authority:public-demo-steward",dataClassification:"public",purposeTags:["local-teaching"],retentionPolicy:{schedule:"local-example"}};
 const result=executeSourceMapping({mapping:m,envelope,expectedMappingHash:mappingHash});
 assert(verifyMappedEvidence(result,envelope,mappingHash));
 function rehash(x){x.receipt.canonicalOutputHash=semanticHash(x.canonicalRecord);const {receiptHash,...body}=x.receipt;x.receipt.receiptHash=semanticHash(body);return x;}
 const changed=structuredClone(result);changed.canonicalRecord.fields.find(f=>f.propertyRef==="source_url").value="https://example.invalid/incorrect";
 assert.throws(()=>verifyMappedEvidence(rehash(changed),envelope,mappingHash),/field values differ/);
 const path=structuredClone(result);path.canonicalRecord.fields.find(f=>f.propertyRef==="source_url").provenance.sourcePath="$.station_id";
 assert.throws(()=>verifyMappedEvidence(rehash(path),envelope,mappingHash),/field source path differs/);
});
