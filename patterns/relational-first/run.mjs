// Local public-source SQL-first teaching pattern, Apache-2.0.
// No external connector, production writes, or authorization implied.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import path from "node:path";
import initSqlJs from "sql.js";
import {Parser,DataFactory,Store as N3Store,Writer} from "n3";
import oxigraph from "oxigraph";
import SHACLValidator from "rdf-validate-shacl";
import {parseOntologyPackManifest,canonicalSourceMappingHash,executeSourceMapping} from "@t2kai/core";
import {compileOntologyPackSet} from "@t2kai/core/compiler";
import {deriveOwlLineage,verifyOwlLineage,compareOwlLineage,owlTriple} from "@t2kai/core/owl-lineage";
import {checkNdbcSnapshot} from "../../scripts/ndbc-source.mjs";
import {verifyFixtureInputs,assertSqlProjection,verifyMappedEvidence} from "./evidence-checks.mjs";

const base=path.dirname(fileURLToPath(import.meta.url));
const readDisk=name=>readFileSync(path.join(base,name));
const locked=JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(readDisk("fixture-lock.json")));
const snapshot=verifyFixtureInputs(locked,readDisk);
const read=name=>{assert(snapshot.has(name),"Unpinned teaching artifact");return snapshot.get(name);};
const fixture=JSON.parse(read("case-data.json"));
const schema=read("schema.sql"), query=read("question.sql"), pack=JSON.parse(read("ontology-pack.json"));
const h=x=>createHash("sha256").update(x).digest("hex");
const date="2026-12-24T04:30:00Z", params=[date,"46027","46041"];
const ex="https://t2k.ai/examples/ndbc/",sosa="http://www.w3.org/ns/sosa/",qudt="http://qudt.org/schema/qudt/",prov="http://www.w3.org/ns/prov#",rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#",xsd="http://www.w3.org/2001/XMLSchema#";
const unit="http://qudt.org/vocab/unit/DEG_C";
const target={s:ex+"report46041",p:ex+"reportedTemperatureUnit",o:unit};
const eq=(a,b)=>a.s===b.s&&a.p===b.p&&a.o===b.o;
const rowKey=r=>r.station_id+"@"+r.reported_at;
const frozen=checkNdbcSnapshot(fixture);
const parsed=parseOntologyPackManifest(pack);assert(parsed,"Invalid pack");
const compiled=compileOntologyPackSet({manifests:[pack],roots:[{ontologyId:parsed.ontologyId,version:parsed.ontologyVersion}],mode:"deployment"});
assert.equal(compiled.status,"valid");
const mapping=compiled.definitions.find(d=>d.definitionKind==="source_mapping"&&d.localId==="sql_observation_v1")?.body;
assert(mapping?.fieldMappings?.length);
const mappingHash=canonicalSourceMappingHash(mapping);
assert.equal(mappingHash,locked.mappingHash,"Reviewed mapping changed");
function toEnvelope(r){
 const payload={report_key:rowKey(r),station_id:r.station_id,reported_at:r.reported_at,raw_wtmp:r.raw_wtmp,
  source_url:r.source_url,raw_row_sha256:r.raw_row_sha256,observed_at:fixture.retrievedUTC};
 if(r.temperature_c!==null){payload.temperature_c=Number(r.temperature_c);payload.unit="degC";}
 return {sourceSystem:"local.ndbc-snapshot",sourceLocator:"local://ndbc-snapshot/reports/"+r.station_id,sourceRecordKey:payload.report_key,sourceSchemaVersion:"ndbc-sql-v1",payload,eventTime:r.reported_at,observedTime:fixture.retrievedUTC,
  authenticationState:"system_asserted",authorityRef:"authority:public-demo-steward",dataClassification:"public",purposeTags:["local-teaching"],retentionPolicy:{schedule:"local-example"}};
}
function map(e,extra={}){return executeSourceMapping({mapping,expectedMappingHash:mappingHash,envelope:e,...extra});}
function sqlRows(db,sql,values){const s=db.prepare(sql);try{s.bind(values);const rows=[];while(s.step())rows.push(s.getAsObject());return rows;}finally{s.free();}}
const insert1="INSERT INTO stations (station_id,display_name) VALUES ($1,$2)";
const insert2="INSERT INTO reports (station_id,reported_at,raw_wtmp,temperature_c,source_url,raw_row_sha256) VALUES ($1,$2,$3,$4,$5,$6)";
const stationValues=r=>[r.station_id,r.display_name];
const readingValues=r=>[r.station_id,r.reported_at,r.raw_wtmp,r.temperature_c,r.source_url,r.raw_row_sha256];
const normalize=rows=>rows.map(r=>({...r,temperature_c:r.temperature_c===null?null:Number(r.temperature_c)}));
async function readSqlite(){
 const SQL=await initSqlJs(),db=new SQL.Database();
 try{
   db.run("PRAGMA foreign_keys=ON");db.run(schema);db.run("BEGIN");
   for(const r of frozen){db.run(insert1,stationValues(r));db.run(insert2,readingValues(r));}db.run("COMMIT");
   db.run("PRAGMA query_only=ON");db.run("BEGIN");
   const rows=normalize(sqlRows(db,query,params));const after=normalize(sqlRows(db,query,[date,"46027","46027"]));
   // query-only mode must reject a write; check transactional guard without altering input.
   assert.throws(()=>db.run("DELETE FROM reports"));
   db.run("COMMIT");
   return {engine:"SQLite in-memory via sql.js",rows,after,readOnlyTransaction:true};
 }finally{db.close();}
}
async function readPostgres(url){
 // Optional real Postgres demo ONLY on explicitly designated loopback scratch DB.
 let parsed;try{parsed=new URL(url);}catch{throw new Error("Use only a loopback scratch database named t2k_relational_demo");}
 const port=Number(parsed.port);
 const valid=["postgres:","postgresql:"].includes(parsed.protocol)&&["127.0.0.1","[::1]"].includes(parsed.hostname)
   &&parsed.pathname==="/t2k_relational_demo"&&parsed.search===""&&parsed.hash===""
   &&!!parsed.username&&!!parsed.password&&Number.isInteger(port)&&port>=1&&port<=65535;
 assert(valid,"Use only a loopback scratch database named t2k_relational_demo with explicit port and demo credentials; no query or fragment options");
 let user,password;try{user=decodeURIComponent(parsed.username);password=decodeURIComponent(parsed.password);}catch{throw new Error("Invalid local demo credentials");}
 assert(user.length>0&&password.length>0&&!/[\x00-\x1f\x7f]/.test(user+password),"Invalid local demo credentials");
 const {Client}=await import("pg");
 // Do not pass a URI: pg-connection-string query params can override host.
 // Only explicit numeric loopback and the scratch database are allowed.
 // No TLS, ambient search_path/options or replication on this local-only demo.
 const client=new Client({host:parsed.hostname==="[::1]"?"::1":parsed.hostname,port,database:"t2k_relational_demo",user,password,
   ssl:false,options:"-c search_path=pg_temp,pg_catalog",replication:"false",client_encoding:"UTF8",
   application_name:"t2k_relational_demo",connectionTimeoutMillis:3000,statement_timeout:10000});
 try{
   await client.connect();
   await client.query("BEGIN");
   // Session-scoped TEMP tables only: never alter persistent or caller tables.
   await client.query(schema.replaceAll("CREATE TABLE","CREATE TEMP TABLE"));
   for(const r of frozen){await client.query(insert1,stationValues(r));await client.query(insert2,readingValues(r));}
   await client.query("COMMIT");
   await client.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
   const readOnly=(await client.query("SHOW transaction_read_only")).rows[0].transaction_read_only==="on";assert(readOnly);
   const rows=normalize((await client.query(query,params)).rows);
   const after=normalize((await client.query(query,[date,"46027","46027"])).rows);
   await client.query("COMMIT");return {engine:"PostgreSQL read-only repeatable-read snapshot (session temp fixtures)",rows,after,readOnlyTransaction:readOnly};
 }catch(error){
   const code=typeof error?.code==="string"&&/^[A-Z0-9_]{1,24}$/.test(error.code)?error.code:"unknown";
   throw new Error("PostgreSQL scratch rehearsal failed ("+code+"); inspect your local database configuration.");
 }finally{await client.end().catch(()=>{});}
}
const {namedNode:N,literal:L,quad:Q}=DataFactory;
const iri=(s,p,o)=>Q(N(s),N(p),N(o)),lit=(s,p,o,t)=>Q(N(s),N(p),t?L(String(o),N(t)):L(String(o)));
function graph(mapped){
 return mapped.flatMap(m=>{
   assert.equal(m.receipt.status,"mapped");assert.equal(m.receipt.humanReviewRequired,false);
   const f=Object.fromEntries(m.canonicalRecord.fields.map(x=>[x.propertyRef,x.value]));
   const id=ex+"report"+f.station_id, rid=ex+"result"+f.station_id;
   const out=[iri(id,rdf+"type",ex+"TemperatureReport"),lit(id,ex+"stationId",f.station_id),lit(id,sosa+"resultTime",f.reported_at,xsd+"dateTime"),lit(id,ex+"rawWTMP",f.raw_wtmp),
      iri(id,prov+"wasDerivedFrom",f.source_url),lit(id,ex+"sourceRowSha256",f.raw_row_sha256),lit(id,ex+"mappingReceiptHash",m.receipt.receiptHash)];
   if(Object.hasOwn(f,"temperature_c")){
     assert.equal(f.unit,"degC");out.push(iri(id,rdf+"type",sosa+"Observation"),iri(id,sosa+"observedProperty","http://vocab.nerc.ac.uk/collection/P01/current/TEMPPR01/"),
       iri(id,sosa+"hasFeatureOfInterest",ex+"waterNear"+f.station_id),iri(id,sosa+"hasResult",rid),iri(rid,rdf+"type",qudt+"QuantityValue"),lit(rid,qudt+"numericValue",f.temperature_c,xsd+"decimal"),iri(rid,qudt+"unit",unit));
   }return out;
 });
}
const parse=(t)=>new Parser({format:"text/turtle"}).parse(t);
const ontology=parse(read("ontology.ttl")),shapes=parse(read("shapes.ttl"));
async function semantic(data){
 const validator=new SHACLValidator(new N3Store(shapes));
 const shape=await validator.validate(validator.factory.dataset(data.map(q=>validator.factory.fromQuad(q))));
 const store=new oxigraph.Store(oxigraph.parse(new Writer({format:"N-Quads"}).quadsToString(data),{format:"application/n-quads"}));
 const rows=JSON.parse(store.query(read("presence.rq"),{results_format:"json"})).results.bindings.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,v.value])));
 const source=[...data,...ontology],lineage=deriveOwlLineage(source);assert(verifyOwlLineage(source,lineage));
 return {shapeGaps:shape.results.length,shapeConformant:shape.conforms,rows,lineage,source};
}
export async function runRelational({postgresUrl}={}){
 const sql=postgresUrl?await readPostgres(postgresUrl):await readSqlite();
 assertSqlProjection(sql,frozen,date);
 assert.equal(sql.rows.length,2);assert.deepEqual(sql.rows.map(r=>[r.station_id,r.temperature_c]),[["46027",null],["46041",11.8]]);
 const envelopes=sql.rows.map(toEnvelope),mapped=envelopes.map(e=>map(e));
 const afterEnvelopes=sql.after.map(toEnvelope),afterMapped=afterEnvelopes.map(e=>map(e));
 mapped.forEach((m,i)=>verifyMappedEvidence(m,envelopes[i],mappingHash));
 afterMapped.forEach((m,i)=>verifyMappedEvidence(m,afterEnvelopes[i],mappingHash));
 // Supply exact accepted idempotency receipt, not a bare key; replay is duplicate.
 const r=mapped[1].receipt;
 const duplicate=map(envelopes[1],{acceptedIdempotencyRecords:[{idempotencyKey:r.idempotencyKey,sourcePayloadHash:r.sourcePayloadHash,canonicalOutputHash:r.canonicalOutputHash}]});
 const drift=map({...envelopes[1],sourceSchemaVersion:"unreviewed-v2"});
 const changedPayload=map({...envelopes[1],payload:{...envelopes[1].payload,temperature_c:999}},{
   acceptedIdempotencyRecords:[{idempotencyKey:r.idempotencyKey,sourcePayloadHash:r.sourcePayloadHash,canonicalOutputHash:r.canonicalOutputHash}]});
 assert.equal(duplicate.receipt.status,"duplicate");assert.equal(drift.receipt.status,"quarantined");
 assert.equal(changedPayload.receipt.status,"rejected","Changed payload cannot be an exact replay");
 const unknownFields=mapped[0].canonicalRecord.fields;assert(!unknownFields.some(f=>f.propertyRef==="temperature_c"));
 const before=await semantic(graph(mapped)),after=await semantic(graph(afterMapped));
 assert.equal(before.shapeGaps,1);assert.equal(before.shapeConformant,false);
 assert.equal(before.rows.find(x=>x.station==="46041")?.temperature,"11.8");
 assert.equal(before.rows.find(x=>x.station==="46027")?.temperature,undefined);
 assert.equal(after.rows.length,1);assert.equal(after.rows[0].temperature,undefined);
 // Compare the complete returned selected RDF projection, including provenance.
 const projected=rows=>rows.map(row=>({station:row.station_id,time:row.reported_at,source:row.source_url,
   ...(row.temperature_c===null?{}:{temperature:String(row.temperature_c)})}));
 assert.deepEqual(before.rows,projected(sql.rows),"RDF projection differs from SQL evidence");
 assert.deepEqual(after.rows,projected(sql.after),"RDF counterexample projection differs from SQL evidence");
 const fact=before.lineage.facts.find(f=>eq(f,target));assert(fact&&!fact.asserted&&fact.derivations.length>0);
 const loss=compareOwlLineage(before.lineage,after.lineage).lost.find(f=>eq(f,target));assert(loss);
 assert(!verifyOwlLineage(after.source,before.lineage));
 const tampered=structuredClone(before.lineage);tampered.facts.find(f=>eq(f,target)).derivations[0].depth+=100;
 assert(!verifyOwlLineage(before.source,tampered));
 verifyFixtureInputs(locked,readDisk);
 return {engine:sql.engine,authorization:"not_authorized",sourceFixtureSha256:h(read("case-data.json")),mappingHash,packCompilation:compiled.status,
  readOnlyQueryTransaction:sql.readOnlyTransaction,sqlRows:sql.rows,querySha256:h(query),
  mappingReceipts:mapped.map(m=>({sourceRecordKey:m.receipt.sourceRecordKey,status:m.receipt.status,receiptHash:m.receipt.receiptHash,sourcePayloadHash:m.receipt.sourcePayloadHash})),
  duplicateStatus:duplicate.receipt.status,driftStatus:drift.receipt.status,changedPayloadStatus:changedPayload.receipt.status,
  sparqlRows:before.rows,missingnessShapeGaps:before.shapeGaps,inferredConclusion:fact,
  counterexample:{scenario:"restrict query to station 46027 only; original SQL remains unchanged",sqlRows:sql.after,sparqlRows:after.rows,lostConclusion:loss,oldReceiptRejected:true},
  tamperRejected:true};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await runRelational({postgresUrl:process.env.T2K_DEMO_PG_URL}),null,2));}
 catch(e){console.error(e);process.exitCode=1;}
}
