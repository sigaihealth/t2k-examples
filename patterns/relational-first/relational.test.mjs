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
 assert.equal(result.duplicateStatus,"duplicate");assert.equal(result.driftStatus,"quarantined");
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
