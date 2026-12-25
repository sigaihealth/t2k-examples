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
import {CORE_BUILD_FILES,CORE_BUILD_HASH,CORE_VERSION,ENGINE} from "./core-release.mjs";
import {checkSourceProjection} from "./source-projection.mjs";
import {pharmaProofGate} from "./pharma-proof-gate.mjs";
import {exactNumeric} from "./exact-numeric.mjs";
import {oceanProofGate} from "./ocean-proof-gate.mjs";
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
  assert.equal(meta.version,CORE_VERSION,"Unexpected installed Core version");
  const build=meta.t2kReasoningBuild;
  assert.equal(build?.buildHash,CORE_BUILD_HASH,"Unexpected installed Core build");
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
  assert.equal(Object.keys(actual).length,CORE_BUILD_FILES,"Unexpected Core build inventory");
  assert.equal(canonical(actual),canonical(build.files),"Installed Core executable bytes differ from inventory");
  assert.equal(digest(canonical({files:actual,exports:meta.exports,dependencies:meta.dependencies??{}})),build.buildHash,"Installed Core build manifest mismatch");
  return {engine:ENGINE,buildHash:build.buildHash};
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

// The generic chain does not encode product scope. Join its exact asserted
// receipt premises to one typed, unambiguous P-42 receipt before reporting a
// recorded-lot outcome. References from delivery/retry are not receipts.
export async function retailProofGate(data,ontology,shapes,report) {
  const ns="https://t2k.ai/examples/retail/";
  const type="http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
  const xsd="http://www.w3.org/2001/XMLSchema#";
  const product=ns+"P-42", flaggedLot=ns+"L-7";
  const all=[...data,...ontology];
  assert(verifyOwlLineage(all,report),"Retail Core proof gate rejected altered report");
  const direct=queryRows(storeFor(all),compileOwlProofs(all).query);
  assert(direct.length<=2000&&verifyOwlProofs(all,direct),"Retail direct proof checks failed");
  const graph=new N3Store(data); // Exact RDF duplicate triples are one statement.
  const conformance=await checkShapes(data,shapes);
  const values=(s,p)=>graph.getObjects(s,p,null);
  const one=(s,p)=>{const v=values(s,ns+p);return v.length===1?v[0]:undefined;};
  const named=t=>t?.termType==="NamedNode";
  const str=t=>t?.termType==="Literal"&&t.datatype.value===xsd+"string"&&!!t.value.trim()&&t.value===t.value.trim();
  const typed=(s,c)=>values(s,type).some(t=>named(t)&&t.value===ns+c);
  // These are the four explicitly scoped store subjects in the pinned question.
  // Keep a missing type or entire receipt as an explicit unknown row.
  const stores=["storeA","storeB","storeC","storeD"].map(id=>ns+id);
  const rows=stores.map(store=>{
    const unknown=reason=>({store,status:"unknown",reason});
    if(!typed(store,"Store")) return unknown("missing_store_identity");
    const receipt=one(store,"acceptedReceipt");
    if(!named(receipt)||!typed(receipt.value,"Receipt")) return unknown("missing_or_ambiguous_accepted_receipt");
    const r=receipt.value;
    if(graph.getSubjects(ns+"acceptedReceipt",r,null).length!==1) return unknown("ambiguous_receipt_store");
    const p=one(r,"product"),lot=one(r,"lot"),id=one(r,"eventId");
    if(!named(p)||p.value!==product) return unknown("missing_conflicting_or_other_product");
    if(!str(id)) return unknown("missing_or_conflicting_event_id");
    // Same event ID on another subject is ambiguous, not a deduplication license.
    if(graph.getQuads(null,ns+"eventId",null,null).some(q=>q.object.value===id.value&&!q.subject.equals(receipt))) return unknown("duplicate_event_id");
    if(!named(lot)) return unknown("missing_or_conflicting_lot");
    if(conformance.violations.some(v=>v.focus===store||v.focus===r)) return unknown("local_shape_gap");
    const refs=graph.getSubjects(ns+"referencesEvent",r,null);
    if(refs.some(ref=>!named(ref)||values(ref,ns+"referencesEvent").length!==1)) return unknown("ambiguous_delivery_reference");
    const matches=report.facts.filter(f=>f.s===store&&f.p===ns+"hasAcceptedReceiptLot");
    if(matches.length!==1||matches[0].asserted||matches[0].o!==lot.value) return unknown("no_unique_inferred_lot");
    const match=matches[0];
    const premises=[{s:store,p:ns+"acceptedReceipt",o:r},{s:r,p:ns+"lot",o:lot.value}];
    const derivations=match.derivations.filter(d=>d.rule==="propertyChain"&&d.premises.length===2&&premises.every(premise=>d.premises.some(actual=>equal(actual,premise))));
    const witness=direct.find(row=>equal(row,match)&&row.rule==="propertyChainFF"&&row.via===r&&row.a===ns+"acceptedReceipt"&&row.b===ns+"lot");
    if(!derivations.length||!witness) return unknown("missing_exact_receipt_proof");
    return {store,status:lot.value===flaggedLot?"review_candidate":"scoped_recorded_nonmatch",
      receipt:r,eventId:id.value,lot:lot.value,selectedReceiptCount:1,deliveryReferences:refs.map(t=>t.value).sort(compareStrings),
      proof:{conclusion:{s:match.s,p:match.p,o:match.o},derivations,directWitness:witness}};
  });
  return {status:"review_only",product,flaggedLot,authorization:"not_authorized",
    scope:"Fictional P-42 accepted-receipt record review only, one unambiguous receipt per store in supplied fixture. No current inventory, complete event history, store-wide clearance, source authenticity or action authorization.",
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

// A narrow business review outcome: which of four explicitly named reference
// rooms has both an exact two-feed proof and one declared, reviewed VAV point?
// The fixture has no time-series measurements or control/dispatch authority.
export async function buildingProofGate(data,ontology,shapes,report) {
  const ex="http://example.com#",brick="https://brickschema.org/schema/Brick#",rec="https://w3id.org/rec#";
  const type="http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
  const serves="https://example.org/t2k/story/building/servesZoneViaTerminal",ahu=ex+"MainAHU";
  const feeds=brick+"feeds",part=rec+"isPartOf",pointOf=brick+"isPointOf";
  const terminalClass=brick+"Variable_Air_Volume_Box_With_Reheat",sensorClass=brick+"Air_Temperature_Sensor";
  const all=[...data,...ontology];
  assert(verifyOwlLineage(all,report),"Building Core proof gate rejected altered report");
  const direct=queryRows(storeFor(all),compileOwlProofs(all).query);
  assert(direct.length<=2000&&verifyOwlProofs(all,direct),"Building direct proof checks failed");
  const conformance=await checkShapes(data,shapes);
  const values=(s,p)=>data.filter(q=>q.subject.termType==="NamedNode"&&q.subject.value===s&&q.predicate.value===p).map(q=>q.object);
  const subjects=(p,o)=>data.filter(q=>q.predicate.value===p&&q.object.termType==="NamedNode"&&q.object.value===o).map(q=>q.subject);
  const oneNamed=(terms,id)=>terms.length===1&&terms[0].termType==="NamedNode"&&terms[0].value===id;
  const sameAs="http://www.w3.org/2002/07/owl#sameAs";
  const typed=(id,c)=>oneNamed(values(id,type),c)&&values(id,sameAs).length===0&&subjects(sameAs,id).length===0;
  const hasNamed=(terms,id)=>terms.some(t=>t.termType==="NamedNode"&&t.value===id);
  const scope=[
    ["Room1","RVAV1","Floor1Zone1","AirTempSensor_RVAV1"],
    ["Room2","RVAV1","Floor1Zone1","AirTempSensor_RVAV1"],
    ["Room3","RVAV2","Floor1Zone2",null],
    ["Room4","RVAV2","Floor1Zone2",null],
  ];
  const rows=scope.map(([roomKey,terminalKey,zoneKey,pointKey])=>{
    const room=ex+roomKey,vav=ex+terminalKey,zone=ex+zoneKey;
    const unknown=(reason,topology)=>({room,status:"unknown",reason,...(topology??{})});
    // Fixed review scope: missing room/terminal records cannot disappear from
    // the report, and extra unreviewed aliases cannot create positive results.
    if(!typed(ahu,brick+"Air_Handler_Unit")||!typed(room,rec+"Room")||!typed(zone,rec+"Zone")||!typed(vav,terminalClass))
      return unknown("missing_or_unsupported_device_or_room_identity");
    if(!oneNamed(values(room,part),zone)||
       !hasNamed(values(ahu,feeds),vav)||!oneNamed(subjects(feeds,vav),ahu)||
       !oneNamed(values(vav,feeds),zone)||!oneNamed(subjects(feeds,zone),vav))
      return unknown("missing_or_conflicting_recorded_path");
    const expected=[{s:ahu,p:feeds,o:vav},{s:vav,p:feeds,o:zone}];
    const match=report.facts.find(f=>equal(f,{s:ahu,p:serves,o:zone})&&!f.asserted&&f.derivations.some(d=>
      d.rule==="propertyChain"&&d.premises.length===2&&d.premises.every((p,i)=>equal(p,expected[i]))));
    if(!match||!direct.some(row=>equal(row,match)))return unknown("missing_exact_inferred_feed_proof");
    const topology={ahu,vav,zone,topologyStatus:"recorded_path_supported",
      proof:{conclusion:{s:match.s,p:match.p,o:match.o},derivations:match.derivations},
      roomZoneEvidence:{s:room,p:part,o:zone}};
    // Source identity is pinned to the original fictional graph. A locally
    // added sensor for an unreviewed terminal is not new verified evidence.
    const temperaturePoints=subjects(pointOf,vav).filter(t=>t.termType==="NamedNode"&&hasNamed(values(t.value,type),sensorClass));
    if(!pointKey)return unknown(temperaturePoints.length?"unreviewed_temperature_point_identity":"temperature_point_not_supplied",topology);
    const point=ex+pointKey;
    if(!oneNamed(temperaturePoints,point)||!typed(point,sensorClass)||!oneNamed(values(point,pointOf),vav))
      return unknown("missing_conflicting_or_unsupported_temperature_point",topology);
    if(conformance.violations.some(v=>[ahu,room,vav,zone,point].includes(v.focus)))return unknown("local_shape_gap",topology);
    return {room,status:"linked_temperature_point",...topology,temperaturePoint:point,
      pointEvidence:{s:point,p:pointOf,o:vav},pointTypeEvidence:{s:point,p:type,o:sensorClass}};
  });
  return {status:"review_only",authorization:"not_authorized",
    scope:"Four named rooms of the pinned fictional Brick reference, one scoped MainAHU and two VAVs, declared temperature point links only. No room measurements, live airflow, device control, dispatch, safety, or source completeness.",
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

// Finance gate: a sum over normalized nodes is diagnostic. The scoped
// fictional total is reported only when EACH reviewed local observation has
// an exact, independently witnessed Core inverse proof to its unique position.
// The expected row inventory is the pinned case-data snapshot, not a claim
// about completeness of any external financial book or actual counterparty.
export async function financeProofGate(data,ontology,shapes,report,reviewedSource) {
  const ns="https://example.org/t2k/finance-story/",xsd="http://www.w3.org/2001/XMLSchema#";
  const type="http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
  const all=[...data,...ontology];
  assert(verifyOwlLineage(all,report),"Finance Core proof gate rejected altered report");
  const direct=queryRows(storeFor(all),compileOwlProofs(all).query);
  assert(direct.length<=2000&&verifyOwlProofs(all,direct),"Finance direct proof checks failed");
  const conformance=await checkShapes(data,shapes);
  const finish=row=>({status:"review_only",authorization:"not_authorized",asOf:"2026-12-23",
    scope:"The reviewed local fictional USD gross booked-exposure batch only. No real issuer/bank holdings, source completeness, netting, collateral, FX, credit risk, investment or financial advice, or authorization.",
    exactReplayVerified:true,directProofRowsVerified:true,localShapeConforms:conformance.conforms,rows:[{question:"fictional-gross-exposure",...row}]});
  const unknown=reason=>finish({status:"unknown",reason});
  const expected=reviewedSource?.fictionalScenario;
  const cik=reviewedSource?.publicEntity?.cik;
  const positionIri=id=>ns+"fictional/position/"+id;
  const observationIri=r=>ns+"fictional/observation/"+r.source+"/"+r.row;
  const validId=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
  if(cik!=="0000320193"||expected?.asOf!=="2026-12-23"||!Array.isArray(expected.rows)||!expected.rows.length||expected.rows.length>100||
      expected.rows.some(r=>!validId(r.source)||!validId(r.row)||!validId(r.positionId)||r.cik!==cik||r.asOf!==expected.asOf||r.currency!=="USD"||
        !Number.isSafeInteger(r.amount)||r.amount<0||typeof r.displayName!=="string")) return unknown("invalid_reviewed_fixture_scope");
  const rowIris=expected.rows.map(observationIri), positionIris=[...new Set(expected.rows.map(r=>positionIri(r.positionId)))].sort(compareStrings);
  if(new Set(rowIris).size!==rowIris.length)return unknown("duplicate_reviewed_source_identity");
  const values=(subject,predicate)=>data.filter(q=>q.subject.value===subject&&q.predicate.value===predicate).map(q=>q.object);
  const one=(s,p)=>{const v=values(s,ns+p);return v.length===1?v[0]:undefined;};
  const literal=(s,p,datatype)=>{const t=one(s,p);return t?.termType==="Literal"&&t.datatype.value===xsd+datatype?t.value:undefined;};
  const money=s=>{const raw=literal(s,"amount","integer");if(raw===undefined||raw.length>40)return;try{const v=exactNumeric(raw,xsd+"integer");return v.startsWith("-")?undefined:v;}catch{}};
  const inventory=className=>data.filter(q=>q.predicate.value===type&&q.object.termType==="NamedNode"&&q.object.value===ns+className).map(q=>q.subject);
  function exactInventory(terms,expectedIds){
    return terms.every(t=>t.termType==="NamedNode")&&JSON.stringify(terms.map(t=>t.value).sort(compareStrings))===JSON.stringify([...expectedIds].sort(compareStrings));
  }
  if(!exactInventory(inventory("FictionalObservation"),rowIris)||!exactInventory(inventory("FictionalPosition"),positionIris))
    return unknown("reviewed_fixture_inventory_mismatch");
  const fictionalIds=new Set([...rowIris,...positionIris]);
  if(conformance.violations.some(v=>fictionalIds.has(v.focus)))return unknown("fictional_source_or_position_shape_gap");
  const totals=new Map(),proofs=[];
  let naive=0n;
  for(const row of expected.rows){
    const obs=observationIri(row),pos=positionIri(row.positionId),amount=money(obs);
    if(amount===undefined||amount!==String(row.amount)||literal(obs,"source","string")!==row.source||literal(obs,"row","string")!==row.row||
        literal(obs,"displayName","string")!==row.displayName||literal(obs,"positionId","string")!==row.positionId||
        literal(obs,"assumedCounterpartyCik","string")!==cik||literal(obs,"currency","string")!=="USD"||literal(obs,"asOf","date")!==expected.asOf)
      return unknown("missing_conflicting_or_unreviewed_source_fields");
    if(money(pos)!==amount||literal(pos,"positionId","string")!==row.positionId||literal(pos,"assumedCounterpartyCik","string")!==cik||
        literal(pos,"currency","string")!=="USD"||literal(pos,"asOf","date")!==expected.asOf)
      return unknown("normalized_position_conflicts_with_reviewed_observation");
    const sources=data.filter(q=>q.predicate.value===ns+"observation"&&q.object.termType==="NamedNode"&&q.object.value===obs);
    if(sources.length!==1||sources[0].subject.termType!=="NamedNode"||sources[0].subject.value!==pos)return unknown("missing_or_ambiguous_asserted_source_link");
    const match=report.facts.filter(f=>f.s===obs&&f.p===ns+"describesFictionalPosition");
    if(match.length!==1||match[0].o!==pos||match[0].asserted||!match[0].derivations.some(d=>d.rule==="inverse")||!direct.some(r=>equal(r,match[0])))
      return unknown("missing_unique_verified_inverse_proof");
    if(totals.has(pos)&&totals.get(pos)!==amount)return unknown("conflicting_amount_for_same_position");
    totals.set(pos,amount);naive+=BigInt(amount);
    proofs.push({source:row.source,row:row.row,positionId:row.positionId,amount,currency:"USD",observedAsOf:expected.asOf,
      reviewedAnchor:obs,proof:{conclusion:{s:match[0].s,p:match[0].p,o:match[0].o},derivations:match[0].derivations}});
  }
  // Check outgoing links too: extra or dangling targets must not be ignored.
  for(const pos of positionIris){
    const links=values(pos,ns+"observation"),expectedLinks=proofs.filter(p=>positionIri(p.positionId)===pos).map(p=>p.reviewedAnchor).sort(compareStrings);
    if(!exactInventory(links,expectedLinks))return unknown("unexpected_or_missing_position_observation_link");
  }
  const gross=[...totals.values()].reduce((sum,amount)=>sum+BigInt(amount),0n);
  return finish({status:"reviewed_fixture_total",amount:gross.toString(),currency:"USD",distinctPositions:totals.size,
    suppliedObservations:proofs.length,naiveObservationSumUSD:naive.toString(),
    calculation:"Sum exactly one matching source-backed integer USD amount per unique reviewed fictional position IRI.",
    proofs});
}

// Bounded reporting gate for the reviewed EIA national aggregate fixture.
// The Core proof establishes inverse provenance, not the truth, completeness
// or operational applicability of a capacity value. Scope/typed value checks
// are separate predicates, and arithmetic is exact local decimal subtraction.
export async function utilityProofGate(data,ontology,shapes,report) {
  const ns="https://example.org/t2k/energy-story/",xsd="http://www.w3.org/2001/XMLSchema#";
  const source="https://www.eia.gov/electricity/Annual/table.php?t=epa_04_03.html";
  const prov="http://www.w3.org/ns/prov#wasDerivedFrom",type="http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
  const all=[...data,...ontology];
  assert([...all,...shapes].every(q=>q.graph.termType==="DefaultGraph"),"Utility proof gate requires one reviewed default graph");
  assert(verifyOwlLineage(all,report),"Utility Core proof gate rejected altered report");
  const direct=queryRows(storeFor(all),compileOwlProofs(all).query);
  assert(direct.length<=2000&&verifyOwlProofs(all,direct),"Utility direct proof checks failed");
  const conformance=await checkShapes(data,shapes);
  const values=(s,p)=>data.filter(q=>q.subject.termType==="NamedNode"&&q.subject.value===s&&q.predicate.value===p).map(q=>q.object);
  const one=(s,p)=>{const found=values(s,p);return found.length===1?found[0]:undefined;};
  const literal=(s,p,datatype)=>{const v=one(s,ns+p);return v?.termType==="Literal"&&v.datatype.value===xsd+datatype?v.value:undefined;};
  const iri=(s,p,wanted)=>{const v=one(s,p);return v?.termType==="NamedNode"&&v.value===wanted;};
  function decimal(s,p,expected){
    const raw=literal(s,p,"decimal");
    if(raw===undefined||raw.length>32)return;
    try {const normalized=exactNumeric(raw,xsd+"decimal");if(normalized===expected&&!normalized.startsWith("-"))return normalized;}catch{}
  }
  // Bound to these exact released rows and dimensions, not a substituted
  // utility or plant observation with the same display name.
  const rowScope={
    "pv-all":{row:"Estimated Total Photovoltaic",scope:"Utility and Small Scale",estimate:"estimated",summer:"211045.5"},
    "pv-utility":{row:"Solar Photovoltaic",scope:"Utility Scale",estimate:"reported",summer:"151956.9"},
    "pv-small":{row:"Small Scale Photovoltaic",scope:"Small Scale",estimate:"estimated",summer:"59088.5"}
  };
  function scopedObservation(key){
    const subject=ns+key,want=rowScope[key];
    if(!iri(subject,type,ns+"PublishedCapacityObservation")||!iri(subject,prov,source)||
      conformance.violations.some(v=>v.focus===subject)||
      literal(subject,"sourceRow","string")!==want.row||literal(subject,"facilityScope","string")!==want.scope||
      literal(subject,"referenceYear","integer")!=="2025"||literal(subject,"sourceRelease","date")!=="2026-10-21"||
      literal(subject,"capacityUnit","string")!=="MW"||literal(subject,"estimateStatus","string")!==want.estimate)return;
    const summer=decimal(subject,"netSummerMw",want.summer);
    if(summer===undefined)return;
    const matches=report.facts.filter(f=>f.s===source&&f.p===ns+"isSourceOfMappedObservation"&&f.o===subject&&!f.asserted&&f.derivations.some(d=>d.rule==="inverse"));
    if(matches.length!==1||!direct.some(row=>equal(row,matches[0])))return;
    const match=matches[0];
    return {subject,summer,proof:{conclusion:{s:match.s,p:match.p,o:match.o},derivations:match.derivations}};
  }
  function difference(first,...parts) {
    const values=[first,...parts].map(v=>v.split("."));
    const scale=Math.max(...values.map(v=>v[1]?.length??0));
    const scaled=values.map(([w,f=""])=>BigInt(w+f.padEnd(scale,"0")));
    const delta=scaled.slice(1).reduce((a,b)=>a-b,scaled[0]),sign=delta<0n?"-":"";
    const digits=(delta<0n?-delta:delta).toString().padStart(scale+1,"0");
    return exactNumeric(sign+(scale?digits.slice(0,-scale)+"."+digits.slice(-scale):digits),xsd+"decimal");
  }
  const unknown=(question,reason)=>({question,status:"unknown",reason});
  const combined=scopedObservation("pv-all"),utility=scopedObservation("pv-utility"),small=scopedObservation("pv-small");
  const capacity=combined?{question:"combined-pv-net-summer",status:"reported_estimate",value:combined.summer,unit:"MW",referenceYear:2025,facilityScope:"Utility and Small Scale",estimateStatus:"estimated",proof:combined.proof}:unknown("combined-pv-net-summer","missing_conflicting_or_unverified_exact_row");
  // The pinned table leaves this field unreported. Never use utility-scale
  // count (or an injected count) as a combined-scope answer.
  const count=unknown("combined-pv-generator-count",values(ns+"pv-all",ns+"generatorCount").length?"unexpected_combined_count_not_in_reviewed_table":"combined_count_not_reported");
  const nameplate=utility&&decimal(utility.subject,"nameplateMw","152894.7");
  const distinct=nameplate!==undefined&&utility?{question:"utility-pv-quantity-difference",status:"reported_quantity_difference",value:difference(nameplate,utility.summer),unit:"MW",referenceYear:2025,facilityScope:"Utility Scale",operation:"nameplate minus net summer capacity; different quantity definitions, not inconsistency",proof:utility.proof}:unknown("utility-pv-quantity-difference","missing_conflicting_or_unverified_exact_quantity");
  const residual=combined&&utility&&small?{question:"published-pv-rounding-residual",status:"reported_rounding_residual",value:difference(combined.summer,utility.summer,small.summer),unit:"MW",referenceYear:2025,operation:"published combined estimate minus separately displayed utility and small scale quantities; compatible with rounding, not a correction",proof:combined.proof,supportingProofs:[utility.proof,small.proof]}:unknown("published-pv-rounding-residual","one_or_more_exact_scope_proofs_missing_or_conflicting");
  // Fictional records have no actual identity provenance. The same name
  // remains diagnostic only; no merged identity or inferred real asset.
  const identity=unknown("fictional-name-identity","display_name_not_identity_evidence");
  return {status:"review_only",authorization:"not_authorized",scope:"Local reviewed EIA national 2025 reporting aggregates and separate fictional metadata; no current operating conditions, topology, grid safety, control, dispatch, source truth or authoritative operational decision.",
    exactReplayVerified:true,directProofRowsVerified:true,localShapeConforms:conformance.conforms,rows:[capacity,count,distinct,residual,identity]};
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
  }:slug==="retail-cpg"?{
    baseline:await retailProofGate(data,ontology,shapes,before),
    afterRemovingEvidence:await retailProofGate(editedData,ontology,shapes,after)
  }:slug==="industrial-manufacturing"?{
    baseline:await manufacturingProofGate(data,ontology,shapes,before),
    afterRemovingEvidence:await manufacturingProofGate(editedData,ontology,shapes,after)
  }:slug==="smart-buildings-field-service"?{
    baseline:await buildingProofGate(data,ontology,shapes,before),
    afterRemovingEvidence:await buildingProofGate(editedData,ontology,shapes,after)
  }:slug==="payer"?{
    baseline:await payerProofGate(data,ontology,shapes,before),
    afterRemovingEvidence:await payerProofGate(editedData,ontology,shapes,after)
  }:slug==="ocean"?{
    baseline:await oceanProofGate(data,ontology,shapes,before,JSON.parse(await read("case-data.json")),checkShapes),
    afterRemovingEvidence:await oceanProofGate(editedData,ontology,shapes,after,JSON.parse(await read("case-data.json")),checkShapes)
  }:slug==="finance"?{
    baseline:await financeProofGate(data,ontology,shapes,before,JSON.parse(await read("case-data.json"))),
    afterRemovingEvidence:await financeProofGate(editedData,ontology,shapes,after,JSON.parse(await read("case-data.json")))
  }:slug==="pharma"?{
    baseline:await pharmaProofGate(data,ontology,shapes,before,JSON.parse(await read("case-data.json")).observedRecords),
    afterRemovingEvidence:await pharmaProofGate(editedData,ontology,shapes,after,JSON.parse(await read("case-data.json")).observedRecords)
  }:slug==="utility"?{
    baseline:await utilityProofGate(data,ontology,shapes,before),
    afterRemovingEvidence:await utilityProofGate(editedData,ontology,shapes,after)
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
