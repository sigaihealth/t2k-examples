// Apache-2.0. All changes are made to in-memory copies of the pinned teaching graph.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {DataFactory as f} from "n3";
import {deriveOwlLineage} from "@t2kai/core/owl-lineage";
import {buildingProofGate,runExample} from "./run.mjs";
import {parseScoped} from "./query-bindings.mjs";

const ex="http://example.com#",brick="https://brickschema.org/schema/Brick#",rec="https://w3id.org/rec#";
const type="http://www.w3.org/1999/02/22-rdf-syntax-ns#type",sameAs="http://www.w3.org/2002/07/owl#sameAs";
const serves="https://example.org/t2k/story/building/servesZoneViaTerminal";
const row=(r,id)=>r.rows.find(v=>v.room===ex+id);
const iri=f.namedNode;
const q=(s,p,o)=>f.quad(iri(s),iri(p),iri(o));
const dir=new URL("../examples/smart-buildings-field-service/",import.meta.url);
async function fixture(){
  const [data,ontology,shapes]=await Promise.all(["data.ttl","ontology.ttl","shapes.ttl"].map(file=>fs.readFile(new URL(file,dir),"utf8")));
  return [parseScoped(data,"data"),parseScoped(ontology,"ontology"),parseScoped(shapes,"shapes")];
}
const without=(data,s,p,o)=>data.filter(t=>!(t.subject.value===s&&t.predicate.value===p&&(o===undefined||t.object.value===o)));

test("building outcome gates declared point on exact verified feed path; all four rooms remain scoped on premise removal",async()=>{
  const r=await runExample("smart-buildings-field-service");
  const {baseline,afterRemovingEvidence:after}=r.domainProofGate;
  assert.equal(baseline.authorization,"not_authorized");
  assert.equal(after.authorization,"not_authorized");
  assert.deepEqual(baseline.rows.map(x=>x.status),["linked_temperature_point","linked_temperature_point","unknown","unknown"]);
  assert.deepEqual(after.rows.map(x=>x.status),["unknown","unknown","unknown","unknown"]);
  for(const id of ["Room1","Room2"]){
    const supported=row(baseline,id);
    assert.equal(supported.temperaturePoint,ex+"AirTempSensor_RVAV1");
    assert.equal(supported.vav,ex+"RVAV1");
    assert.deepEqual(supported.proof.derivations[0].premises,[
      {s:ex+"MainAHU",p:brick+"feeds",o:ex+"RVAV1"},
      {s:ex+"RVAV1",p:brick+"feeds",o:ex+"Floor1Zone1"}
    ]);
    assert.equal(row(after,id).reason,"missing_or_conflicting_recorded_path");
    assert(!("temperaturePoint" in row(after,id))&&!row(after,id).proof);
  }
  for(const id of ["Room3","Room4"]){
    assert.equal(row(baseline,id).reason,"temperature_point_not_supplied");
    assert.equal(row(after,id).topologyStatus,"recorded_path_supported");
    assert.equal(row(after,id).reason,"temperature_point_not_supplied");
  }
  assert.equal(r.queries[0].afterRemovingEvidence.length,2); // diagnostic query omits lost rooms, business review retains unknowns
  assert(r.lineage.exactReplayVerified&&r.lineage.tamperedReplayRejected&&r.lineage.changedGraphReplayRejected&&r.lineage.directTargetWitnessed);
});

test("building gate fails closed for conflicts, missing point/type/path, aliases and asserted-only proof",async()=>{
  const [data,ontology,shapes]=await fixture();
  const report=deriveOwlLineage([...data,...ontology]);
  const sensor=ex+"AirTempSensor_RVAV1",vav=ex+"RVAV1",ahu=ex+"MainAHU",zone=ex+"Floor1Zone1";
  const cases=[
    [without(data,sensor,brick+"isPointOf",vav),"Room1"],
    [without(data,sensor,type,brick+"Air_Temperature_Sensor"),"Room2"],
    [[...data,q(sensor,brick+"isPointOf",ex+"RVAV2")],"Room1"],
    [[...data,q(ex+"CompetingSensor",type,brick+"Air_Temperature_Sensor"),q(ex+"CompetingSensor",brick+"isPointOf",vav)],"Room1"],
    [[...data,q(ex+"Room1",rec+"isPartOf",ex+"Floor1Zone2")],"Room1"],
    [[...data,q(vav,brick+"feeds",ex+"Floor1Zone2")],"Room1"],
    [[...data,q(ex+"OtherAHU",brick+"feeds",vav)],"Room2"],
    [[...data,q(ex+"Room2",sameAs,ex+"Room4")],"Room2"],
    [without(data,ex+"Room2",type),"Room2"],
    [[...data,q(ahu,serves,zone)],"Room1"],
    [[...data,q(ex+"InventedSensor",type,brick+"Air_Temperature_Sensor"),q(ex+"InventedSensor",brick+"isPointOf",ex+"RVAV2")],"Room3"],
    [[...without(data,sensor,brick+"isPointOf",vav),q(ex+"Replacement",type,brick+"Air_Temperature_Sensor"),q(ex+"Replacement",brick+"isPointOf",vav)],"Room1"],
  ];
  for(const [change,id] of cases){
    await assert.rejects(buildingProofGate(change,ontology,shapes,report),/rejected altered report/);
    const got=await buildingProofGate(change,ontology,shapes,deriveOwlLineage([...change,...ontology]));
    assert.equal(got.rows.length,4);assert.equal(row(got,id).status,"unknown");
    assert(!("temperaturePoint" in row(got,id)));
  }
  const allFeedsRemoved=data.filter(t=>!(t.subject.value===ahu&&t.predicate.value===brick+"feeds"));
  const allUnknown=await buildingProofGate(allFeedsRemoved,ontology,shapes,deriveOwlLineage([...allFeedsRemoved,...ontology]));
  assert(allUnknown.rows.every(x=>x.status==="unknown"));
  const forged=structuredClone(report);forged.facts.find(x=>!x.asserted).derivations[0].rule="inverse";
  await assert.rejects(buildingProofGate(data,ontology,shapes,forged),/rejected altered report/);
});
