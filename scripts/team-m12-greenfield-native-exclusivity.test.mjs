import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {assertM12NativeJobContract,assertPriorPrivatePilotResolved,createM12NativeExclusivity} from './team-m12-greenfield-native-exclusivity.mjs';
const bytes=readFileSync(new URL('../.github/workflows/team-wave-qualified-private-rehearsal.yml',import.meta.url));
const head='a'.repeat(40),runId='999999999999991',planSha256='b'.repeat(64),repo='vmtct/pino-team-os',job='m12-greenfield-disposable-cohort',title='Team M12 Greenfield protected disposable cohort';
test('native job pins actual workflow group and protected environment',()=>{assert.equal(assertM12NativeJobContract(bytes),true);assert.throws(()=>assertM12NativeJobContract(Buffer.from(bytes.toString().replace('group: pino-team-production','group: unsafe').replaceAll('group: pino-team-production','group: unsafe'))));});
test('legacy pilot cleanup must match the exact armed run and resource identities',()=>{
 const run={id:123,status:'completed',run_attempt:1,display_title:'Team wave qualified private rehearsal #2 @ '+head};
 const comment=stage=>({user:{login:'github-actions[bot]',type:'Bot'},created_at:'2026-12-13T10:00:00Z',updated_at:'2026-12-13T10:00:00Z',body:'PINO_TEAM_WAVE_PRIVATE_LIFECYCLE: '+stage+'\n\nWorkflow run: 123\nWorkflow attempt: 1\nReceipt: '+JSON.stringify({run:'123',stage,source:head,candidateVersion:'version',privateScript:'a',callerScript:'b',releaseAuthorized:false})});
 const a=comment('PRIVATE_LIFECYCLE_ARMED'),b=comment('PRIVATE_CLEANUP_VERIFIED');
 assert.equal(assertPriorPrivatePilotResolved({run,comments:[a,b]}).cleanupResolved,true);assert.throws(()=>assertPriorPrivatePilotResolved({run,comments:[a]}));assert.throws(()=>assertPriorPrivatePilotResolved({run,comments:[a,{...b,body:b.body.replace('"privateScript":"a"','"privateScript":"other"')}]}));
});
test('fresh exclusive observation stops competing or prior Greenfield run',async()=>{
 const env={GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'issues',GITHUB_RUN_ATTEMPT:'1',GITHUB_ACTOR:'vmtct',GITHUB_TRIGGERING_ACTOR:'vmtct',GITHUB_JOB:job,PINO_M12_PROTECTED_ENVIRONMENT:'g5-team-private-rehearsal',GITHUB_RUN_ID:runId,GITHUB_SHA:head,GH_TOKEN:'fixture-native-read-only-token',PINO_M12_DISPOSABLE_WRITER_TOKEN:'never-in-guard'};
 let competing=false,prior=false,guards=0;
 const own={id:Number(runId),head_sha:head,workflow_id:447707712,display_title:title+' #42 @ '+head,status:'in_progress',run_attempt:1};
 const make=()=>createM12NativeExclusivity({env,proof:{runId,workflowHead:head,planSha256},workflowBytes:bytes,spawn:(cmd,args,o)=>{guards++;assert.equal(cmd,'bash');assert.equal(o.env.PINO_M12_DISPOSABLE_WRITER_TOKEN,undefined);assert.equal(o.env.GITHUB_REF,'refs/heads/main');return {status:0}},fetchImpl:async(url,o)=>{assert.equal(o.method,'GET');const p=new URL(url).pathname;let rows,key;if(p.includes('/workflows/')){rows=prior?[own,{...own,id:123}]:[own];key='workflow_runs';}else if(p.endsWith('/jobs')){rows=[{id:77,name:job,status:'in_progress'}];key='jobs';}else{rows=competing?[own,{id:123}]:[own];key='workflow_runs';}return Response.json({total_count:rows.length,[key]:rows});}});
 const args={runId,planHash:planSha256,purpose:'COHORT_PREFLIGHT',lane:'CREATE'};
 const f=make();assert.equal((await f(args)).competingWriters,0);competing=true;await assert.rejects(()=>f(args));assert.equal(guards,1);prior=true;await assert.rejects(()=>make()(args));assert.equal(guards,1);
});
