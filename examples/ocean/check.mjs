import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const data=JSON.parse(readFileSync(new URL('./case-data.json',import.meta.url),'utf8'));
function decide(row){
  const columns=row.header.replace(/^#/,'').trim().split(/\s+/);
  const values=row.rawLine.trim().split(/\s+/);
  const units=row.unitHeader.replace(/^#/,'').trim().split(/\s+/);
  const i=columns.indexOf('WTMP');
  assert.equal(columns.length,values.length);
  assert.equal(units.length,columns.length);
  assert.equal(row.rawWTMP,values[i]);
  assert.equal(row.unit,units[i]);
  assert.equal(row.utc,`${values[0]}-${values[1]}-${values[2]}T${values[3]}:${values[4]}:00Z`);
  if (values[i]==='MM'||units[i]!=='degC'||!Number.isFinite(Number(values[i]))) return {station:row.station,status:'unknown'};
  return {station:row.station,status:'complete for presence check',temperatureC:Number(values[i])};
}
const out=data.rows.map(decide);
assert.deepEqual(out,[{station:'46041',status:'complete for presence check',temperatureC:11.8},{station:'46027',status:'unknown'}]);
console.log(JSON.stringify(out,null,2));
console.log('PASS: 1/2 records contains reported temperature; absent remains unknown; no scientific QC or operational conclusion.');
