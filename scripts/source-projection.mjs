// Compare selected documented fields to the asserted local projection. This is
// not an importer, source authentication, independent extraction, or completeness check.
import assert from "node:assert/strict";
import {exactNumeric} from "./exact-numeric.mjs";
import {checkNdbcSnapshot} from "./ndbc-source.mjs";
const XSD="http://www.w3.org/2001/XMLSchema#", RDF="http://www.w3.org/1999/02/22-rdf-syntax-ns#";
const PROV="http://www.w3.org/ns/prov#wasDerivedFrom";
export function checkSourceProjection(slug,quads,verified){
  const source=name=>JSON.parse(verified.get(name));
  let checks=0;
  function terms(s,p){
    return quads.filter(q=>q.subject.termType==="NamedNode"&&q.subject.value===s&&q.predicate.value===p).map(q=>q.object);
  }
  function exact(s,p,expected,{iri=false,type=XSD+"string",numeric=false}={}){
    const rows=terms(s,p);
    assert.equal(rows.length,expected.length,"Source projection cardinality differs: "+s+" "+p);
    const norm=rows.map(t=>{
      assert.equal(t.termType,iri?"NamedNode":"Literal","Source projection term kind differs: "+p);
      if(!iri){assert.equal(t.datatype.value,type,"Source projection datatype differs: "+p);assert.equal(t.language,"");}
      return numeric?exactNumeric(t.value,type):t.value;
    });
    assert.deepEqual(norm.sort(),expected.map(v=>numeric?exactNumeric(v,type):String(v)).sort(),"Source projection value differs: "+s+" "+p);
    checks++;
  }
  function typed(s,cls){assert(terms(s,RDF+"type").some(t=>t.termType==="NamedNode"&&t.value===cls),"Source projection missing type "+cls);checks++;}
  function count(cls,n){assert.equal(quads.filter(q=>q.predicate.value===RDF+"type"&&q.object.value===cls&&q.object.termType==="NamedNode").length,n,"Projection class cardinality differs: "+cls);checks++;}
  const iri={iri:true},date={type:XSD+"date"},dateTime={type:XSD+"dateTime"},integer={type:XSD+"integer",numeric:true},decimal={type:XSD+"decimal",numeric:true};
  const value=(s,p,v,o)=>exact(s,p,v===null||v===undefined?[]:[v],o);
  if(slug==="pharma"){
    const d=source("case-data.json"),ns="https://example.org/t2k/pharma-story/";
    count(ns+"PublicListing",d.observedRecords.length);
    for(const r of d.observedRecords){
      const p=ns+"listing/"+r.productId;typed(p,ns+"PublicListing");
      for(const k of ["productNdc","splId","splSetId","brand","labeler","strength","dosageForm","sourceLastUpdated","responseSha256"])value(p,ns+k,r[k]);
      value(p,ns+"source",r.sourceUrl,iri);value(p,ns+"checked",r.checkedUtc,date);
      exact(p,ns+"route",r.route);exact(p,ns+"rxcui",r.rxcui);
      exact(p,ns+"ingredient",r.unii.map(id=>ns+"ingredient/"+id),iri);
      exact(p,ns+"package",r.packageNdcs.map(id=>ns+"package/"+id),iri);
      for(const id of r.unii){const s=ns+"ingredient/"+id;typed(s,ns+"Ingredient");value(s,ns+"unii",id);value(s,ns+"name",r.activeIngredient);}
      for(const id of r.packageNdcs){const s=ns+"package/"+id;typed(s,ns+"Package");value(s,ns+"packageNdc",id);}
    }
  } else if(slug==="finance"){
    const d=source("case-data.json"),e=d.publicEntity,ns="https://example.org/t2k/finance-story/",f=ns+"public/filer/"+e.cik;
    count(ns+"PublicFiler",1);typed(f,ns+"PublicFiler");
    for(const k of ["legalName","cik","ticker","accession"])value(f,ns+k,e[k]);
    for(const k of ["checkedUtc","filed","reportPeriodEnd"])value(f,ns+k,e[k],date);
    value(f,ns+"source",e.filingIndex,iri);count(ns+"PublicReportedFact",e.facts.length);
    exact(f,ns+"reportedFact",e.facts.map((_,i)=>ns+"public/fact/"+(i+1)),iri);
    e.facts.forEach((r,i)=>{const s=ns+"public/fact/"+(i+1);typed(s,ns+"PublicReportedFact");
      for(const k of ["concept","unit","locator"])value(s,ns+k,r[k]);value(s,ns+"value",r.value,integer);
      value(s,ns+"source",e.filingDocument,iri);for(const k of ["asOf","periodEnd"])value(s,ns+k,r[k],date);
    });
    const rows=d.fictionalScenario.rows,ids=[...new Set(rows.map(r=>r.positionId))];count(ns+"FictionalPosition",ids.length);count(ns+"FictionalObservation",rows.length);
    for(const id of ids){
      const p=ns+"fictional/position/"+id,rs=rows.filter(r=>r.positionId===id);
      typed(p,ns+"FictionalPosition");
      exact(p,ns+"observation",rs.map(r=>ns+"fictional/observation/"+r.source+"/"+r.row),iri);
      for(const r of rs){
        const o=ns+"fictional/observation/"+r.source+"/"+r.row;typed(o,ns+"FictionalObservation");
        for(const k of ["source","row","displayName"])value(o,ns+k,r[k]);
        for(const n of [p,o]){
          for(const k of ["positionId","currency"])value(n,ns+k,r[k]);
          value(n,ns+"assumedCounterpartyCik",r.cik);value(n,ns+"amount",r.amount,integer);value(n,ns+"asOf",r.asOf,date);
        }
      }
    }
  } else if(slug==="ocean"){
    const d=source("case-data.json"),ns="https://t2k.ai/examples/ndbc/",sosa="http://www.w3.org/ns/sosa/",qudt="http://qudt.org/schema/qudt/";
    checkNdbcSnapshot(d);
    count(ns+"TemperatureReport",d.rows.length);
    for(const r of d.rows){
      const s=ns+"report"+r.station;typed(s,ns+"TemperatureReport");
      value(s,ns+"stationId",r.station);value(s,ns+"rawWTMP",r.rawWTMP);value(s,sosa+"resultTime",r.utc,dateTime);value(s,PROV,r.source,iri);
      const known=r.rawWTMP!=="MM",result=ns+"result"+r.station;
      value(s,sosa+"hasResult",known?result:null,iri);
      if(known){value(result,qudt+"numericValue",r.rawWTMP,decimal);value(result,qudt+"unit","http://qudt.org/vocab/unit/DEG_C",iri);}
    }
  } else if(slug==="payer"){
    const d=source("source-facts.json"),ns="https://example.org/t2k/healthcare-story/",e=d.observations.eligibilityExample,c=d.observations.claimExample;
    const p=ns+e.resourceId+"-"+e.categoryCode,q=ns+c.resourceId;
    count(ns+"ReportedBenefitAllowance",1);count(ns+"ReportedClaimOutcome",1);
    typed(p,ns+"ReportedBenefitAllowance");typed(q,ns+"ReportedClaimOutcome");
    for(const k of ["categoryCode","network","unit","term"])value(p,ns+k,e[k]);
    value(p,ns+"categorySystem",e.categorySystem,iri);value(p,ns+"allowedAmount",e.allowedMoney.value,decimal);value(p,ns+"currency",e.allowedMoney.currency);
    assert.equal(e.usedMoney,null);exact(p,ns+"usedAmount",[]);value(p,ns+"sourcePath",e.allowedMoney.pointer);value(p,ns+"sourceDate",e.resourceCreatedDate,date);
    value(p,PROV,d.sources.find(x=>x.id===e.source).url,iri);
    value(q,ns+"sourceDate",c.resourceCreatedDate,date);value(q,ns+"paymentDate",c.paymentDate,date);value(q,PROV,d.sources.find(x=>x.id===c.source).url,iri);
    value(q,ns+"totalBenefitAmount",c.totalBenefitMoney.value,decimal);value(q,ns+"paymentAmount",c.paymentMoney.value,decimal);
    assert.equal(c.totalBenefitMoney.currency,c.paymentMoney.currency);value(q,ns+"currency",c.paymentMoney.currency);value(q,ns+"lineReasonCode",c.lineBenefitReason.code);
  } else if(slug==="utility"){
    const d=source("source-facts.json"),ns="https://example.org/t2k/energy-story/",e=d.observations;
    count(ns+"PublishedCapacityObservation",e.rows.length);
    for(const r of e.rows){
      const s=ns+r.id;typed(s,ns+"PublishedCapacityObservation");
      value(s,PROV,d.sources.find(x=>x.id===e.source).url,iri);
      value(s,ns+"sourceRow",r.rowLabel);value(s,ns+"facilityScope",r.facilityScope);value(s,ns+"referenceYear",e.referenceYear,integer);
      value(s,ns+"sourceRelease",d.sources.find(x=>x.id===e.source).releaseDate,date);
      value(s,ns+"capacityUnit",e.unitCapacity);value(s,ns+"estimateStatus",r.status);
      for(const k of ["nameplateMw","netSummerMw","netWinterMw"])value(s,ns+k,r[k],decimal);
      value(s,ns+"generatorCount",r.generatorCount,integer);
    }
    const rs=d.syntheticAssetIdentityCounterexample.records;count(ns+"AssetMetadataRecord",rs.length);
    rs.forEach((r,i)=>{
      const s=ns+"fictional-asset-"+(i+1);typed(s,ns+"AssetMetadataRecord");value(s,ns+"sourceAuthority",r.authority);value(s,ns+"sourceObjectId",r.objectId);value(s,ns+"displayName",r.displayName);
    });
  }
  return checks?{status:"selected_source_fields_match_asserted_projection",checks}
    :{status:"separate_context_or_upstream_fixture_not_projected_by_shared_runner",checks:0};
}
