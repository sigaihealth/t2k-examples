import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const d=JSON.parse(readFileSync(new URL('case-data.json',import.meta.url),'utf8'));
const {publicEntity:e,fictionalScenario:s}=d;
function gross(rows){
  const facts=new Map();
  for(const r of rows){
    if(r.cik!==e.cik||!r.positionId||r.currency!=='USD'||r.asOf!==s.asOf||!Number.isSafeInteger(r.amount)||r.amount<0)return {status:'needs_review',value:null};
    const key=r.positionId;
    const v=[r.cik,r.amount,r.currency,r.asOf].join('|');
    if(facts.has(key)&&facts.get(key).key!==v)return {status:'needs_review',value:null};
    facts.set(key,{key:v,amount:r.amount});
  }
  return {status:'complete',value:[...facts.values()].reduce((sum,r)=>sum+r.amount,0),uniquePositions:facts.size};
}
const naive=s.rows.reduce((sum,r)=>sum+r.amount,0);
assert.equal(naive,3200000);
assert.deepEqual(gross(s.rows),{status:'complete',value:2000000,uniquePositions:2});
assert.equal(gross([...s.rows,s.conflict]).status,'needs_review');
assert.equal(gross(s.rows.map((r,i)=>i===0?{...r,cik:'0000000000'}:r)).value,null);
assert.equal(gross(s.rows.map((r,i)=>i===0?{...r,currency:'EUR'}:r)).value,null);
const assets=e.facts[0].value-e.facts[1].value;
assert.equal(assets,45307);
console.log(JSON.stringify({publicFacts:{assetsChangeUSDmillions:assets},fictionalScenario:{naiveUSD:naive,reconciled:gross(s.rows),conflictingRow:gross([...s.rows,s.conflict])}},null,2));
