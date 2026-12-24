// Apache-2.0. All computations run offline against local, explicitly scoped fixtures.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { Store as N3Store, Writer } from "n3";
import SHACLValidator from "rdf-validate-shacl";
import oxigraph from "oxigraph";
import {
  deriveOwlLineage, verifyOwlLineage, compareOwlLineage, owlTriple
} from "@t2kai/core/owl-lineage";
import { compileOwlProofs, verifyOwlProofs } from "@t2kai/core/owl-proofs";
import {checkSourceProjection} from "./source-projection.mjs";
import {exactNumeric} from "./exact-numeric.mjs";
import {parseFlags,summarizeIndustry,formatCliError} from "./cli.mjs";
import {parseScoped,sortRows,compareStrings,canonicalBindings,lexicalBindings,typedQueryRows} from "./query-bindings.mjs";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
export const EXAMPLES=Object.freeze(["automotive","retail-cpg","industrial-manufacturing",
  "smart-buildings-field-service","pharma","finance","payer","utility","ocean"]);
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const equal=(a,b)=>a.s===b.s&&a.p===b.p&&a.o===b.o;
const parse=parseScoped;

function validateFile(file) {
  assert(typeof file==="string" && /^[a-zA-Z0-9_.-]+$/.test(file) && file!=="."&&file!=="..","Expected a local named artifact");
  return file;
}
// The lock is a release fixture pin, not a signature or external source authenticity check.
export async function verifySnapshotInputs(pins,read) {
  assert(pins&&typeof pins==="object"&&!Array.isArray(pins),"Missing released snapshot input pins");
  const names=Object.keys(pins);
  assert(names.length>0&&names.includes("example.json"),"Snapshot pin must include manifest");
  const contents=new Map();
  for (const name of names) {
    validateFile(name);
    assert(/^[a-f0-9]{64}$/.test(pins[name]),"Invalid snapshot hash");
    const bytes=await read(name);
    assert.equal(digest(bytes),pins[name],"Released snapshot input changed: "+name);
    let text;try{text=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes);}
    catch{throw new Error("Released snapshot input is not valid UTF-8: "+name);}
    contents.set(name,text);
  }
  return contents;
}
async function coreIdentity() {
  const require=createRequire(import.meta.url);
  const pkgPath=require.resolve("@t2kai/core/package.json");
  const meta=JSON.parse(await fs.readFile(pkgPath,"utf8"));
  assert.equal(meta.version,"0.10.0","Unexpected installed Core version");
  const build=meta.t2kReasoningBuild;
  assert.equal(build?.buildHash,"47d57331001f0bd8419f0d4da5b162513f7faf2bf46d3c5880db9d20385f403a","Unexpected installed Core build");
  assert.equal(build.format,"t2k.reasoning-build.v1");
  const canonical=value=>JSON.stringify(value,(_key,item)=>item&&typeof item==="object"&&!Array.isArray(item)
    ?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
  const packageRoot=path.dirname(pkgPath),actual={};
  async function visit(directory) {
    assert(!(await fs.lstat(directory)).isSymbolicLink(),"Core executable symlink unsupported");
    for(const entry of await fs.readdir(directory,{withFileTypes:true})) {
      const full=path.join(directory,entry.name);
      assert(!entry.isSymbolicLink(),"Core executable symlink unsupported");
      if(entry.isDirectory()) await visit(full);
      else if(/\.(js|json)$/.test(entry.name)) actual[path.relative(packageRoot,full).split(path.sep).join("/")]=digest(await fs.readFile(full));
    }
  }
  await visit(path.join(packageRoot,"dist"));
  assert.equal(Object.keys(actual).length,25,"Unexpected Core build inventory");
  assert.equal(canonical(actual),canonical(build.files),"Installed Core executable bytes differ from inventory");
  assert.equal(digest(canonical({files:actual,exports:meta.exports,dependencies:meta.dependencies??{}})),build.buildHash,"Installed Core build manifest mismatch");
  return {engine:"@t2kai/core@"+meta.version,buildHash:build.buildHash};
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
export async function checkShapes(quads,shapeQuads) {
  const validator=new SHACLValidator(new N3Store(shapeQuads));
  const report=await validator.validate(validator.factory.dataset(quads.map(q=>validator.factory.fromQuad(q))));
  return {conforms:report.conforms, violations:sortRows(report.results.map(r=>({
    focus:r.focusNode?.value, path:r.path?.value, component:r.sourceConstraintComponent?.value,
    messages:(r.message||[]).map(m=>m.value).sort(compareStrings)
  })))};
}
// The automotive question has a concrete, bounded proof-backed review
// classification. Unlike diagnostic SELECT rows, the gate consumes Core's
// verified, inferred property-chain conclusions. No conclusion means unknown.
export async function automotiveProofGate(data,ontology,shapes,report) {
  const ns="https://t2k.ai/examples/automotive/";
  const type="http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
  const all=[...data,...ontology];
  assert(verifyOwlLineage(all,report),"Automotive Core proof gate rejected altered report");
  const direct=queryRows(storeFor(all),compileOwlProofs(all).query);
  assert(direct.length>0&&direct.length<=2000&&verifyOwlProofs(all,direct),"Automotive direct proof checks failed");
  const conformance=await checkShapes(data,shapes);
  const assemblies=[...new Set(data.filter(q=>q.predicate.value===type&&q.object.value===ns+"Assembly").map(q=>q.subject.value))].sort(compareStrings);
  assert(assemblies.length>0,"No scoped assemblies to review");
  const rows=assemblies.map(assembly=>{
    const matches=report.facts.filter(f=>f.s===assembly&&f.p===ns+"containsPartFromLot"&&!f.asserted&&f.derivations.some(d=>d.rule==="propertyChain"));
    const gap=conformance.violations.some(v=>v.focus===assembly);
    if(gap||matches.length!==1) return {assembly,status:"unknown",reason:gap?"local_shape_gap":"no_unique_inferred_lot"};
    const match=matches[0];
    assert(direct.some(row=>equal(row,match)),"Automotive candidate missing independently checked direct proof");
    return {assembly,status:match.o===ns+"LOT-A"?"review_candidate":"scoped_recorded_nonmatch",lot:match.o,
      proof:{conclusion:{s:match.s,p:match.p,o:match.o},derivations:match.derivations}};
  });
  return {status:"review_only",flaggedLot:ns+"LOT-A",authorization:"not_authorized",
    scope:"Synthetic single-path assembly fixture only; no safety or recall clearance, source completeness, or production action.",
    exactReplayVerified:true,directProofRowsVerified:true,localShapeConforms:conformance.conforms,rows};
}

// The manufacturing SELECT deliberately shows raw inspection labels. This
// separate typed, evidence-gated view resolves IDs and withholds duplicates.
export async function manufacturingProofGate(data,ontology,shapes,report) {
  const ns="https://example.org/t2k/story/manufacturing/";
  const type="http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
  const xsd="http://www.w3.org/2001/XMLSchema#";
  const asOf="2026-12-01T12:00:00Z";
  const all=[...data,...ontology];
  assert(verifyOwlLineage(all,report),"Manufacturing Core proof gate rejected altered report");
  const direct=queryRows(storeFor(all),compileOwlProofs(all).query);
  assert(direct.length>0&&direct.length<=2000&&verifyOwlProofs(all,direct),"Manufacturing direct proof checks failed");
  const conformance=await checkShapes(data,shapes);
  const values=(subject,predicate)=>data.filter(q=>q.subject.value===subject&&q.predicate.value===predicate).map(q=>q.object);
  const one=(s,p)=>{const v=values(s,ns+p);return v.length===1?v[0]:undefined;};
  const named=t=>t?.termType==="NamedNode";
  const string=t=>t?.termType==="Literal"&&t.datatype.value===xsd+"string"&&!!t.value.trim();
  const typed=(s,c)=>values(s,type).some(t=>named(t)&&t.value===ns+c);
  const operations=[...new Set(data.filter(q=>q.predicate.value===type&&q.object.value===ns+"WeldOperation").map(q=>q.subject.value))].sort(compareStrings);
  const ids=new Map();
  for(const q of data.filter(q=>q.predicate.value===ns+"recordId")) ids.set(q.object.value,(ids.get(q.object.value)||0)+1);
  const rows=operations.map(weld=>{
    const unknown=reason=>({weld,status:"unknown",reason});
    const machine=one(weld,"onMachine"), evidence=one(weld,"inspection");
    if(!named(machine)||!typed(machine.value,"Machine")||!named(evidence)||!typed(evidence.value,"InspectionEvidence")) return unknown("missing_operation_or_inspection_link");
    const e=evidence.value, back=one(e,"forOperation");
    if(!named(back)||back.value!==weld) return unknown("unmatched_operation");
    const id=one(e,"recordId"), owner=one(e,"sourceOwner"), anchor=one(e,"sourceAnchor"), outcome=one(e,"disposition"), observed=one(e,"observedAt");
    if(![id,owner,anchor,outcome].every(string)||!["pass","fail"].includes(outcome.value)) return unknown("missing_or_conflicting_fields");
    if(ids.get(id.value)!==1) return unknown("duplicate_record_id");
    const date=observed?.termType==="Literal"&&observed.datatype.value===xsd+"dateTime"?observed.value:"";
    const stamp=Date.parse(date);
    if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(date)||!Number.isFinite(stamp)||new Date(stamp).toISOString().replace(".000Z","Z")!==date||stamp>Date.parse(asOf)) return unknown("invalid_or_future_observation");
    if(conformance.violations.some(v=>v.focus===weld||v.focus===e)) return unknown("local_shape_gap");
    const matches=report.facts.filter(f=>f.s===e&&f.p===ns+"inspectedMachine"&&!f.asserted&&f.derivations.some(d=>d.rule==="propertyChain"));
    if(matches.length!==1||matches[0].o!==machine.value) return unknown("no_unique_machine_proof");
    const match=matches[0];
    assert(direct.some(row=>equal(row,match)),"Manufacturing evidence missing independently checked direct proof");
    return {weld,status:outcome.value+"-record-supplied",recordId:id.value,sourceOwner:owner.value,sourceAnchor:anchor.value,observedAt:date,
      evidence:e,proof:{conclusion:{s:match.s,p:match.p,o:match.o},derivations:match.derivations}};
  });
  return {status:"review_only",asOf,authorization:"not_authorized",
    scope:"Synthetic supplied inspection labels only; no weld-condition prediction, safety clearance or production release.",
    exactReplayVerified:true,directProofRowsVerified:true,localShapeConforms:conformance.conforms,rows};
}

// A monetary allowance is not a balance. Use the replayed inverse
// provenance fact, independently witnessed by Core's bounded proof query,
// before reporting a value from either explicitly separate FHIR example.
// Local conformance/provenance is not source authentication or coverage advice.
export async function payerProofGate(data,ontology,shapes,report) {
  const ns="https://example.org/t2k/healthcare-story/";
  const xsd="http://www.w3.org/2001/XMLSchema#";
  const prov="http://www.w3.org/ns/prov#wasDerivedFrom";
  const allowance=ns+"E2501-F3", claim=ns+"R3500";
  const allowanceSource="https://hl7.org/fhir/R5/coverageeligibilityresponse-example-benefits.json.html";
  const claimSource="https://hl7.org/fhir/R5/claimresponse-example.json.html";
  const all=[...data,...ontology];
  assert(verifyOwlLineage(all,report),"Payer Core proof gate rejected altered report");
  const direct=queryRows(storeFor(all),compileOwlProofs(all).query);
  assert(direct.length>0&&direct.length<=2000&&verifyOwlProofs(all,direct),"Payer direct proof checks failed");
  const conformance=await checkShapes(data,shapes);
  const values=(subject,predicate)=>data.filter(q=>q.subject.value===subject&&q.predicate.value===predicate).map(q=>q.object);
  const one=(s,p)=>{const v=values(s,p);return v.length===1?v[0]:undefined;};
  const literal=(s,p,datatype)=>{const t=one(s,ns+p);return t?.termType==="Literal"&&t.datatype.value===xsd+datatype?t.value:undefined;};
  const money=(s,p)=>{const x=literal(s,p,"decimal");if(x===undefined)return;try{const normalized=exactNumeric(x,xsd+"decimal");if(!normalized.startsWith("-")&&normalized.length<=24)return normalized;}catch{}};
  const currency=s=>{const c=literal(s,"currency","string");return /^[A-Z]{3}$/.test(c??"")?c:undefined;};
  function provenance(subject,source){
    const edge=one(subject,prov);
    if(edge?.termType!=="NamedNode"||edge.value!==source||conformance.violations.some(v=>v.focus===subject))return;
    const match=report.facts.find(f=>f.s===source&&f.p===ns+"isSourceOfMappedObservation"&&f.o===subject&&!f.asserted&&f.derivations.some(d=>d.rule==="inverse"));
    if(!match||!direct.some(row=>equal(row,match)))return;
    return {conclusion:{s:match.s,p:match.p,o:match.o},derivations:match.derivations};
  }
  // Exact decimal subtraction without converting amounts to IEEE754.
  function subtract(a,b){
    const [aw,af=""]=a.split("."),[bw,bf=""]=b.split(".");
    const scale=Math.max(af.length,bf.length);
    const av=BigInt(aw+af.padEnd(scale,"0")),bv=BigInt(bw+bf.padEnd(scale,"0"));
    const difference=av-bv,sign=difference<0n?"-":"",digits=(difference<0n?-difference:difference).toString().padStart(scale+1,"0");
    return exactNumeric(sign+(scale?digits.slice(0,-scale)+"."+digits.slice(-scale):digits),xsd+"decimal");
  }
  const unknown=(question,reason)=>({question,status:"unknown",reason});
  const ap=provenance(allowance,allowanceSource),cp=provenance(claim,claimSource);
  const amount=money(allowance,"allowedAmount"),ac=currency(allowance);
  const allowanceScope=literal(allowance,"categoryCode","string")==="F3"&&literal(allowance,"network","string")==="in"&&literal(allowance,"unit","string")==="individual"&&literal(allowance,"term","string")==="annual";
  const anchor=literal(allowance,"sourcePath","string");
  const hasUsage=values(allowance,ns+"usedAmount").length!==0||values(allowance,ns+"historyComplete").length!==0||values(allowance,ns+"benefitPeriodVerified").length!==0;
  const reported=ap&&amount!==undefined&&ac&&allowanceScope&&anchor
    ?{question:"reported-allowance",status:"reported_example_value",amount,currency:ac,source:allowanceSource,sourcePath:anchor,proof:ap}
    :unknown("reported-allowance","missing_or_unverified_provenance_or_fields");
  // The reviewed public example does NOT contain usedMoney or benefit period.
  // A local assertion is not independent usage evidence. No remaining monetary
  // amount is calculated or borrowed from the unrelated claim example.
  const remaining=unknown("remaining-balance",hasUsage?"additional_local_usage_not_independently_sourced":"usage_and_verified_benefit_period_not_supplied");
  const paid=money(claim,"paymentAmount"),benefit=money(claim,"totalBenefitAmount"),cc=currency(claim);
  const claimAnchor=literal(claim,"sourcePath","string");
  const gap=cp&&paid!==undefined&&benefit!==undefined&&cc&&claimAnchor
    ?{question:"separate-claim-gap",status:"reported_example_difference",amount:subtract(paid,benefit),currency:cc,source:claimSource,sourcePath:claimAnchor,proof:cp,calculation:{payment:paid,reportedBenefit:benefit,operation:"payment minus reported benefit"}}
    :unknown("separate-claim-gap","missing_or_unverified_provenance_or_fields");
  return {status:"review_only",authorization:"not_authorized",scope:"Separate historical FHIR informative examples, not member coverage, eligibility, clinical guidance, claim adjudication or source completeness.",
    exactReplayVerified:true,directProofRowsVerified:true,localShapeConforms:conformance.conforms,rows:[reported,remaining,gap]};
}

export async function runExample(slug) {
  assert(EXAMPLES.includes(slug),"Unknown example; choose "+EXAMPLES.join(", "));
  const dir=path.join(root,"examples",slug);
  const readBytes=name=>fs.readFile(path.join(dir,validateFile(name)));
  const core=await coreIdentity();
  const lock=JSON.parse(await fs.readFile(path.join(root,"snapshot-lock.json"),"utf8"));
  assert.equal(lock.format,"t2k.example-snapshot.v1");
  const pins=lock.examples[slug];
  assert(pins&&typeof pins==="object","Missing reviewed example snapshot");
  const diskInputs=(await fs.readdir(dir,{withFileTypes:true})).filter(e=>/\.(json|ttl|rq)$/.test(e.name));
  assert(diskInputs.every(e=>e.isFile()&&!e.isSymbolicLink()),"Snapshot inputs must be ordinary files");
  assert.deepEqual(diskInputs.map(e=>e.name).sort(),Object.keys(pins).sort(),"Snapshot pin inventory differs from example input files");
  const verified=await verifySnapshotInputs(pins,readBytes);
  const read=async name=>{
    validateFile(name);
    assert(verified.has(name),"Artifact missing released snapshot pin: "+name);
    return verified.get(name);
  };
  const manifestText=await read("example.json");
  const m=JSON.parse(manifestText);
  const expectedBindings=JSON.parse(await read("query-bindings.json"));
  assert(expectedBindings&&typeof expectedBindings==="object"&&!Array.isArray(expectedBindings),"Expected reviewed RDF binding labels");
  assert(typeof m.title==="string" && Array.isArray(m.queries) && m.queries.length>0);
  assert(typeof m.expectedConforms==="boolean");
  assert.deepEqual(Object.keys(expectedBindings).sort(compareStrings),m.queries.map(q=>q.file).sort(compareStrings),"Typed binding inventory must exactly match query files");
  const texts=await Promise.all([read(m.data),read(m.ontology),read(m.shapes)]);
  const [data,ontology,shapes]=texts.map((s,i)=>parse(s,["data","ontology","shape"][i]));
  const evidence=[...data,...ontology];
  const sourceProjection=checkSourceProjection(slug,data,verified);
  // Validate asserted domain data, not the additional OWL closure.
  const shapesBefore=await checkShapes(data,shapes);
  assert.equal(shapesBefore.conforms,m.expectedConforms,"Unexpected shape status; missingness must be explicit");
  if(m.expectedViolationCount!==undefined) assert.equal(shapesBefore.violations.length,m.expectedViolationCount);
  const baselineStore=storeFor(data);
  const inputs=[];
  for(const q of m.queries){
    assert(Array.isArray(q.expected), "Query requires an explicit expected row set");
    const query=await read(q.file);
    const typed=expectedBindings[q.file];
    assert(typed&&typeof typed==="object"&&!Array.isArray(typed),"Typed labels required for "+q.file);
    assert.deepEqual(Object.keys(typed).sort(compareStrings),["expected","expectedAfter"],"Typed labels must cover both snapshots");
    const wanted=canonicalBindings(typed.expected),wantedAfter=canonicalBindings(typed.expectedAfter);
    assert.deepEqual(lexicalBindings(wanted),sortRows(q.expected),q.file+" typed baseline labels mismatch display labels");
    assert.deepEqual(lexicalBindings(wantedAfter),sortRows(q.expectedAfter),q.file+" typed edit labels mismatch display labels");
    const {rows,bindings}=typedQueryRows(baselineStore,query);
    assert.deepEqual(rows,sortRows(q.expected),q.file+" changed from its expected baseline");
    assert.deepEqual(bindings,wanted,q.file+" RDF binding type/datatype/language changed");
    inputs.push({q,query,rows,bindings,wantedAfter});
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
  assert(direct.length>0 && direct.length<=2000,"Core bounded proof query empty or truncated");
  assert(direct.some(row=>equal(row,target)),"Core direct proof query did not independently witness selected target");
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
  const queries=inputs.map(({q,query,rows,bindings,wantedAfter})=>{
    const {rows:afterRows,bindings:afterBindings}=typedQueryRows(editedStore,query);
    assert.deepEqual(afterRows,sortRows(q.expectedAfter),q.file+" counterexample changed");
    assert.deepEqual(afterBindings,wantedAfter,q.file+" counterexample RDF binding type/datatype/language changed");
    return {file:q.file,querySha256:pins[q.file],baseline:rows,baselineBindings:bindings,
      afterRemovingEvidence:afterRows,afterRemovingEvidenceBindings:afterBindings};
  });
  const domainProofGate=slug==="automotive"?{
    baseline:await automotiveProofGate(data,ontology,shapes,before),
    afterRemovingEvidence:await automotiveProofGate(editedData,ontology,shapes,after)
  }:slug==="industrial-manufacturing"?{
    baseline:await manufacturingProofGate(data,ontology,shapes,before),
    afterRemovingEvidence:await manufacturingProofGate(editedData,ontology,shapes,after)
  }:slug==="payer"?{
    baseline:await payerProofGate(data,ontology,shapes,before),
    afterRemovingEvidence:await payerProofGate(editedData,ontology,shapes,after)
  }:undefined;
  await verifySnapshotInputs(pins,readBytes);
  return {
    example:slug,title:m.title,engine:core.engine,coreBuildHash:core.buildHash,
    authorization:"not_authorized",scope:"offline example only; no consequential action",
    sourceIntegrity:{status:"matches_reviewed_local_snapshot",projection:sourceProjection,notSignature:true,externalAuthenticityVerified:false,sourceProjectionCompletenessVerified:false},
    queryInterpretation:"Diagnostic SPARQL rows over asserted data, with exact URI/literal datatype/language bindings (unbound fields omitted) and query byte hashes, distinct from Core inferred facts and SHACL conformance; no validated or authorized business answer is asserted.",
    sourceSha256:{data:digest(texts[0]),ontology:digest(texts[1]),shapes:digest(texts[2]),manifest:digest(manifestText),queryBindings:pins["query-bindings.json"]},
    reviewedSnapshotHashes:pins,
    assertedDataTriples:data.length,localOntologyTriples:ontology.length,
    shapesBefore,shapesAfter,queries,
    ...(domainProofGate?{domainProofGate}:{}),
    lineage:{inferredConclusion:conclusion,assertedBefore:before.facts.filter(f=>f.asserted).length,
      derivedBefore:before.facts.filter(f=>!f.asserted).length,
      removedEvidence:remove,lostConclusion:impact.lost.find(f=>equal(f,target)),
      lostCount:impact.lost.length,gainedCount:impact.gained.length,
      exactReplayVerified:true,tamperedReplayRejected:true,changedGraphReplayRejected:true,
      boundedDirectProofCount:direct.length,directProofsVerified:true,directTargetWitnessed:true}
  };
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  let options;
  try{
    options=parseFlags(process.argv.slice(2),{allowPositionals:1});
    if(!EXAMPLES.includes(options.positional[0]))throw Error("Unknown or missing example; choose "+EXAMPLES.join(", "));
  }catch(err){
    console.error(err.message+"\nUsage: npm run example -- <slug> [--summary|--json]");process.exitCode=2;
  }
  if(options&&process.exitCode!==2) {
    try {
      const report=await runExample(options.positional[0]);
      console.log(options.mode==="summary"?summarizeIndustry(report):JSON.stringify(report,null,2));
    } catch(err){console.error(formatCliError("Example "+options.positional[0],err));process.exitCode=1;}
  }
}
