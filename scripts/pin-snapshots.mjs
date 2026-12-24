// Review source attribution, projections, shapes, queries and expected outputs
// before deliberately refreshing the fixture lock. Never run automatically.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
assert.deepEqual(process.argv.slice(2),["--reviewed"],"Usage: npm run pin:snapshots -- --reviewed (after intentional source and expected-result review)");
const folders=(await fs.readdir(path.join(root,"examples"),{withFileTypes:true})).filter(d=>d.isDirectory()).map(d=>d.name).sort();
const examples={};
for(const slug of folders){
  const dir=path.join(root,"examples",slug),pins={};
  for(const entry of (await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
    if(!/\.(json|ttl|rq)$/.test(entry.name))continue; // authored data, source facts, manifest, result/source JSON, model, shape, query
    assert(entry.isFile()&&!entry.isSymbolicLink(),"Expected ordinary input file: "+entry.name);
    pins[entry.name]=createHash("sha256").update(await fs.readFile(path.join(dir,entry.name))).digest("hex");
  }
  assert(pins["example.json"],"Missing example manifest: "+slug);
  examples[slug]=pins;
}
await fs.writeFile(path.join(root,"snapshot-lock.json"),JSON.stringify({format:"t2k.example-snapshot.v1",examples},null,2)+"\n");
console.log("Pinned "+folders.length+" reviewed local example snapshots. This is not a signature or proof of source authenticity.");
