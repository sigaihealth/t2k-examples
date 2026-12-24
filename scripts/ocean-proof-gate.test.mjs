import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import {DataFactory} from "n3";
import {parseScoped} from "./query-bindings.mjs";
import {deriveOwlLineage} from "@t2kai/core/owl-lineage";
import {checkShapes,runExample} from "./run.mjs";
import {oceanProofGate} from "./ocean-proof-gate.mjs";
const {namedNode:n,literal:l,quad:q}=DataFactory;
const root=new URL("../examples/ocean/",import.meta.url);
const read=f=>fs.readFileSync(new URL(f,root),"utf8");
const data=parseScoped(read("observations.ttl"),"data"),ontology=parseScoped(read("ontology.ttl"),"ontology"),shapes=parseScoped(read("shapes.ttl"),"shape"),fixture=JSON.parse(read("case-data.json"));
const ns="https://t2k.ai/examples/ndbc/",sosa="http://www.w3.org/ns/sosa/",qudt="http://qudt.org/schema/qudt/",xsd="http://www.w3.org/2001/XMLSchema#",src="http://www.w3.org/ns/prov#wasDerivedFrom";
const r=ns+"report46041", result=ns+"result46041",missing=ns+"report46027",unit="http://qudt.org/vocab/unit/DEG_C";
const by=(s,p)=>t=>t.subject.value===s&&t.predicate.value===p;
const replace=(s,p,o)=>[...data.filter(x=>!by(s,p)(x)),q(n(s),n(p),o)];
const gate=(d=data,report=deriveOwlLineage([...d,...ontology]))=>oceanProofGate(d,ontology,shapes,report,fixture,checkShapes);
const unknown=(g,station="46041")=>{const row=g.rows.find(x=>x.station===station);assert.equal(row.status,"unknown");assert(!row.proof);assert.equal(row.temperatureC,undefined);};
test("historical NOAA source and Core unit proof gate separate scoped presence from global SHACL gap",async()=>{
 const r=await runExample("ocean"),b=r.domainProofGate.baseline,a=r.domainProofGate.afterRemovingEvidence;
 assert.equal(b.localShapeConforms,false);
 assert.equal(b.rows[0].temperatureC,"11.8");assert.equal(b.rows[0].proof.derivations[0].rule,"propertyChain");
 assert.match(b.rows[0].rawRowSha256,/^[a-f0-9]{64}$/);assert.equal(b.authorization,"not_authorized");unknown(b,"46027");unknown(a);unknown(a,"46027");
});
test("untyped, mismatched, conflicting and missing exact data cannot authorize a reported value",async()=>{
 for(const changed of [
 replace(result,qudt+"numericValue",l("11.8",n(xsd+"string"))),
 replace(result,qudt+"numericValue",l("11.9",n(xsd+"decimal"))),
 [...data,q(n(result),n(qudt+"numericValue"),l("12.8",n(xsd+"decimal")))],
 replace(result,qudt+"unit",n("http://qudt.org/vocab/unit/DEG_F")),
 replace(r,src,n("https://www.ndbc.noaa.gov/data/realtime2/46027.txt")),
 replace(r,sosa+"observedProperty",n("https://example.org/another-variable")),
 replace(r,ns+"rawWTMP",l("11.9")),
 data.filter(x=>!by(r,sosa+"hasResult")(x)),
 [...data,q(n(missing),n(sosa+"hasResult"),n(result))],
 [...data,q(n(r),n(ns+"reportedTemperatureUnit"),n(unit))],
 [...data,q(n(ns+"duplicate"),n(ns+"stationId"),l("46041")),q(n(ns+"duplicate"),n(sosa+"resultTime"),l("2026-12-24T04:30:00Z"))],
 ]){const g=await gate(changed);unknown(g);unknown(g,"46027");}
});
test("a false numeric addition on a frozen MM record remains unknown",async()=>{
 const d=[...data,q(n(missing),n(sosa+"hasResult"),n(ns+"fabricated")),q(n(ns+"fabricated"),n(qudt+"numericValue"),l("0",n(xsd+"decimal"))),q(n(ns+"fabricated"),n(qudt+"unit"),n(unit))];
 unknown(await gate(d),"46027");
});
test("stale and forged Core reports fail closed rather than reusing old values",async()=>{
 const prior=deriveOwlLineage([...data,...ontology]),changed=data.filter(x=>!by(r,sosa+"hasResult")(x));
 await assert.rejects(gate(changed,prior),/altered report/);
 const forged=structuredClone(prior);forged.facts.find(x=>x.s===r&&x.p===ns+"reportedTemperatureUnit").derivations[0].depth++;
 await assert.rejects(gate(data,forged),/altered report/);
});
