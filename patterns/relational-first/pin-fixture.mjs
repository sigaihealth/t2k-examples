// Deliberate local teaching fixture pin; never invoked by the runner or tests
// automatically. Review source/SQL/mapping semantics and expected cases first.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {parseOntologyPackManifest,canonicalSourceMappingHash} from "@t2kai/core";
import {compileOntologyPackSet} from "@t2kai/core/compiler";
import {checkNdbcSnapshot} from "../../scripts/ndbc-source.mjs";
assert.deepEqual(process.argv.slice(2),["--reviewed"],"Usage: npm run pattern:relational:pin -- --reviewed (only after reviewing source, SQL, mapping, and expected cases)");
const files=["case-data.json","schema.sql","question.sql","ontology-pack.json","ontology.ttl","shapes.ttl","presence.rq"];
const bytes=Object.fromEntries(files.map(f=>[f,readFileSync(new URL(f,import.meta.url))]));
const text=f=>new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes[f]);
checkNdbcSnapshot(JSON.parse(text("case-data.json")));
const pack=JSON.parse(text("ontology-pack.json")),parsed=parseOntologyPackManifest(pack);
assert(parsed,"Invalid ontology pack");
const compiled=compileOntologyPackSet({manifests:[pack],roots:[{ontologyId:parsed.ontologyId,version:parsed.ontologyVersion}],mode:"deployment"});
assert.equal(compiled.status,"valid",JSON.stringify(compiled.diagnostics));
const mapping=compiled.definitions.find(d=>d.definitionKind==="source_mapping"&&d.localId==="sql_observation_v1")?.body;
assert(mapping?.fieldMappings?.length,"Reviewed SQL observation mapping is missing");
const lock={version:1,meaning:"reviewed local teaching snapshot, not a signature",mappingHash:canonicalSourceMappingHash(mapping),sha256:Object.fromEntries(files.map(f=>[f,createHash("sha256").update(bytes[f]).digest("hex")]))};
writeFileSync(new URL("fixture-lock.json",import.meta.url),JSON.stringify(lock,null,2)+"\n");
console.log("Re-pinned the reviewed local relational fixture and mapping. This is NOT validation of SQL outputs or proof of source truth. Review the diff, run npm run pattern:relational -- --summary, and npm test before accepting.");
