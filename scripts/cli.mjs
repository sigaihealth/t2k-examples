// Local teaching CLIs. Do not interpret source strings as terminal control codes.
import {inspect} from "node:util";
const safe=value=>String(value).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,ch=>JSON.stringify(ch).slice(1,-1));
// Keep even locally generated errors from logging userinfo in a scratch PG URI.
const redact=value=>safe(value).replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi,"[postgres connection redacted]");
const compact=value=>{
  const text=inspect(value,{depth:3,maxArrayLength:8,maxStringLength:240,breakLength:110,colors:false,numericSeparator:false,customInspect:false});
  return redact(text).slice(0,1800);
};
export function formatCliError(label,error){
  const message=redact(error?.message??error).split("\\n")[0];
  const lines=[`${label} failed: ${message}`];
  if(error&&"expected" in error&&"actual" in error){
    lines.push("Expected: "+compact(error.expected),"Actual:   "+compact(error.actual));
  }
  if(/snapshot input changed|pattern input changed|pin inventory|mapping changed|source projection/i.test(message)){
    lines.push("Review the source, model, mapping, query and expected outputs against the named artifact. Restore the reviewed file if the change was accidental. Re-pin only after reviewing the changed evidence and failure cases.");
  }else if(/shape status|shape.*count|counterexample changed|expected baseline|RDF binding|typed.*labels/i.test(message)){
    lines.push("Inspect the local shape or the named query and its declared expected/typed bindings. Missing evidence is not zero; do not merely update an expected answer to make a failure pass.");
  }else if(/Core (?:build|version|executable)|reasoning/i.test(message)){
    lines.push("Use the released package pin and the repository's locked install. Verify the selected Core proof and source snapshot before changing a runtime.");
  }else{
    lines.push("Review the example README and exact local inputs. Run with the supported Node version and the locked dependencies; do not bypass evidence or access checks.");
  }
  return lines.join("\n");
}
export function parseFlags(args,{allowPositionals=0,challenge=false}={}){
  const positional=[];let mode="json",seenMode=false,variant;
  for(let i=0;i<args.length;i++){
    const token=args[i];
    if(token==="--summary"||token==="--json"){
      if(seenMode)throw Error("Choose one of --summary or --json, once.");
      mode=token.slice(2);seenMode=true;
    }else if(token==="--challenge"&&challenge){
      if(variant!==undefined||args[++i]!=="missing")throw Error("Only --challenge missing is supported once.");
      variant="missing";
    }else if(token.startsWith("-"))throw Error("Unknown option: "+safe(token));
    else positional.push(token);
  }
  if(positional.length>allowPositionals)throw Error("Unexpected extra positional argument.");
  if(variant&&positional.length)throw Error("--challenge missing uses the fixed demonstration question; do not supply another question.");
  return {mode,variant,positional};
}
const escRow=(row,keys)=>keys.map(k=>k+"="+(Object.hasOwn(row,k)?safe(row[k]):"UNKNOWN (unbound)")).join(" | ");
function queryLines(label,rows,keys){
  return [label+" ("+rows.length+" diagnostic rows):",
    ...(rows.length?rows.map(row=>"  "+escRow(row,keys)):["  No matching rows in this supplied view; not a zero value or proof of absence."])];
}
const proof=f=>`${safe(f.s)}  ${safe(f.p)}  ${safe(f.o)}`;
function shapeLines(label,shape){
  const lines=[`${label}: ${shape.conforms?"conformant to local shapes":"NONCONFORMANT (review gaps)"}; ${shape.violations.length} violation(s)`];
  for(const v of shape.violations)lines.push(`  ${safe(v.focus??"unknown focus")} | ${safe(v.path??"unspecified path")} | ${safe(v.component??"constraint")} | ${(v.messages??[]).map(safe).join("; ")}`);
  return lines;
}
export function summarizeIndustry(r){
  const lines=[safe(r.title),"Run status: PASSED reviewed fixture assertions, not a business decision.",
    "Engine: "+safe(r.engine)+" | authorization: "+safe(r.authorization),
    "Source: "+safe(r.sourceIntegrity.status)+"; "+safe(r.sourceIntegrity.projection.status)+" ("+r.sourceIntegrity.projection.checks+" checks); no source authenticity or completeness guarantee.",
    ...shapeLines("SHACL baseline",r.shapesBefore)];
  for(const q of r.queries){
    const keys=[...new Set([...q.baseline,...q.afterRemovingEvidence].flatMap(x=>Object.keys(x)))].sort();
    lines.push(...queryLines("SPARQL "+safe(q.file)+" baseline",q.baseline,keys));
    lines.push(...queryLines("SPARQL "+safe(q.file)+" after removing premise",q.afterRemovingEvidence,keys));
  }
  if(r.domainProofGate){
    for(const [label,gate] of [["baseline",r.domainProofGate.baseline],["after removal",r.domainProofGate.afterRemovingEvidence]]){
      lines.push("Core-backed "+(r.example==="automotive"?"assembly":r.example==="payer"?"payer provenance":r.example==="retail-cpg"?"P-42 accepted-receipt":r.example==="ocean"?"historical temperature":r.example==="finance"?"fictional exposure provenance":r.example==="pharma"?"package listing":r.example==="utility"?"utility aggregate provenance":r.example==="smart-buildings-field-service"?"building topology and point":"inspection")+" review — "+label+" (no authorization):");
      for(const row of gate.rows) lines.push("  "+safe((row.assembly??row.weld??row.room??row.store??row.question??row.packageNdc).split(/[\/#]/).at(-1))+" | "+safe(row.status)+" | "+safe(row.lot??row.recordId??row.temperaturePoint??row.listing?.productNdc??(row.amount!==undefined?row.amount+" "+row.currency:row.temperatureC!==undefined?row.temperatureC+" °C":row.value!==undefined?row.value+" "+row.unit:row.reason))+(r.example==="retail-cpg"&&row.status!=="unknown"?" | event="+safe(row.eventId)+" | "+row.selectedReceiptCount+" selected receipt; "+row.deliveryReferences.length+" delivery reference(s)":""));
    }
    lines.push(r.example==="automotive"?"Review candidates require one replayed Core property-chain conclusion, an independent direct proof witness and no local shape gap on that assembly. Nonmatch is scope-limited, never clearance.":r.example==="payer"?"Verified inverse provenance gates example values; missing usage and benefit period prevent any remaining-balance answer. The separate claim gap is not a benefit balance.":r.example==="retail-cpg"?"Only the exact product-specific, uniquely identified accepted receipt and replayed lot premises support a review outcome. Delivery/retry references do not count as another receipt; nonmatch is not store-wide clearance.":r.example==="ocean"?"The frozen source station/time/value and exact linked quantity/unit must agree; an independently checked Core chain gates the value. MM and evidence loss are unknown, never zero. No scientific QC or live advisory.":r.example==="finance"?"All reviewed fictional observation-to-position inverse proofs must replay, with independent direct witnesses and exact typed amount/identity/currency/date. Loss of any reviewed link withholds the scoped total even if the diagnostic sum is unchanged.":r.example==="pharma"?"Scoped package listing associations require exact selected source identity, unique listing and ingredient links, local shapes, and a replayed two-premise Core proof with direct witness. Missing evidence stays unknown; no catalog merge, clinical or regulatory decision.":r.example==="utility"?"Verified inverse source links and exact typed reporting dimensions gate published local aggregate values; missing count and fictional display-name identity remain unknown. Differences are not operational decisions.":r.example==="smart-buildings-field-service"?"Named room and VAV identity, exact replayed feed proof, and one reviewed declared temperature point gate the record; shared VAV point is not a room measurement. Unknown is not unaffected, dispatch or safety clearance.":"Raw labels are diagnostic. Unique identity, matching operation, attributed timely record, local shape and verified Core machine proof gate the supplied label; no quality release.");
  }
  lines.push(...shapeLines("SHACL counterexample",r.shapesAfter),
    "Core inferred (not asserted): "+proof(r.lineage.inferredConclusion),
    "Rule: "+safe(r.lineage.inferredConclusion.derivations[0].rule),
    "Removed premise: "+proof(r.lineage.removedEvidence),
    "Lost selected conclusion: "+proof(r.lineage.lostConclusion),
    "Replay: exact="+r.lineage.exactReplayVerified+"; altered report rejected="+r.lineage.tamperedReplayRejected+"; changed graph rejected="+r.lineage.changedGraphReplayRejected+"; direct target witnessed="+r.lineage.directTargetWitnessed,
    "Interpretation: SPARQL rows are diagnostic asserted data; local SHACL and bounded Core inference have separate scopes.",
    "Use --json (or omit --summary) for full typed bindings, source hashes and proof premises.");
  return lines.join("\n");
}
export function summarizeRelational(r){
  const lines=["Relational-first: NOAA frozen source teaching example",
    "Run status: PASSED reviewed fixture assertions; authorization: "+safe(r.authorization),
    "SQL: "+safe(r.engine)+"; read-only transaction="+r.readOnlyQueryTransaction+"; ontology pack="+safe(r.packCompilation),
    "SQL rows:",
    ...r.sqlRows.map(x=>`  Station ${safe(x.station_id)} | ${safe(x.reported_at)} | temperature ${x.temperature_c===null?"UNKNOWN (SQL NULL; raw "+safe(x.raw_wtmp)+")":safe(x.temperature_c)+" °C"} | ${safe(x.source_url)}`),
    "Mapping: "+r.mappingReceipts.length+" receipts; exact repeat="+safe(r.duplicateStatus)+"; schema drift="+safe(r.driftStatus)+"; changed payload="+safe(r.changedPayloadStatus),
    "Local SHACL: NONCONFORMANT, "+r.missingnessShapeGaps+" expected missing-result gap(s)",
    ...queryLines("SPARQL baseline",r.sparqlRows,["station","time","temperature","source"]),
    "Core inferred (not asserted): "+proof(r.inferredConclusion),
    "Counterexample: "+safe(r.counterexample.scenario),
    ...queryLines("SPARQL counterexample",r.counterexample.sparqlRows,["station","time","temperature","source"]),
    "Lost conclusion: "+proof(r.counterexample.lostConclusion),
    "Replay: old receipt rejected="+r.counterexample.oldReceiptRejected+"; tamper rejected="+r.tamperRejected,
    "Interpretation: historical source values, not live NOAA/scientific QC; no writeback. Use --json for exact source and mapping hashes and full proof."];
  return lines.join("\n");
}
export function summarizeAgent(r,{receiptReplayed,challenge}={}){
  const lines=["Governed AI agent: fictional work-order teaching example",
    "Planner: deterministic mock (no LLM); no live connector or writer.",
    "Status: "+safe(r.status)+" | authorization: "+safe(r.authorization)+" | writes performed: "+r.writesPerformed,
    "Reason: "+safe(r.reason)];
  if(r.coreStatus)lines.push("Core status: "+safe(r.coreStatus));
  if(r.answer){
    lines.push("Core status: "+safe(r.result.status), "Answer: "+escRow(r.answer,["orderId","assetId","manualId","revision"]),
      "Selected source citations ("+r.citations.length+"):");
    for(const c of r.citations)for(const e of c.evidence)lines.push(`  ${safe(c.claimId)} (revision ${safe(c.revision)}) → ${safe(e.sourceRef)} / ${safe(e.locator)}`);
    lines.push("Core inferred association (not approval): "+proof(r.association.target),
      "Association replay: exact="+r.association.exactReplay+"; changed graph rejected="+r.association.changedGraphRejected);
  }else lines.push("Answer: none. No selected reference, source citation or proof disclosed.");
  lines.push("Receipt recomputation: "+(receiptReplayed===true?"verified":receiptReplayed===false?"FAILED":"not checked"));
  if(challenge)lines.push("Challenge: deliberately omit manual.approved from the independently prepared local fixture. Original receipt against changed graph: "+(challenge.oldRejected?"REJECTED":"FAILED"));
  lines.push("Use --json for the receipt; no action authorization is implied.");
  return lines.join("\n");
}
