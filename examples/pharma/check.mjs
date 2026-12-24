import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const fixture=JSON.parse(readFileSync(new URL('case-data.json',import.meta.url),'utf8'));
function reconcile(rows){
  const products=new Map(), conflicts=[];
  for(const row of rows){
    const key=[row.productNdc,row.splId].join('|');
    if(!row.productNdc||!row.splId||!row.dosageForm||!row.strength){conflicts.push({key,reason:'missing required evidence'});continue;}
    const value=[row.dosageForm,row.strength].join('|');
    if(products.has(key)&&products.get(key)!==value)conflicts.push({key,reason:'same product version with conflicting attributes'});
    else products.set(key,value);
  }
  return conflicts.length?{status:'needs_review',productCount:null,conflicts}:{status:'complete',productCount:products.size,conflicts:[]};
}
const rows=fixture.observedRecords;
assert.equal(new Set(rows.map(r=>r.brand)).size,1);
assert.equal(new Set(rows.map(r=>r.strength)).size,1);
assert.deepEqual(rows[0].unii,rows[1].unii);
assert.deepEqual(rows[0].rxcui,rows[1].rxcui);
assert.equal(reconcile(rows).productCount,2);
assert.equal(new Set(rows.flatMap(r=>r.packageNdcs)).size,4);
assert.equal(reconcile([...rows,fixture.fictionalConflict]).status,'needs_review');
const missing=structuredClone(rows);delete missing[0].strength;
assert.equal(reconcile(missing).productCount,null);
console.log(JSON.stringify({publicData:{sharedBrand:rows[0].brand,productVersions:2,distinctPackageNDCs:4},fictionalConflict:reconcile([...rows,fixture.fictionalConflict]),missingEvidence:'needs_review'},null,2));
