// Apache-2.0. Reviewed local fixture expectations, not a model benchmark.
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import path from "node:path";
import {ENGINE} from "./core-release.mjs";
import {EXAMPLES,runExample} from "./run.mjs";
const U="unknown",R="review_candidate",N="scoped_recorded_nonmatch",P="pass-record-supplied",F="fail-record-supplied",B="linked_temperature_point",L="reported_listing_association",T="reviewed_fixture_total";
const label=(status,value)=>({status,...(value===undefined?{}:{value})});
const expected={
 automotive: {
  baseline:{"ASSEMBLY-100":label(R,"LOT-A"),"ASSEMBLY-200":label(R,"LOT-A"),"ASSEMBLY-300":label(U),"ASSEMBLY-400":label(N,"LOT-B")},
  afterRemovingEvidence:{"ASSEMBLY-100":label(R,"LOT-A"),"ASSEMBLY-200":label(U),"ASSEMBLY-300":label(U),"ASSEMBLY-400":label(N,"LOT-B")}
 },
 "retail-cpg":{
  baseline:{storeA:label(R,"L-7"),storeB:label(R,"L-7"),storeC:label(U),storeD:label(N,"L-8")},
  afterRemovingEvidence:{storeA:label(R,"L-7"),storeB:label(U),storeC:label(U),storeD:label(N,"L-8")}
 },
 "industrial-manufacturing":{
  baseline:{w1:label(P,"I-001"),w2:label(F,"I-002"),w3:label(U),w4:label(U)},
  afterRemovingEvidence:{w1:label(U),w2:label(F,"I-002"),w3:label(U),w4:label(U)}
 },
 "smart-buildings-field-service":{
  baseline:{Room1:label(B,"AirTempSensor_RVAV1"),Room2:label(B,"AirTempSensor_RVAV1"),Room3:label(U),Room4:label(U)},
  afterRemovingEvidence:{Room1:label(U),Room2:label(U),Room3:label(U),Room4:label(U)}
 },
 pharma:{
  baseline:{"50580-458-11":label(L,"50580-458"),"50580-458-50":label(L,"50580-458"),"50580-496-60":label(L,"50580-496"),"50580-496-98":label(L,"50580-496")},
  afterRemovingEvidence:{"50580-458-11":label(L,"50580-458"),"50580-458-50":label(L,"50580-458"),"50580-496-60":label(U),"50580-496-98":label(L,"50580-496")}
 },
 finance:{baseline:{"fictional-gross-exposure":label(T,"2000000 USD")},afterRemovingEvidence:{"fictional-gross-exposure":label(U)}},
 payer:{
  baseline:{"reported-allowance":label("reported_example_value","2000 SAR"),"remaining-balance":label(U),"separate-claim-gap":label("reported_example_difference","10 USD")},
  afterRemovingEvidence:{"reported-allowance":label(U),"remaining-balance":label(U),"separate-claim-gap":label("reported_example_difference","10 USD")}
 },
 utility:{
  baseline:{"combined-pv-net-summer":label("reported_estimate","211045.5 MW"),"combined-pv-generator-count":label(U),"utility-pv-quantity-difference":label("reported_quantity_difference","937.8 MW"),"published-pv-rounding-residual":label("reported_rounding_residual","0.1 MW"),"fictional-name-identity":label(U)},
  afterRemovingEvidence:{"combined-pv-net-summer":label(U),"combined-pv-generator-count":label(U),"utility-pv-quantity-difference":label("reported_quantity_difference","937.8 MW"),"published-pv-rounding-residual":label(U),"fictional-name-identity":label(U)}
 },
 ocean:{
  baseline:{"46041@2026-12-24T04:30:00Z":label("reported_value_with_replayed_unit","11.8 °C"),"46027@2026-12-24T04:30:00Z":label(U)},
  afterRemovingEvidence:{"46041@2026-12-24T04:30:00Z":label(U),"46027@2026-12-24T04:30:00Z":label(U)}
 }
};
const tail=x=>x.split(/[\/#]/).at(-1);
function identify(row){return row.question??row.packageNdc??tail(row.assembly??row.store??row.weld??row.room);}
function value(row){
 if(row.lot!==undefined)return tail(row.lot);
 if(row.recordId!==undefined)return row.recordId;
 if(row.temperaturePoint!==undefined)return tail(row.temperaturePoint);
 if(row.listing!==undefined)return row.listing.productNdc;
 if(row.amount!==undefined)return row.amount+" "+row.currency;
 if(row.value!==undefined)return row.value+" "+row.unit;
 if(row.temperatureC!==undefined)return row.temperatureC+" °C";
}
function hasWitness(row){
 if(row.proof?.derivations?.length>0)return true;
 // Multi-input totals retain all supporting proof records. Finance records
 // have a nested proof for the corresponding reviewed source/position.
 if(Array.isArray(row.proofs)&&row.proofs.length>0)
  return row.proofs.every(p=>p.derivations?.length>0||p.proof?.derivations?.length>0);
 return false;
}
export async function runIndustryRegression(){
 assert.deepEqual(Object.keys(expected).sort(),[...EXAMPLES].sort());
 const cases=[];
 for(const domain of EXAMPLES){
   const report=await runExample(domain);
   assert.equal(report.authorization,"not_authorized");
   assert(report.lineage.exactReplayVerified&&report.lineage.tamperedReplayRejected&&report.lineage.changedGraphReplayRejected&&report.lineage.directProofsVerified);
   for(const state of ["baseline","afterRemovingEvidence"]){
     const gate=report.domainProofGate?.[state],observed={};
     assert(gate?.exactReplayVerified&&gate.directProofRowsVerified);assert.equal(gate.authorization,"not_authorized");
     for(const row of gate.rows){
       const id=identify(row);assert(id&&!Object.hasOwn(observed,id));
       const v=value(row);
       if(row.status===U){
         assert.equal(v,undefined);
         // A building may retain a verified *partial topology* even when
         // its requested point is unknown; it never supplies a point/value.
         if(row.proof)assert(domain==="smart-buildings-field-service"&&row.topologyStatus==="recorded_path_supported");
         assert(!row.proofs?.length);
       }else assert(hasWitness(row),domain+" missing proof for "+id);
       observed[id]=label(row.status,v);
     }
     assert.deepEqual(observed,expected[domain][state],domain+" "+state+" changed reviewed outcome");
     for(const [id,outcome] of Object.entries(observed))cases.push({domain,state,id,...outcome,matched:true});
   }
 }
 return {format:"t2k.industry-evidence-regression.v1",engine:ENGINE,scope:"Manually labeled deterministic offline example outcomes, not accuracy on representative data, generalization, source truth, LLM or performance comparison, or action authorization.",domains:EXAMPLES.length,tested:cases.length,matched:cases.filter(c=>c.matched).length,explicitUnknowns:cases.filter(c=>c.status===U).length,cases};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(await runIndustryRegression(),null,2));
