// Apache-2.0. Scoped teaching-only product catalog reconciliation.
// No request to openFDA, clinical interpretation, catalog write, or approval.
import assert from "node:assert/strict";
import {Store as N3Store,Writer} from "n3";
import SHACLValidator from "rdf-validate-shacl";
import oxigraph from "oxigraph";
import {verifyOwlLineage} from "@t2kai/core/owl-lineage";
import {compileOwlProofs,verifyOwlProofs} from "@t2kai/core/owl-proofs";
import {compareStrings} from "./query-bindings.mjs";

const ns="https://example.org/t2k/pharma-story/";
const type="http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
const xsd="http://www.w3.org/2001/XMLSchema#";
const equal=(a,b)=>a.s===b.s&&a.p===b.p&&a.o===b.o;
const string=(term,value,datatype="string")=>term?.termType==="Literal"&&term.datatype.value===xsd+datatype&&term.value===value;
const named=(term,value)=>term?.termType==="NamedNode"&&term.value===value;
const text=v=>typeof v==="string"&&v.length>0&&v.length<=2048;
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const ndc=v=>typeof v==="string"&&/^\d{1,10}-\d{1,10}$/.test(v);
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const uniqueText=xs=>Array.isArray(xs)&&xs.length>0&&xs.length<=32&&xs.every(text)&&new Set(xs).size===xs.length;
const sourceUrl=ndc=>`https://api.fda.gov/drug/ndc.json?search=product_ndc:%22${ndc}%22&limit=1`;
const fields=["productNdc","splId","splSetId","brand","labeler","strength","dosageForm","sourceLastUpdated","responseSha256"];

// The explicit review inventory is selected source records (not the graph's
// surviving rows). Reject malformed inventory rather than silently omitting it.
function selected(records){
  assert(Array.isArray(records)&&records.length===2,"Pharma gate requires the two selected local source records");
  const unique={productNdc:new Set(),productId:new Set(),splId:new Set(),splSetId:new Set(),packageNdc:new Set()};
  const packageRows=[];
  for(const r of records){
    assert(r&&fields.every(k=>text(r[k]))&&text(r.activeIngredient)&&ndc(r.productNdc)&&uuid(r.splId)&&uuid(r.splSetId)&&
      r.productId===r.productNdc+"_"+r.splId&&r.sourceUrl===sourceUrl(r.productNdc)&&
      date(r.checkedUtc)&&date(r.sourceLastUpdated)&&r.sourceLastUpdated<=r.checkedUtc&&
      /^[a-f0-9]{64}$/.test(r.responseSha256)&&uniqueText(r.packageNdcs)&&uniqueText(r.unii)&&
      r.unii.length===1&&/^[A-Z0-9]{10}$/.test(r.unii[0])&&uniqueText(r.route)&&uniqueText(r.rxcui),
      "Malformed selected source identity, dates, provenance or ingredient inventory");
    for(const k of ["productNdc","productId","splId","splSetId"]){assert(!unique[k].has(r[k]),"Duplicate selected "+k);unique[k].add(r[k]);}
    for(const p of r.packageNdcs){
      assert(new RegExp("^"+r.productNdc+"-[0-9]{1,10}$").test(p)&&!unique.packageNdc.has(p),
        "Duplicate or inconsistent selected package NDC");
      unique.packageNdc.add(p);packageRows.push({p,r});
    }
  }
  assert(packageRows.length===4,"Pharma gate requires exactly four selected package identities");
  return packageRows.sort((a,b)=>compareStrings(a.p,b.p));
}
export async function pharmaProofGate(data,ontology,shapes,report,records){
  const inventory=selected(records);
  const all=[...data,...ontology];
  assert(all.every(q=>q.graph.termType==="DefaultGraph"),"Pharma gate uses only one local default graph");
  assert(verifyOwlLineage(all,report),"Pharma Core proof gate rejected altered report");
  // A separate Core direct proof query independently checks the exact inferred
  // witness. Empty direct rows are permitted only for all-unknown outcomes.
  const store=new oxigraph.Store(oxigraph.parse(new Writer({format:"N-Quads"}).quadsToString(all),{format:"application/n-quads"}));
  const result=JSON.parse(store.query(compileOwlProofs(all).query,{results_format:"json"}));
  const raw=result.results?.bindings;
  assert(Array.isArray(raw)&&raw.length<=2000,"Pharma direct proof query exceeded bounded profile");
  const direct=raw.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,v.value])));
  assert(verifyOwlProofs(all,direct),"Pharma direct proof checks failed");
  const validator=new SHACLValidator(new N3Store(shapes));
  const conformance=await validator.validate(validator.factory.dataset(data.map(q=>validator.factory.fromQuad(q))));
  const values=(s,p)=>data.filter(q=>q.subject.termType==="NamedNode"&&q.subject.value===s&&q.predicate.value===p).map(q=>q.object);
  const one=(s,p,predicate)=>{const vs=values(s,p);return vs.length===1&&predicate(vs[0]);};
  const identified=(s,p,value)=>one(s,ns+p,t=>string(t,value));
  const typed=(s,kind)=>one(s,type,t=>named(t,ns+kind));
  const exactSet=(s,p,expected,predicate)=>{
    const actual=values(s,ns+p);
    return actual.length===expected.length&&expected.every(v=>actual.some(t=>predicate(t,v)));
  };
  // Count even incorrectly typed aliases with the same lexical identity:
  // malformed duplicate identifiers are not evidence of uniqueness.
  const uniqueIdentity=(s,p,id)=>data.filter(q=>q.predicate.value===ns+p&&q.object.value===id)
    .every(q=>q.subject.termType==="NamedNode"&&q.subject.value===s);
  const rows=inventory.map(({p,r})=>{
    const packageIri=ns+"package/"+p,listingIri=ns+"listing/"+r.productId,ingredientIri=ns+"ingredient/"+r.unii[0];
    const unknown=reason=>({packageNdc:p,status:"unknown",reason});
    if(!typed(packageIri,"Package")||!identified(packageIri,"packageNdc",p)||!uniqueIdentity(packageIri,"packageNdc",p))
      return unknown("missing_or_duplicate_package_identity");
    if(!typed(listingIri,"PublicListing")||!fields.every(k=>identified(listingIri,k,r[k]))||
      !["productNdc","splId","splSetId"].every(k=>uniqueIdentity(listingIri,k,r[k])))
      return unknown("missing_or_conflicting_listing_identity_or_fields");
    if(!one(listingIri,ns+"source",t=>named(t,r.sourceUrl))||!one(listingIri,ns+"checked",t=>string(t,r.checkedUtc,"date"))||
      !exactSet(listingIri,"route",r.route,string)||!exactSet(listingIri,"rxcui",r.rxcui,string))
      return unknown("missing_or_conflicting_source_binding");
    // Missing sibling package links remain separate unknown rows. Extra links
    // on the selected listing, or an inbound link from a different node,
    // are conflicting evidence and cannot establish a unique association.
    const pkgLinks=values(listingIri,ns+"package");
    const owners=data.filter(q=>q.predicate.value===ns+"package"&&q.object.value===packageIri);
    if(pkgLinks.some(t=>!r.packageNdcs.some(id=>named(t,ns+"package/"+id)))||
      owners.length!==1||!named(owners[0].subject,listingIri)||!named(owners[0].object,packageIri))
      return unknown("missing_or_conflicting_listing_package_premise");
    if(!typed(ingredientIri,"Ingredient")||!identified(ingredientIri,"unii",r.unii[0])||
      !uniqueIdentity(ingredientIri,"unii",r.unii[0])||!identified(ingredientIri,"name",r.activeIngredient)||
      !one(listingIri,ns+"ingredient",t=>named(t,ingredientIri)))
      return unknown("missing_or_conflicting_listed_ingredient_premise");
    if(conformance.results.some(v=>[packageIri,listingIri,ingredientIri].includes(v.focusNode?.value)))
      return unknown("local_shape_gap");
    const matches=report.facts.filter(f=>f.s===packageIri&&f.p===ns+"listedIngredientOfPackage");
    const first={s:listingIri,p:ns+"package",o:packageIri},second={s:listingIri,p:ns+"ingredient",o:ingredientIri};
    const match=matches[0];
    // Only an inferred, depth-one, exact two-assertion property chain is the
    // reviewed evidence; an injected asserted conclusion cannot substitute.
    if(matches.length!==1||match.o!==ingredientIri||match.asserted||match.depth!==1||
      match.derivations.length!==1||match.derivations[0].rule!=="propertyChain"||
      match.derivations[0].depth!==1||match.derivations[0].premises.length!==2||
      !equal(match.derivations[0].premises[0],first)||!equal(match.derivations[0].premises[1],second)||
      !direct.some(row=>equal(row,match)))
      return unknown("missing_or_conflicting_exact_core_proof");
    return {packageNdc:p,status:"reported_listing_association",listing:{productNdc:r.productNdc,productId:r.productId,
      splId:r.splId,splSetId:r.splSetId,dosageForm:r.dosageForm,strength:r.strength},
      listedIngredient:{unii:r.unii[0],name:r.activeIngredient},
      source:{url:r.sourceUrl,checkedUtc:r.checkedUtc,sourceLastUpdated:r.sourceLastUpdated,responseSha256:r.responseSha256},
      proof:{conclusion:{s:match.s,p:match.p,o:match.o},derivations:match.derivations}};
  });
  return {status:"review_only",authorization:"not_authorized",
    scope:"Four selected package NDCs from two historical openFDA listing projections. Listed association only; no clinical equivalence, ingredient authenticity, regulatory or catalog merge decision, external completeness, or writeback.",
    exactReplayVerified:true,directProofRowsVerified:true,directProofRowCount:direct.length,
    localShapeConforms:conformance.conforms,rows};
}
