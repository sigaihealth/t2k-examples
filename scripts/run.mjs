// Apache-2.0. All computations run offline against local, explicitly scoped fixtures.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { Parser, Store as N3Store, Writer } from "n3";
import SHACLValidator from "rdf-validate-shacl";
import oxigraph from "oxigraph";
import {
  deriveOwlLineage, verifyOwlLineage, compareOwlLineage, owlTriple
} from "@t2kai/core/owl-lineage";
import { compileOwlProofs, verifyOwlProofs } from "@t2kai/core/owl-proofs";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
export const EXAMPLES=Object.freeze(["automotive","retail-cpg","industrial-manufacturing",
  "smart-buildings-field-service","pharma","finance","payer","utility","ocean"]);
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const equal=(a,b)=>a.s===b.s&&a.p===b.p&&a.o===b.o;
const sortRows=rows=>rows.map(row=>Object.fromEntries(Object.entries(row).sort(([a],[b])=>a.localeCompare(b))))
  .sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
const parse=(text,scope)=>new Parser({format:"text/turtle",blankNodePrefix:scope+"_"}).parse(text);

function validateFile(file) {
  assert(typeof file==="string" && /^[a-zA-Z0-9_.-]+$/.test(file) && file!=="."&&file!=="..","Expected a local named artifact");
  return file;
}
function storeFor(quads) {
  const nq=new Writer({format:"N-Quads"}).quadsToString(quads);
  return new oxigraph.Store(oxigraph.parse(nq,{format:"application/n-quads"}));
}
function queryRows(store,text) {
  const result=JSON.parse(store.query(text,{results_format:"json"}));
  assert(Array.isArray(result.results?.bindings),"Expected an explicit SELECT query");
  return sortRows(result.results.bindings.map(row=>Object.fromEntries(Object.entries(row).map(([key,v])=>[key,v.value]))));
}
async function checkShapes(quads,shapeQuads) {
  const validator=new SHACLValidator(new N3Store(shapeQuads));
  const report=await validator.validate(validator.factory.dataset(quads.map(q=>validator.factory.fromQuad(q))));
  return {conforms:report.conforms, violations:report.results.map(r=>({
    focus:r.focusNode?.value, path:r.path?.value, component:r.sourceConstraintComponent?.value,
    messages:(r.message||[]).map?.(m=>m.value)||[]
  }))};
}
export async function runExample(slug) {
  assert(EXAMPLES.includes(slug),"Unknown example; choose "+EXAMPLES.join(", "));
  const dir=path.join(root,"examples",slug);
  const read=name=>fs.readFile(path.join(dir,validateFile(name)), "utf8");
  const manifestText=await read("example.json");
  const m=JSON.parse(manifestText);
  assert(typeof m.title==="string" && Array.isArray(m.queries) && m.queries.length>0);
  assert(typeof m.expectedConforms==="boolean");
  const texts=await Promise.all([read(m.data),read(m.ontology),read(m.shapes)]);
  const [data,ontology,shapes]=texts.map((s,i)=>parse(s,["data","ontology","shape"][i]));
  const evidence=[...data,...ontology];
  // Validate asserted domain data, not the additional OWL closure.
  const shapesBefore=await checkShapes(data,shapes);
  assert.equal(shapesBefore.conforms,m.expectedConforms,"Unexpected shape status; missingness must be explicit");
  if(m.expectedViolationCount!==undefined) assert.equal(shapesBefore.violations.length,m.expectedViolationCount);
  const baselineStore=storeFor(data);
  const inputs=[];
  for(const q of m.queries){
    assert(Array.isArray(q.expected), "Query requires an explicit expected row set");
    const query=await read(q.file);
    const rows=queryRows(baselineStore,query);
    assert.deepEqual(rows,sortRows(q.expected),q.file+" changed from its expected baseline");
    inputs.push({q,query,rows});
  }
  // The proof must not be an asserted statement, nor a disconnected demo graph.
  const target=m.proof?.target, remove=m.proof?.remove;
  for(const triple of [target,remove]) for(const k of ["s","p","o"]) assert.equal(typeof triple?.[k],"string");
  assert.equal(evidence.filter(q=>equal(owlTriple(q),target)).length,0,"Target already asserted");
  assert.equal(data.filter(q=>equal(owlTriple(q),remove)).length,1,"Removal must target exactly one asserted evidence statement");
  const before=deriveOwlLineage(evidence);
  assert(verifyOwlLineage(evidence,before),"Core exact lineage replay failed");
  const conclusion=before.facts.find(f=>equal(f,target));
  assert(conclusion && !conclusion.asserted && conclusion.derivations.length>0,"No genuine inferred target in Core report");
  const forged=structuredClone(before);
  const forgedFact=forged.facts.find(f=>equal(f,target));
  forgedFact.derivations[0].depth+=100;
  assert.equal(verifyOwlLineage(evidence,forged),false,"Core unexpectedly accepted tampered derivation");
  // Independent direct proof query, separate from closure computation. These
  // bounded proof rows demonstrate soundness only, not complete OWL reasoning.
  const compiled=compileOwlProofs(evidence);
  const direct=queryRows(storeFor(evidence),compiled.query);
  assert(direct.length<=2000,"Core bounded proof query truncated");
  assert(verifyOwlProofs(evidence,direct),"Core rejected SPARQL proof rows");
  // Hypothetical removal in a fresh local array. The original graph is immutable.
  const editedData=data.filter(q=>!equal(owlTriple(q),remove));
  const edited=[...editedData,...ontology];
  const after=deriveOwlLineage(edited);
  assert(verifyOwlLineage(edited,after),"Counterfactual Core lineage failed replay");
  assert(!verifyOwlLineage(edited,before),"Old replay must not pass against changed source");
  const impact=compareOwlLineage(before,after);
  assert(impact.lost.some(f=>equal(f,target)),"Removal did not lose the selected conclusion");
  assert(!after.facts.some(f=>equal(f,target)),"Target unexpectedly remains supported");
  const shapesAfter=await checkShapes(editedData,shapes);
  if(m.expectedAfterConforms!==undefined) assert.equal(shapesAfter.conforms,m.expectedAfterConforms);
  if(m.expectedAfterViolationCount!==undefined) assert.equal(shapesAfter.violations.length,m.expectedAfterViolationCount);
  const editedStore=storeFor(editedData);
  const queries=inputs.map(({q,query,rows})=>{
    const afterRows=queryRows(editedStore,query);
    if(q.expectedAfter!==undefined) assert.deepEqual(afterRows,sortRows(q.expectedAfter),q.file+" counterexample changed");
    return {file:q.file,baseline:rows,afterRemovingEvidence:afterRows};
  });
  assert.deepEqual(await Promise.all([read(m.data),read(m.ontology),read(m.shapes)]),texts,"Source files unexpectedly changed");
  return {
    example:slug,title:m.title,engine:"@t2kai/core@0.10.0",
    authorization:"not_authorized",scope:"offline example only; no consequential action",
    sourceSha256:{data:digest(texts[0]),ontology:digest(texts[1]),shapes:digest(texts[2]),manifest:digest(manifestText)},
    assertedDataTriples:data.length,localOntologyTriples:ontology.length,
    shapesBefore,shapesAfter,queries,
    lineage:{inferredConclusion:conclusion,assertedBefore:before.facts.filter(f=>f.asserted).length,
      derivedBefore:before.facts.filter(f=>!f.asserted).length,
      removedEvidence:remove,lostConclusion:impact.lost.find(f=>equal(f,target)),
      lostCount:impact.lost.length,gainedCount:impact.gained.length,
      exactReplayVerified:true,tamperedReplayRejected:true,changedGraphReplayRejected:true,
      boundedDirectProofCount:direct.length,directProofsVerified:true}
  };
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const slug=process.argv[2];
  if(!slug || process.argv.length!==3) {
    console.error("Usage: npm run example -- <"+EXAMPLES.join("|")+">");process.exitCode=2;
  } else {
    try { console.log(JSON.stringify(await runExample(slug),null,2)); }
    catch(err){console.error(err);process.exitCode=1;}
  }
}
