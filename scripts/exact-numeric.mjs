// Apache-2.0. Exact value comparison for the integer/decimal RDF subset;
// do not coerce unbounded source digits through JavaScript Number.
import assert from "node:assert/strict";
const XSD="http://www.w3.org/2001/XMLSchema#";
export function exactNumeric(value,datatype) {
  if(typeof value==="number") {
    assert(datatype===XSD+"integer"&&Number.isSafeInteger(value),
      "Source projection numeric values must be decimal strings or safe integer JSON numbers");
    value=String(value);
  }
  assert(typeof value==="string","Source projection numeric value is not a string");
  if(datatype===XSD+"integer"){
    assert(/^[+-]?\d+$/.test(value),"Source projection invalid integer lexical value");
    return BigInt(value).toString();
  }
  assert.equal(datatype,XSD+"decimal","Source projection unsupported numeric datatype");
  assert(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value),"Source projection invalid decimal lexical value");
  const sign=value.startsWith("-")?"-":"";
  const [whole="",fraction=""]=value.replace(/^[+-]/,"").split(".");
  const integral=whole.replace(/^0+/,"")||"0", decimal=fraction.replace(/0+$/,"");
  const zero=integral==="0"&&!decimal;
  return (zero?"":sign)+integral+(decimal?"."+decimal:"");
}
