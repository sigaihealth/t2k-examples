import test from "node:test";
import assert from "node:assert/strict";
import {EXAMPLES,runExample} from "./run.mjs";
for(const name of EXAMPLES) test(name+" — actual Core lineage, SPARQL, SHACL, tamper & removal",async()=>{
  const report=await runExample(name);
  assert.equal(report.engine,"@t2kai/core@0.10.0");
  assert.equal(report.authorization,"not_authorized");
  assert(report.lineage.exactReplayVerified && report.lineage.tamperedReplayRejected && report.lineage.changedGraphReplayRejected);
  assert(report.lineage.directProofsVerified && report.lineage.lostCount>0);
});
