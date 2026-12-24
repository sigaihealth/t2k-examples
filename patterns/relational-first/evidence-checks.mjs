// Apache-2.0. Exact fixture, SQL and mapping checks for the local teaching path.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {semanticHash} from "@t2kai/core/compiler";
const h=x=>createHash("sha256").update(x).digest("hex");
const expectedFiles=["case-data.json","schema.sql","question.sql","ontology-pack.json","ontology.ttl","shapes.ttl","presence.rq"].sort();
// Read each exact pinned artifact once. This is a change-detection lock,
// not a signature or verification of source authenticity.
export function verifyFixtureInputs(lock,read) {
 assert(lock?.version===1&&typeof lock.mappingHash==="string"&&/^[a-f0-9]{64}$/.test(lock.mappingHash),"Invalid reviewed pattern lock");
 assert(lock.sha256&&typeof lock.sha256==="object"&&!Array.isArray(lock.sha256),"Missing reviewed pattern hashes");
 assert.deepEqual(Object.keys(lock.sha256).sort(),expectedFiles,"Reviewed pattern lock input inventory differs");
 const contents=new Map();
 for(const name of expectedFiles) {
  const value=read(name);
  const bytes=Buffer.isBuffer(value)?value:Buffer.from(value,"utf8");
  assert.equal(h(bytes),lock.sha256[name],"Reviewed pattern input changed: "+name);
  let text;try{text=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes);}
  catch{throw new Error("Reviewed pattern input is not valid UTF-8: "+name);}
  contents.set(name,text);
 }
 return contents;
}
export function assertSqlProjection(sql,frozen,reportDate) {
 // One reviewed report-date and exactly the two public stations used by the
 // fixed parameterized demo query. No date/asset identity aliasing.
 assert.deepEqual(frozen.map(r=>r.station_id).sort(),["46027","46041"],"Reviewed SQL scope differs");
 assert(frozen.every(r=>r.reported_at===reportDate),"Reviewed SQL date scope differs");
 const sort=(a,b)=>a.station_id<b.station_id?-1:a.station_id>b.station_id?1:0;
 const expected=[...frozen].sort(sort);
 assert.deepEqual(sql.rows,expected,"SQL projection differs from exact frozen records");
 assert.deepEqual(sql.after,expected.filter(r=>r.station_id==="46027"),"SQL counterexample scope or projection differs");
}
export function verifyMappedEvidence(result,envelope,mappingHash) {
 const {receipt,canonicalRecord}=result;
 assert.equal(receipt.status,"mapped","Expected mapped fixture");
 assert.equal(receipt.humanReviewRequired,false);
 assert.equal(receipt.mappingHash,mappingHash,"Mapped receipt revision differs");
 assert.equal(receipt.mappingId,"sql_observation_v1","Mapped receipt definition differs");
 assert.equal(receipt.mappingVersion,"1.0.0","Mapped receipt mapping version differs");
 for(const k of ["sourceSystem","sourceLocator","sourceRecordKey","sourceSchemaVersion","eventTime","observedTime",
   "authenticationState","authorityRef","dataClassification","purposeTags","retentionPolicy"])
   assert.deepEqual(receipt[k],envelope[k],"Mapped receipt source binding differs: "+k);
 assert.equal(receipt.sourcePayloadHash,semanticHash(envelope.payload),"Mapped payload hash differs");
 assert.equal(receipt.canonicalOutputHash,semanticHash(canonicalRecord),"Mapped record hash differs");
 const {receiptHash,...body}=receipt;
 assert.equal(receiptHash,semanticHash(body),"Mapped receipt hash differs");
 assert.equal(canonicalRecord.objectRef,"temperature_report","Mapped canonical object type differs");
 assert.deepEqual(canonicalRecord.identity,{report_key:envelope.payload.report_key},"Mapped canonical identity differs");
 const expected=Object.fromEntries(Object.entries(envelope.payload).filter(([key])=>key!=="observed_at"));
 const fields=canonicalRecord.fields;
 assert.equal(fields.length,Object.keys(expected).length,"Mapped field inventory differs");
 assert.equal(new Set(fields.map(field=>field.propertyRef)).size,fields.length,"Mapped duplicate field");
 assert.deepEqual(Object.fromEntries(fields.map(field=>[field.propertyRef,field.value])),expected,"Mapped field values differ from frozen SQL projection");
 for(const field of fields) {
   const prov=field.provenance;
   assert.equal(field.conflictPolicy,"require_review","Mapped conflict policy differs");
   assert.equal(prov.mappingId,receipt.mappingId,"Mapped field definition differs");
   assert.equal(prov.authorityDomain,"public_observation","Mapped authority domain differs");
   for(const k of ["sourceSystem","sourceLocator","sourceRecordKey","sourceSchemaVersion","eventTime","observedTime",
     "authenticationState","authorityRef","dataClassification","purposeTags","retentionPolicy"])
     assert.deepEqual(prov[k],envelope[k],"Mapped field source binding differs: "+k);
   assert.equal(prov.sourcePath,"$."+field.propertyRef,"Mapped field source path differs");
   assert.equal(prov.mappingHash,mappingHash,"Mapped field revision differs");
   assert.equal(prov.sourcePayloadHash,receipt.sourcePayloadHash,"Mapped field payload hash differs");
   assert.equal(prov.sourceValueHash,semanticHash(expected[field.propertyRef]),"Mapped field source value hash differs");
 }
 return true;
}
