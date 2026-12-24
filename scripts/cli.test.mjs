import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import fs from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {formatCliError,parseFlags,summarizeIndustry} from "./cli.mjs";
import {EXAMPLES,runExample} from "./run.mjs";
import {runAgent,makeHost} from "../patterns/governed-ai-agent/run.mjs";
import {runRelational} from "../patterns/relational-first/run.mjs";
const root=fileURLToPath(new URL("..",import.meta.url));
const q="Which approved manual is associated with work order WO-17?";
const json=value=>JSON.parse(JSON.stringify(value));
const invoke=(file,args=[],cwd=root)=>spawnSync(process.execPath,[file,...args],{
  cwd,encoding:"utf8",maxBuffer:2*1024*1024,env:{...process.env,T2K_DEMO_PG_URL:""}
});
test("every industry summary shows diagnostic status, proof, replay and both SHACL states",async()=>{
  for(const slug of EXAMPLES){
    const report=await runExample(slug),s=summarizeIndustry(report);
    assert(s.includes(report.title));
    assert(s.includes("authorization: not_authorized"));
    assert(s.includes("SHACL baseline:")&&s.includes("SHACL counterexample:"));
    assert(s.includes("Core inferred (not asserted):")&&s.includes("changed graph rejected=true"));
    assert(s.includes("NONCONFORMANT")===(!report.shapesBefore.conforms||!report.shapesAfter.conforms));
    assert(s.includes("not a business decision"));
    for(const query of report.queries)assert(s.includes(query.file));
  }
});
test("default and explicit JSON CLI outputs preserve exact report shape and contents",async()=>{
  for(const flags of [[],["--json"]]){
    const result=invoke("scripts/run.mjs",["automotive",...flags]);assert.equal(result.status,0,result.stderr);
    assert.deepEqual(JSON.parse(result.stdout),await runExample("automotive"));
    const agent=invoke("scripts/pattern-cli.mjs",["agent",...flags]);assert.equal(agent.status,0,agent.stderr);
    assert.deepEqual(JSON.parse(agent.stdout),json(runAgent(q,makeHost())));
    const rel=invoke("scripts/pattern-cli.mjs",["relational",...flags]);assert.equal(rel.status,0,rel.stderr);
    assert.deepEqual(JSON.parse(rel.stdout),json(await runRelational()));
  }
});
test("CLI summaries distinguish unknown, local shape failure and inferred relationship",()=>{
  const industry=invoke("scripts/run.mjs",["automotive","--summary"]);
  assert.equal(industry.status,0,industry.stderr);
  assert.match(industry.stdout,/ASSEMBLY-300.*lot=UNKNOWN \(unbound\)/);
  assert.match(industry.stdout,/NONCONFORMANT.*1 violation/);
  assert.match(industry.stdout,/NONCONFORMANT.*2 violation/);
  const rel=invoke("scripts/pattern-cli.mjs",["relational","--summary"]);
  assert.equal(rel.status,0,rel.stderr);assert.match(rel.stdout,/46027.*UNKNOWN \(SQL NULL/);assert.match(rel.stdout,/46041.*11.8 °C/);
  assert.match(rel.stdout,/schema drift=quarantined/);assert.match(rel.stdout,/old receipt rejected=true/);
  const agent=invoke("scripts/pattern-cli.mjs",["agent","--summary"]);
  assert.equal(agent.status,0,agent.stderr);assert.match(agent.stdout,/status: answered/i);assert.match(agent.stdout,/manualId=M-17/);
  assert.match(agent.stdout,/Selected source citations \(4\)/);assert.match(agent.stdout,/inferred association \(not approval\)/);
});
test("missing-approval challenge uses actual abstaining variant without exposing answer or proof",()=>{
  const raw=invoke("scripts/pattern-cli.mjs",["agent","--challenge","missing"]);assert.equal(raw.status,0,raw.stderr);
  assert.deepEqual(JSON.parse(raw.stdout),json(runAgent(q,makeHost({variant:"missing"}))));
  const s=invoke("scripts/pattern-cli.mjs",["agent","--challenge","missing","--summary"]);assert.equal(s.status,0,s.stderr);
  assert.match(s.stdout,/Status: abstain/);assert.match(s.stdout,/needs_review/);assert.match(s.stdout,/Answer: none/);
  assert.match(s.stdout,/manual.approved/);assert.match(s.stdout,/Original receipt against changed graph: REJECTED/);
  assert.doesNotMatch(s.stdout,/manualId=M-17|Core inferred association|synthetic:\/\//);
});
test("invalid CLI inputs fail clearly before execution",()=>{
  for(const [file,args] of [
    ["scripts/run.mjs",[]],["scripts/run.mjs",["unknown"]],["scripts/run.mjs",["automotive","--bad"]],
    ["scripts/run.mjs",["automotive","--summary","--json"]],["scripts/run.mjs",["automotive","finance"]],
    ["scripts/pattern-cli.mjs",["agent","--challenge","nope"]],["scripts/pattern-cli.mjs",["agent",q,"--challenge","missing"]],
    ["scripts/pattern-cli.mjs",["relational","--challenge","missing"]],["scripts/pattern-cli.mjs",["agent","--summary","--summary"]]
  ]){
    const result=invoke(file,args);assert.equal(result.status,2,result.stderr);assert.match(result.stderr,/Usage:/);assert.equal(result.stdout,"");
  }
});
test("real edited local files cause nonzero error with named artifact and safe next action",async()=>{
  // Copy only the necessary code and local fixtures to an isolated scratch folder;
  // shared Node package is read-only via a symlink, no production state changed.
  const scratch=await fs.mkdtemp(path.join(tmpdir(),"t2k-cli-error-"));
  try{
    for(const f of ["package.json","snapshot-lock.json"])await fs.copyFile(path.join(root,f),path.join(scratch,f));
    for(const d of ["scripts","examples","patterns"])await fs.cp(path.join(root,d),path.join(scratch,d),{recursive:true});
    await fs.symlink(path.join(root,"node_modules"),path.join(scratch,"node_modules"),"junction");
    const industry=path.join(scratch,"examples/pharma/case-data.json");await fs.appendFile(industry,"\n");
    const bad=invoke("scripts/run.mjs",["pharma","--summary"],scratch);
    assert.equal(bad.status,1,bad.stderr);assert.equal(bad.stdout,"");
    assert.match(bad.stderr,/Released snapshot input changed: case-data.json/);assert.match(bad.stderr,/Expected:.*[a-f0-9]{64}/);
    assert.match(bad.stderr,/Actual:.*[a-f0-9]{64}/);assert.match(bad.stderr,/Re-pin only after reviewing/);
    const relational=path.join(scratch,"patterns/relational-first/question.sql");await fs.appendFile(relational,"\n");
    const rel=invoke("scripts/pattern-cli.mjs",["relational","--summary"],scratch);
    assert.equal(rel.status,1,rel.stderr);assert.equal(rel.stdout,"");assert.match(rel.stderr,/Reviewed pattern input changed: question.sql/);
    assert.match(rel.stderr,/Expected:/);assert.match(rel.stderr,/Actual:/);
    const noReview=invoke("patterns/relational-first/pin-fixture.mjs",[],scratch);assert.notEqual(noReview.status,0);
    const pin=invoke("patterns/relational-first/pin-fixture.mjs",["--reviewed"],scratch);assert.equal(pin.status,0,pin.stderr);
    assert.match(pin.stdout,/NOT validation of SQL outputs/);
    const reviewed=invoke("scripts/pattern-cli.mjs",["relational","--summary"],scratch);
    assert.equal(reviewed.status,0,reviewed.stderr);assert.match(reviewed.stdout,/PASSED reviewed fixture assertions/);
  }finally{await fs.rm(scratch,{recursive:true,force:true});}
});
test("error messaging and command parser reject control injection and redact a scratch connection URI",()=>{
  const error=Object.assign(new Error("query failed postgresql://user:password@127.0.0.1:5432/demo"),{actual:"\u001b[31m",expected:"value"});
  const safe=formatCliError("Relational",error);
  assert(!safe.includes("password"));assert(!safe.includes("\u001b"));
  assert.throws(()=>parseFlags(["--summary","--json"]));
});

test("documented new synthetic template exercise updates display and typed rows together",async()=>{
  const scratch=await fs.mkdtemp(path.join(tmpdir(),"t2k-template-review-"));
  try{
    for(const f of ["package.json","snapshot-lock.json"])await fs.copyFile(path.join(root,f),path.join(scratch,f));
    for(const d of ["scripts","examples"])await fs.cp(path.join(root,d),path.join(scratch,d),{recursive:true});
    await fs.symlink(path.join(root,"node_modules"),path.join(scratch,"node_modules"),"junction");
    const dir=path.join(scratch,"examples/my-lot");
    await fs.cp(path.join(scratch,"examples/automotive"),dir,{recursive:true});
    const run=path.join(scratch,"scripts/run.mjs");
    await fs.writeFile(run,(await fs.readFile(run,"utf8")).replace('"automotive","retail-cpg"','"my-lot","automotive","retail-cpg"'));
    for(const name of ["fixture.ttl","example.json","query-bindings.json","README.md"]){
      const f=path.join(dir,name);await fs.writeFile(f,(await fs.readFile(f,"utf8")).replaceAll("ASSEMBLY-400","ASSEMBLY-401"));
    }
    const pin=invoke("scripts/pin-snapshots.mjs",["--reviewed"],scratch);
    assert.equal(pin.status,0,pin.stderr);
    const result=invoke("scripts/run.mjs",["my-lot","--summary"],scratch);
    assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/ASSEMBLY-401.*LOT-B/);
    assert.doesNotMatch(result.stdout,/ASSEMBLY-400/);
    assert.match(result.stdout,/ASSEMBLY-300.*UNKNOWN/);assert.match(result.stdout,/changed graph rejected=true/);
  }finally{await fs.rm(scratch,{recursive:true,force:true});}
});
