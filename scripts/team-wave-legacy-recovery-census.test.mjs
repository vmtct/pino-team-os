import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {collectLegacyRecoverySnapshot,encodeLegacyRecoverySnapshot,createLegacyRecoveryReader,safeCensusMarker,parseLegacyRecoverySpecs,parseCensusFailureMarker} from './team-wave-legacy-recovery-census.mjs';
const shell=readFileSync(new URL('./assert-no-unresolved-recovery.sh',import.meta.url),'utf8');
const specs=[...shell.matchAll(/^\s*'([^'\n]+\.yml\|[^'\n]+)'$/gm)].map(m=>m[1]);
const parsed=parseLegacyRecoverySpecs(specs),sha='a'.repeat(40),base='/repos/vmtct/pino-team-os';
const run=(id,prefix,issue,{conclusion='failure',run_attempt=1}={})=>({id,status:'completed',event:'issues',display_title:prefix+issue+' @ '+sha,conclusion,run_attempt});
const pages=rows=>[{total_count:rows.length,workflow_runs:rows}];
function fixture(){
 const requests=[],active={now:0,max:0};
 const data=new Map(parsed.map(s=>[base+'/actions/workflows/'+s.workflow+'/runs?event=issues&status=completed&per_page=100',pages([])]));
 const wf=i=>base+'/actions/workflows/'+parsed[i].workflow+'/runs?event=issues&status=completed&per_page=100';
 const issue=i=>base+'/issues/'+i+'/comments?per_page=100';
 data.set(wf(0),pages([run(1,parsed[0].prefix,11),run(2,parsed[0].prefix,12,{conclusion:'skipped'}),run(3,parsed[0].prefix,13,{conclusion:'success'}),run(4,parsed[0].prefix,14,{conclusion:'success',run_attempt:2})]));
 data.set(wf(1),pages([run(5,parsed[1].prefix,11)]));
 for(const n of [11,12,14])data.set(issue(n),[[{id:n*10,user:{login:'github-actions[bot]'},body:'RECOVERY_ARMED\\nWorkflow run: 1\nWorkflow attempt: 1'},{id:n*10+1,user:{login:'human'},body:'not evidence'}]]);
 const readPages=async path=>{requests.push(path);active.now++;active.max=Math.max(active.now,active.max);try{await new Promise(r=>setImmediate(r));assert.ok(data.has(path),'unexpected read');return structuredClone(data.get(path));}finally{active.now--;}};
 return {data,wf,issue,requests,active,readPages,run:()=>collectLegacyRecoverySnapshot({specs,readPages})};
}
test('complete snapshot deduplicates issue reads but retains skipped and previous attempts',async()=>{
 const f=fixture(),s=await f.run();
 assert.equal(f.requests.length,9);assert.equal(f.requests.filter(p=>p===f.issue(11)).length,1);
 assert.deepEqual(s.comments.map(c=>c.issue),['11','12','14']);assert.equal(f.active.max,3);
 assert.equal(s.runs[0].pages[0].workflow_runs[1].conclusion,'skipped');assert.equal(s.runs[0].pages[0].workflow_runs[3].run_attempt,2);
 assert.equal(s.comments[0].pages[0].length,1);assert.match(s.comments[0].pages[0][0].body,/Workflow attempt: 1/);
 const pipe=encodeLegacyRecoverySnapshot(s);assert.equal(pipe.trimEnd().split('\n').length,9);assert.ok(!pipe.includes('not evidence'));
 assert.match(pipe,/comments\t11\t/);assert.match(shell,/armed_attempts=/);assert.match(shell,/WATCHDOG_RECOVERY_CONFIRMED/);
});
test('run pages cannot age out, drift or silently duplicate',async()=>{
 for(const bad of [[{total_count:1000,workflow_runs:[]}],[{total_count:2,workflow_runs:[run(1,parsed[0].prefix,11)]}],pages([run(1,parsed[0].prefix,11),run(1,parsed[0].prefix,11)]),[{total_count:0,workflow_runs:[]},{total_count:1,workflow_runs:[]}]]){
  const f=fixture();f.data.set(f.wf(0),bad);await assert.rejects(f.run(),e=>['RUN_PAGES','RUN_IDENTITY'].includes(e.reason));
 }
});
test('malformed eligible run identity holds rather than omitting history',async()=>{
 const f=fixture();f.data.set(f.wf(0),pages([{...run(1,parsed[0].prefix,11),display_title:parsed[0].prefix+'bad'}]));await assert.rejects(f.run(),e=>e.reason==='RUN_IDENTITY');
});
test('comment pagination rejects partial interior and duplicate ids',async()=>{
 for(const bad of [[],[[],[]],[[{id:1,user:{login:'github-actions[bot]'},body:'x'},{id:1,user:{login:'github-actions[bot]'},body:'y'}]],[[{id:1,user:{login:'github-actions[bot]'},body:{raw:'invalid'}}]]]){
  const f=fixture();f.data.set(f.issue(11),bad);await assert.rejects(f.run(),e=>e.reason==='COMMENT_PAGES');
 }
});
test('one bounded gateway retry only; GET scope and credential separation are exact',async()=>{
 let count=0;const path=base+'/issues/11/comments?per_page=100';
 const read=createLegacyRecoveryReader({env:{PATH:'fixture',GH_TOKEN:'fixture-gh',CF_API_TOKEN:'fixture-cf',PINO_GREENFIELD_FOUNDER_PASSWORD:'fixture-password'},wait:async()=>{},exec:async(cmd,args,opts)=>{
  assert.equal(cmd,'gh');assert.deepEqual(args,['api','--method','GET','--paginate','--slurp',path]);assert.equal(opts.env.GH_TOKEN,'fixture-gh');assert.equal(opts.env.CF_API_TOKEN,undefined);assert.equal(opts.env.PINO_GREENFIELD_FOUNDER_PASSWORD,undefined);assert.equal(opts.timeout,30000);
  if(++count===1)throw Object.assign(Error('sensitive fixture'),{stderr:'gh: upstream (HTTP 502)'});return {stdout:'[[]]'};
 }});
 assert.deepEqual(await read(path),[[]]);assert.equal(count,2);
 await assert.rejects(read(base+'/issues/11'),e=>e.reason==='INVALID_SPEC');
});
test('permission, rate-limit and malformed responses remain fail-closed without raw detail',async()=>{
 for(const code of [403,429]){
  let calls=0;const read=createLegacyRecoveryReader({exec:async()=>{calls++;throw Object.assign(Error('fixture secret'),{stderr:'gh: fixture private text (HTTP '+code+')'});}});
  await assert.rejects(read(base+'/issues/11/comments?per_page=100'),e=>safeCensusMarker(e)==='TEAM_RECOVERY_CENSUS_HOLD:READ_HTTP:'+code);assert.equal(calls,1);
 }
 const malformed=createLegacyRecoveryReader({exec:async()=>({stdout:'not JSON'})});await assert.rejects(malformed(base+'/issues/11/comments?per_page=100'),e=>e.reason==='INVALID_JSON');
});
test('no partial output on read failure and fixed allowed workflow census',async()=>{
 const f=fixture();f.data.delete(f.issue(11));await assert.rejects(f.run());
 await assert.rejects(collectLegacyRecoverySnapshot({specs:specs.slice(1),readPages:f.readPages}),e=>e.reason==='INVALID_SPEC');
 assert.match(shell,/runs_cache/);assert.match(shell,/comments_cache/);assert.match(shell,/team-wave-production-watchdog-cli\.mjs audit/);
});
test('static census markers cross the protected diagnostic boundary without raw output',async()=>{
 const {makeRehearsalFailureReceipt}=await import('./team-wave-rehearsal-diagnostics.mjs');
 const e=parseCensusFailureMarker('TEAM_RECOVERY_CENSUS_HOLD:READ_HTTP:403\n');
 assert.deepEqual(makeRehearsalFailureReceipt({stage:'CANONICAL_TEAM_RECOVERY',error:e,run:'1',source:sha}).recoveryCensus,{reason:'READ_HTTP',httpStatus:403});
 assert.equal(parseCensusFailureMarker('sensitive fixture\nTEAM_RECOVERY_CENSUS_HOLD:READ_HTTP:403'),null);
 assert.equal(parseCensusFailureMarker('TEAM_RECOVERY_CENSUS_HOLD:UNTRUSTED'),null);
 assert.equal(parseCensusFailureMarker('TEAM_RECOVERY_CENSUS_HOLD:RUN_PAGES:403'),null);
});
