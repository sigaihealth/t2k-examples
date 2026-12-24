import assert from "node:assert/strict";
import test from "node:test";
import {runIndustryRegression} from "./industry-evidence-regression.mjs";
test("all nine industry proof gates replay the exact reviewed outcomes and abstain when their premise is missing",async()=>{
 const r=await runIndustryRegression();
 assert.equal(r.domains,9);assert.equal(r.tested,62);assert.equal(r.matched,62);assert.equal(r.explicitUnknowns,31);
 for(const domain of new Set(r.cases.map(x=>x.domain))){
  const rows=r.cases.filter(x=>x.domain===domain);
  assert(rows.some(x=>x.state==="baseline"&&x.status!=="unknown"&&rows.some(y=>y.id===x.id&&y.state==="afterRemovingEvidence"&&y.status==="unknown")),domain+" must demonstrate evidence-sensitive abstention");
 }
});
