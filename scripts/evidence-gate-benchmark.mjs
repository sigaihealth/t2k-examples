// Apache-2.0: bounded, deterministic cross-domain regression, no LLM or network.
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import path from "node:path";
import {ENGINE} from "./core-release.mjs";
import {runExample} from "./run.mjs";

const expected={
  automotive:{
    baseline:{"ASSEMBLY-100":"review_candidate","ASSEMBLY-200":"review_candidate","ASSEMBLY-300":"unknown","ASSEMBLY-400":"scoped_recorded_nonmatch"},
    afterRemovingEvidence:{"ASSEMBLY-100":"review_candidate","ASSEMBLY-200":"unknown","ASSEMBLY-300":"unknown","ASSEMBLY-400":"scoped_recorded_nonmatch"}
  },
  payer:{
    baseline:{"reported-allowance":"reported_example_value","remaining-balance":"unknown","separate-claim-gap":"reported_example_difference"},
    afterRemovingEvidence:{"reported-allowance":"unknown","remaining-balance":"unknown","separate-claim-gap":"reported_example_difference"}
  }
};
export async function runEvidenceBenchmark(){
  const cases=[];
  for(const domain of Object.keys(expected)){
    const report=await runExample(domain);
    assert(report.lineage.exactReplayVerified&&report.lineage.tamperedReplayRejected&&report.lineage.changedGraphReplayRejected);
    for(const snapshot of ["baseline","afterRemovingEvidence"]){
      const gate=report.domainProofGate[snapshot],observed={};
      assert.equal(gate.authorization,"not_authorized");
      for(const row of gate.rows){
        const key=row.assembly?.split("/").at(-1)??row.question;
        assert.equal(typeof key,"string"); assert(!Object.hasOwn(observed,key));
        observed[key]=row.status;
        // Abstention has no value or proof; a positive report must include a
        // replayed proof, not claim the underlying source is true or complete.
        if(row.status==="unknown") assert(!row.proof&&row.amount===undefined&&row.lot===undefined);
        else assert(row.proof?.derivations?.length>0);
      }
      assert.deepEqual(observed,expected[domain][snapshot],"Reviewed evidence gate outcome drift");
      for(const [id,status] of Object.entries(observed))cases.push({domain,snapshot,id,status,expected:expected[domain][snapshot][id],matched:true});
    }
  }
  return {format:"t2k.evidence-gate-benchmark.v1",scope:"14 deliberately selected offline fixture outcomes across automotive and historical FHIR informative examples; no generalization, source truth, authorization, NLP, latency or model comparison claims.",engine:ENGINE,
    tested:cases.length,matched:cases.filter(c=>c.matched).length,explicitUnknowns:cases.filter(c=>c.status==="unknown").length,cases};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  console.log(JSON.stringify(await runEvidenceBenchmark(),null,2));
}
