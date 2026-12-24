import test from "node:test";
import assert from "node:assert/strict";
import {runEvidenceBenchmark} from "./evidence-gate-benchmark.mjs";
test("two unrelated domains, 14 explicitly labeled review outcomes and deterministic replay",async()=>{
  const report=await runEvidenceBenchmark();
  assert.equal(report.tested,14);
  assert.equal(report.matched,14);
  assert.equal(report.explicitUnknowns,6);
  assert.deepEqual(report,await runEvidenceBenchmark());
});
