import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {CORE_VERSION,CREATE_T2K_VERSION,MCP_VERSION} from "./core-release.mjs";

const root=fileURLToPath(new URL("..",import.meta.url));
const read=name=>fs.readFile(path.join(root,name),"utf8");
const version="(\\d+\\.\\d+\\.\\d+(?:-[a-z]+\\.\\d+)?)";
// "@t2kai/core@1.2.3", "@t2kai/core/v/1.2.3", "core-v1.2.3", "Core 1.2.3", "Core **1.2.3**"
const mentions=[
  [new RegExp("@t2kai/core(?:@|/v/)"+version,"g"),CORE_VERSION],
  [new RegExp("\\bcore-v"+version,"g"),CORE_VERSION],
  [new RegExp("\\bCore\\s+[*`]*v?"+version,"g"),CORE_VERSION],
  [new RegExp("@t2kai/mcp(?:@|/v/)"+version,"g"),MCP_VERSION],
  [new RegExp("\\bcreate-t2k(?:@|/v/)"+version,"g"),CREATE_T2K_VERSION],
];
function otherReleases(text) {
  return mentions.flatMap(([pattern,expected])=>[...text.matchAll(pattern)].filter(m=>m[1]!==expected).map(m=>m[0]));
}
async function textFiles(directory="") {
  const found=[];
  for(const entry of await fs.readdir(path.join(root,directory),{withFileTypes:true})) {
    const name=path.posix.join(directory,entry.name);
    if(entry.isDirectory()) { if(!["node_modules",".git"].includes(entry.name)) found.push(...await textFiles(name)); }
    else if(/\.(?:md|mjs|js|json|ttl|rq|yml|py|txt)$/.test(entry.name)&&entry.name!=="package-lock.json") found.push(name);
  }
  return found;
}

test("package.json, the lockfile and the installed package are the reviewed Core release",async()=>{
  assert.equal(JSON.parse(await read("package.json")).dependencies["@t2kai/core"],CORE_VERSION);
  const lock=JSON.parse(await read("package-lock.json")).packages;
  assert.equal(lock[""].dependencies["@t2kai/core"],CORE_VERSION);
  assert.equal(lock["node_modules/@t2kai/core"].version,CORE_VERSION);
  assert.equal(JSON.parse(await read("node_modules/@t2kai/core/package.json")).version,CORE_VERSION);
});

test("a mention of another release is found in each usual spelling",()=>{
  for(const text of ["`@t2kai/core@0.0.1`","npmjs.com/package/@t2kai/core/v/0.0.1","blob/core-v0.0.1/docs","Core 0.0.1","Core **0.0.1**","@t2kai/core@"+CORE_VERSION+"-rc.1","@t2kai/mcp@0.0.1","npx create-t2k@0.0.1 my-loop"])
    assert.equal(otherReleases(text).length,1,text);
  assert.deepEqual(otherReleases("@t2kai/core@"+CORE_VERSION+", Core "+CORE_VERSION+", @t2kai/mcp@"+MCP_VERSION+", create-t2k@"+CREATE_T2K_VERSION),[]);
});

test("no code or text names another release",async()=>{
  const files=(await textFiles()).filter(name=>name!=="scripts/core-release.test.mjs");
  assert(files.includes("README.md")&&files.length>50);
  const problems=[];
  for(const name of files) for(const mention of otherReleases(await read(name))) problems.push(name+": "+mention);
  assert.deepEqual(problems,[]);
});
