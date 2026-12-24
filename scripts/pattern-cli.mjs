// CLI entrypoint catches initialization/fixture errors too; underlying library
// functions and the legacy direct node entrypoints retain their raw JSON contract.
import assert from "node:assert/strict";
import {parseFlags,formatCliError,summarizeAgent,summarizeRelational} from "./cli.mjs";
const kind=process.argv[2];
let options;
try{
  if(kind!=="relational"&&kind!=="agent")throw Error("Unknown pattern");
  options=parseFlags(process.argv.slice(3),{allowPositionals:kind==="agent"?1:0,challenge:kind==="agent"});
}catch(e){
  console.error(e.message+"\nUsage: npm run pattern:"+ (kind==="agent"?"agent -- [question] [--summary|--json] [--challenge missing]":"relational -- [--summary|--json]"));process.exitCode=2;
}
if(options){
  try{
    let report,summary;
    if(kind==="relational"){
      const {runRelational}=await import("../patterns/relational-first/run.mjs");
      report=await runRelational({postgresUrl:process.env.T2K_DEMO_PG_URL});
      if(options.mode==="summary")summary=summarizeRelational(report);
    }else{
      const {makeHost,runAgent,verifyReceipt}=await import("../patterns/governed-ai-agent/run.mjs");
      const q=options.positional[0]||"Which approved manual is associated with work order WO-17?";
      const host=makeHost(options.variant?{variant:options.variant}:{});
      report=runAgent(q,host);
      // Recompute even for the raw challenge path, but preserve the public shape.
      const receiptReplayed=verifyReceipt(q,host,report);
      assert(receiptReplayed,"Agent receipt recomputation failed");
      let challenge;
      if(options.variant){
        const old=runAgent(q,makeHost());
        challenge={oldRejected:!verifyReceipt(q,host,old)};
        assert.equal(report.status,"abstain","Missing-approval challenge must abstain");
        assert(challenge.oldRejected,"Original receipt unexpectedly replayed after evidence removal");
      }
      if(options.mode==="summary")summary=summarizeAgent(report,{receiptReplayed,challenge});
    }
    console.log(options.mode==="summary"?summary:JSON.stringify(report,null,2));
  }catch(e){console.error(formatCliError("Pattern "+kind,e));process.exitCode=1;}
}
