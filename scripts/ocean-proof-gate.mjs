// Apache-2.0. Bounded historical source-presence gate, no external requests.
import assert from "node:assert/strict";
import {Writer} from "n3";
import oxigraph from "oxigraph";
import {verifyOwlLineage} from "@t2kai/core/owl-lineage";
import {compileOwlProofs,verifyOwlProofs} from "@t2kai/core/owl-proofs";
import {checkNdbcSnapshot} from "./ndbc-source.mjs";
import {exactNumeric} from "./exact-numeric.mjs";

const ns="https://t2k.ai/examples/ndbc/",sosa="http://www.w3.org/ns/sosa/",qudt="http://qudt.org/schema/qudt/",xsd="http://www.w3.org/2001/XMLSchema#";
const type="http://www.w3.org/1999/02/22-rdf-syntax-ns#type",source="http://www.w3.org/ns/prov#wasDerivedFrom",unit="http://qudt.org/vocab/unit/DEG_C";
const property="http://vocab.nerc.ac.uk/collection/P01/current/TEMPPR01/";
const triple=(s,p,o)=>({s,p,o});
const eq=(a,b)=>a.s===b.s&&a.p===b.p&&a.o===b.o;
const named=(t,v)=>t?.termType==="NamedNode"&&t.value===v;
const literal=(t,datatype,v)=>t?.termType==="Literal"&&t.datatype.value===xsd+datatype&&!t.language&&(v===undefined||t.value===v);
export async function oceanProofGate(data,ontology,shapes,report,fixture,checkShapes) {
  const sources=checkNdbcSnapshot(fixture), all=[...data,...ontology];
  assert(verifyOwlLineage(all,report),"Ocean Core proof gate rejected stale or altered report");
  const nq=new Writer({format:"N-Quads"}).quadsToString(all);
  const store=new oxigraph.Store(oxigraph.parse(nq,{format:"application/n-quads"}));
  const result=JSON.parse(store.query(compileOwlProofs(all).query,{results_format:"json"}));
  const direct=result.results.bindings.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,v.value])));
  assert(direct.length<=2000&&verifyOwlProofs(all,direct),"Ocean bounded direct proof verification failed");
  const conformance=await checkShapes(data,shapes);
  const values=(s,p)=>data.filter(q=>q.subject.termType==="NamedNode"&&q.subject.value===s&&q.predicate.value===p).map(q=>q.object);
  const one=(s,p)=>{const vs=values(s,p);return vs.length===1?vs[0]:undefined;};
  const typed=(s,c)=>values(s,type).some(t=>named(t,c));
  const rows=sources.map(row=>{
    const question=row.station_id+"@"+row.reported_at, r=ns+"report"+row.station_id;
    const unknown=reason=>({question,station:row.station_id,reportedAt:row.reported_at,status:"unknown",reason});
    const competing=new Map(data.filter(q=>q.predicate.value===ns+"stationId"&&q.object.value===row.station_id&&data.some(t=>t.subject.equals(q.subject)&&t.predicate.value===sosa+"resultTime"&&t.object.value===row.reported_at)).map(q=>[q.subject.termType+":"+q.subject.value,q.subject]));
    if(competing.size!==1||!named([...competing.values()][0],r)||!typed(r,ns+"TemperatureReport")
      ||!literal(one(r,ns+"stationId"),"string",row.station_id)||!literal(one(r,sosa+"resultTime"),"dateTime",row.reported_at)
      ||!literal(one(r,ns+"rawWTMP"),"string",row.raw_wtmp)||!named(one(r,source),row.source_url))return unknown("missing_conflicting_or_unmatched_source_identity");
    if(row.raw_wtmp==="MM")return unknown("frozen_source_reports_missing_temperature");
    if(!typed(r,sosa+"Observation")||!named(one(r,sosa+"observedProperty"),property)
       ||!named(one(r,sosa+"hasFeatureOfInterest"),ns+"waterNear"+row.station_id))return unknown("missing_observation_scope");
    const resultId=ns+"result"+row.station_id,link=one(r,sosa+"hasResult");
    if(!named(link,resultId)||!typed(resultId,qudt+"QuantityValue")
      ||data.filter(q=>q.predicate.value===sosa+"hasResult"&&named(q.object,resultId)).length!==1)return unknown("no_unique_scoped_quantity");
    const value=one(resultId,qudt+"numericValue"),u=one(resultId,qudt+"unit");
    if(!literal(value,"decimal")||!named(u,unit))return unknown("missing_conflicting_or_untyped_value_unit");
    let canonical;
    try{canonical=exactNumeric(value.value,xsd+"decimal");if(canonical!==exactNumeric(row.raw_wtmp,xsd+"decimal"))return unknown("source_value_mismatch");}catch{return unknown("invalid_decimal_value");}
    if(conformance.violations.some(v=>v.focus===r||v.focus===resultId))return unknown("local_shape_gap");
    const expected=triple(r,ns+"reportedTemperatureUnit",unit),premises=[triple(r,sosa+"hasResult",resultId),triple(resultId,qudt+"unit",unit)];
    const facts=report.facts.filter(f=>eq(f,expected)&&!f.asserted&&f.depth===1);
    if(facts.length!==1)return unknown("no_unique_core_temperature_unit_proof");
    const derivations=facts[0].derivations.filter(d=>d.rule==="propertyChain"&&d.depth===1&&d.premises.length===2&&premises.every(p=>d.premises.some(q=>eq(p,q))));
    if(derivations.length!==1||!direct.some(d=>eq(d,expected)&&d.rule==="propertyChainFF"&&d.a===sosa+"hasResult"&&d.b===qudt+"unit"&&d.via===resultId))return unknown("no_exact_replayed_quantity_unit_witness");
    return {question,station:row.station_id,reportedAt:row.reported_at,status:"reported_value_with_replayed_unit",
      temperatureC:canonical,source:row.source_url,rawRowSha256:row.raw_row_sha256,
      proof:{conclusion:expected,derivations}};
  });
  return {status:"review_only",authorization:"not_authorized",scope:"Frozen selected NOAA NDBC factual rows and original local ontology only; not current sensor conditions, scientific QC, calibration, forecast, navigation or operational advice.",exactReplayVerified:true,directProofRowsVerified:true,localShapeConforms:conformance.conforms,rows};
}
