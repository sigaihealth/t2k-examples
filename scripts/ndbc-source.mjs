// Apache-2.0. Validate the selected frozen NOAA row structure and internally
// consistent source attribution. Not a remote fetch, signature or scientific QC.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {exactNumeric} from "./exact-numeric.mjs";
const decimal="http://www.w3.org/2001/XMLSchema#decimal";
const hash=value=>createHash("sha256").update(value).digest("hex");
function utc(value) {
  return typeof value==="string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString()===value.replace("Z",".000Z");
}
export function checkNdbcRow(row) {
  assert(row&&typeof row==="object"&&typeof row.station==="string"&&/^\d{5}$/.test(row.station),"Source projection invalid station identifier");
  assert.equal(row.source,"https://www.ndbc.noaa.gov/data/realtime2/"+row.station+".txt","Source projection station/row source mismatch");
  assert.equal(row.stationPage,"https://www.ndbc.noaa.gov/station_page.php?station="+row.station,"Source projection station page mismatch");
  assert(typeof row.stationLabel==="string"&&!!row.stationLabel.trim(),"Source projection missing station label");
  for(const key of ["header","unitHeader","rawLine"]) assert(typeof row[key]==="string"&&row[key].length>0&&row[key].length<=4096&&!/[\r\n]/.test(row[key]),"Source projection malformed frozen row");
  assert(row.header.startsWith("#")&&row.unitHeader.startsWith("#"),"Source projection invalid header");
  const headers=row.header.slice(1).trim().split(/\s+/),units=row.unitHeader.slice(1).trim().split(/\s+/),cols=row.rawLine.trim().split(/\s+/);
  assert(headers.length===units.length&&headers.length===cols.length&&new Set(headers).size===headers.length,
    "Source projection header/row widths or duplicate column names differ");
  assert.deepEqual(headers.slice(0,5),["YY","MM","DD","hh","mm"],"Source projection timestamp fields differ");
  assert.deepEqual(units.slice(0,5),["yr","mo","dy","hr","mn"],"Source projection timestamp units differ");
  const i=headers.indexOf("WTMP");
  assert(i>=0&&units[i]==="degC"&&row.unit==="degC"&&cols[i]===row.rawWTMP,"Source projection raw field or unit differs");
  const timestamp=cols.slice(0,5).join("|").replace(/^(\d{4})\|(\d{2})\|(\d{2})\|(\d{2})\|(\d{2})$/,"$1-$2-$3T$4:$5:00Z");
  assert(utc(timestamp)&&timestamp===row.utc,"Source projection raw timestamp differs");
  let temperature=null;
  if(row.rawWTMP!=="MM") {
    // Core's teaching mapping accepts JSON numbers. Reject decimal inputs
    // that cannot survive this explicit number conversion exactly.
    const canonical=exactNumeric(row.rawWTMP,decimal);
    temperature=Number(row.rawWTMP);
    assert(Number.isFinite(temperature)&&exactNumeric(String(temperature),decimal)===canonical,
      "Source projection temperature cannot be mapped without rounding");
  }
  return {station_id:row.station,display_name:row.stationLabel,reported_at:timestamp,raw_wtmp:row.rawWTMP,
    temperature_c:temperature,source_url:row.source,raw_row_sha256:hash(row.header+"\n"+row.unitHeader+"\n"+row.rawLine)};
}
export function checkNdbcSnapshot(fixture) {
  assert(fixture&&Array.isArray(fixture.rows)&&fixture.rows.length>0&&utc(fixture.retrievedUTC),"Source projection invalid frozen snapshot");
  const rows=fixture.rows.map(checkNdbcRow);
  const keys=rows.map(r=>r.station_id+"@"+r.reported_at);
  assert(new Set(keys).size===keys.length,"Source projection duplicate report identity");
  assert(rows.every(r=>Date.parse(r.reported_at)<=Date.parse(fixture.retrievedUTC)),"Source projection report is later than observed snapshot");
  return rows;
}
