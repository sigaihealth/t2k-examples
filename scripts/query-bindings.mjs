// Apache-2.0. Typed query-result evidence and graph-local label normalization.
import assert from "node:assert/strict";
import { DataFactory, Parser } from "n3";
const { blankNode, quad } = DataFactory;
const xsdString = "http://www.w3.org/2001/XMLSchema#string";
const rdfLangString = "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString";
export const compareStrings = (a,b)=>a<b?-1:a>b?1:0;
export function sortRows(rows) {
  return rows.map(row=>Object.fromEntries(Object.entries(row).sort(([a],[b])=>compareStrings(a,b))))
    .sort((a,b)=>compareStrings(JSON.stringify(a),JSON.stringify(b)));
}
// N3 assigns generated anonymous-list blank IDs using a module-global counter,
// even when blankNodePrefix is given. Rename by first appearance within each
// artifact. This is reproducibility for exact input bytes, not RDF dataset
// canonicalization across differently serialized but isomorphic graphs.
export function parseScoped(text,scope) {
  const nodes=new Map();
  const scopeLabel=term=>{
    if(term.termType!=="BlankNode") return term;
    if(!nodes.has(term.value)) nodes.set(term.value,blankNode(scope+"_"+nodes.size));
    return nodes.get(term.value);
  };
  return new Parser({format:"text/turtle",blankNodePrefix:scope+"_"}).parse(text)
    .map(q=>quad(scopeLabel(q.subject),scopeLabel(q.predicate),scopeLabel(q.object),scopeLabel(q.graph)));
}
// Conservative fixture-only query profile: no network/federation or
// nondeterministic functions. Reject rather than infer a stable result from
// arbitrary external data, row thinning or generated identifiers.
export function assertDeterministicStoryQuery(text) {
  assert(typeof text==="string" && text.length<=16_384,"Expected bounded fixture SELECT");
  assert(!/\\|(?<![?$:])\b(?:SERVICE|FROM|LOAD|REDUCED|LIMIT|OFFSET)\b|(?<![?$:])\b(?:RAND|NOW|UUID|STRUUID|BNODE|SAMPLE|GROUP_CONCAT)\b(?:\s|#[^\r\n]*[\r\n])*\(/i.test(text),
    "Story queries must be local and deterministic (no federation, dataset selection, row thinning or generated/random/time labels)");
  const prologue=/\s+|#[^\r\n]*|PREFIX\s+[\w.-]*:\s*<[^<>\s]*>|BASE\s+<[^<>\s]*>/iy;
  let start=0;
  while(prologue.exec(text)) start=prologue.lastIndex;
  assert(/^SELECT\b/i.test(text.slice(start)),"Expected a read-only fixture SELECT");
}
function typedTerm(term) {
  assert(term && typeof term.value==="string","SPARQL engine returned malformed RDF binding");
  if(term.type==="uri") return {type:"uri",value:term.value};
  assert.equal(term.type,"literal","Blank-node or unsupported result bindings cannot be pinned as stable story labels");
  const language=term["xml:lang"];
  assert(language===undefined || typeof language==="string" && language.length>0,"Invalid literal language");
  return {type:"literal",value:term.value,
    datatype:term.datatype??(language?rdfLangString:xsdString),...(language?{language}: {})};
}
// Canonicalize expected terms too, so JSON member order is not semantic.
// Require exact keys, values and datatype/lang, not arbitrary caller metadata.
export function canonicalBindings(rows) {
  assert(Array.isArray(rows),"Expected typed row array");
  return sortRows(rows.map(row=>{
    assert(row && typeof row==="object" && !Array.isArray(row),"Expected typed row object");
    return Object.fromEntries(Object.entries(row).map(([variable,term])=>{
      assert(term && typeof term==="object" && typeof term.value==="string","Expected exact RDF binding");
      const keys=Object.keys(term).sort(compareStrings);
      if(term.type==="uri") {
        assert.deepEqual(keys,["type","value"]);return [variable,{type:"uri",value:term.value}];
      }
      assert.equal(term.type,"literal","Expected URI or literal binding");
      const language=term.language;
      assert(typeof term.datatype==="string"&&term.datatype,"Expected explicit RDF datatype");
      if(language!==undefined) {
        assert.equal(term.datatype,rdfLangString);assert(typeof language==="string"&&language);
        assert.deepEqual(keys,["datatype","language","type","value"]);
      } else {
        assert.notEqual(term.datatype,rdfLangString);
        assert.deepEqual(keys,["datatype","type","value"]);
      }
      return [variable,{type:"literal",value:term.value,datatype:term.datatype,...(language?{language}: {})}];
    }));
  }));
}
export function lexicalBindings(rows) {
  return sortRows(rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,term])=>[key,term.value]))));
}
export function typedQueryRows(store,text) {
  assertDeterministicStoryQuery(text);
  const result=JSON.parse(store.query(text,{results_format:"json"}));
  assert(Array.isArray(result.results?.bindings),"Expected explicit SELECT bindings");
  const terms=canonicalBindings(result.results.bindings.map(row=>Object.fromEntries(Object.entries(row).map(([key,term])=>[key,typedTerm(term)]))));
  return {rows:lexicalBindings(terms),bindings:terms};
}
