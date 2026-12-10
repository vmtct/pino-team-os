import assert from 'node:assert/strict';
import test from 'node:test';
import {CONFIG_SHA,SCOPE} from './team-wave-contract.mjs';
import {RELEASE_REPO,RELEASE_TITLE,RELEASE_WORKFLOW,RELEASE_PATH,parseWaveReleaseAuthority,assertWaveReleaseAdmission,createWaveReleaseJournal} from './team-wave-production-journal.mjs';
import {reconcileWaveWatchdog} from './team-wave-production-watchdog.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const sha='a'.repeat(40),tree='b'.repeat(40),hash='c'.repeat(64),time='2026-12-09T00:00:00Z';
function fixture(){
 const a={schemaVersion:1,mode:'RELEASE_TEAM_WAVE_WORKFORCE_READ_V1_PRIVATE_REHEARSAL',source:sha,tree,configSha256:CONFIG_SHA,candidateVersion:uid(7),candidateRun:'11',candidateArtifact:'21',candidateReceiptSha256:hash,rehearsalRun:'12',rehearsalArtifact:'22',rehearsalReceiptSha256:hash,core:{source:sha,version:uid(3),deployment:uid(4)},evaluator:{source:sha,version:uid(5),deployment:uid(6)},baseline:{version:uid(1),deployment:uid(2)},scope:SCOPE};
 const body=JSON.stringify(a,null,2);
 const issue={number:42,title:RELEASE_TITLE,state:'open',user:{login:'vmtct'},body};
 const run={id:13,name:RELEASE_WORKFLOW,path:RELEASE_PATH,repository:{full_name:RELEASE_REPO},head_repository:{full_name:RELEASE_REPO},head_branch:'main',event:'issues',run_attempt:1,actor:{login:'vmtct'},triggering_actor:{login:'vmtct'},head_sha:sha,display_title:RELEASE_WORKFLOW+' #42 @ '+sha,status:'in_progress',created_at:time};
 const event={action:'opened',repository:{full_name:RELEASE_REPO},issue:structuredClone(issue)};
 const marker='PINO_TEAM_WAVE_PRODUCTION:'+sha+':13:1:'+a.candidateVersion;
 const arm={schemaVersion:1,runId:'13',attempt:1,authorization:a,oldDeployment:a.baseline.deployment,oldVersion:a.baseline.version,candidateVersion:a.candidateVersion,marker};
 const pass={status:'GUARDED_PRODUCTION_POSTFLIGHT_PASS',runId:'13',marker,deployment:uid(8),version:a.candidateVersion,productionAcceptance:true};
 const comments=[],log=[];
 const readComments=async()=>structuredClone(comments);
 const writeComment=async body=>{log.push('comment');comments.push({user:{login:'github-actions[bot]',type:'Bot'},body,created_at:time,updated_at:time});};
 const admission=()=>assertWaveReleaseAdmission({event,issue,run,main:sha,tree});
 const journal=()=>createWaveReleaseJournal({run,issue,admission:admission(),readComments,writeComment});
 const baseline={id:a.baseline.deployment,versions:[{version_id:a.baseline.version,percentage:100}]};
 const candidate={id:uid(8),versions:[{version_id:a.candidateVersion,percentage:100}],annotations:{'workers/message':marker}};
 const history=[candidate,baseline];
 const provider={read:async()=>structuredClone(history),restore:async body=>{log.push('restore');history.unshift({id:uid(9),...body});return {id:uid(9)};}};
 const watch=()=>reconcileWaveWatchdog({run,issue,readComments,writeComment,provider,recoveryPreflight:async()=>true,attempts:2,wait:async()=>{}});
 return {a,issue,run,event,arm,pass,comments,log,journal,admission,provider,history,watch,readComments,writeComment};
}
test('canonical release authority binds exact run, issue, source and tree',()=>assert.deepEqual(fixture().admission().authorization,fixture().a));
test('release admission recognizes exact dynamic GitHub API run name but rejects foreign names',()=>{const f=fixture();f.run.name=f.run.display_title;assert.deepEqual(f.admission().authorization,f.a);f.run.name='other';assert.throws(()=>f.admission());});
for(const [name,mutate] of [
 ['changed issue body',f=>f.issue.body+=' '],['duplicate canonical field',f=>f.issue.body=f.issue.body.replace('"schemaVersion": 1,','"schemaVersion": 1,"schemaVersion": 1,')],
 ['wrong run workflow',f=>f.run.path='.github/workflows/other.yml'],['wrong head repo',f=>f.run.head_repository.full_name='other/repo'],
 ['wrong branch',f=>f.run.head_branch='dev'],['rerun',f=>f.run.run_attempt=2],['wrong trigger actor',f=>f.run.triggering_actor.login='other'],
 ['closed issue',f=>f.issue.state='closed'],['wrong issue display',f=>f.run.display_title=f.run.display_title.replace('#42','#43')],
 ['wrong candidate digest',f=>{f.a.candidateReceiptSha256='no';f.issue.body=f.event.issue.body=JSON.stringify(f.a,null,2);}]
])test('release admission rejects '+name,()=>{const f=fixture();mutate(f);assert.throws(()=>f.admission());});
test('journal persists exact arm and terminal and refuses duplicate writes',async()=>{
 const f=fixture(),j=f.journal();await j.arm(f.arm);assert.deepEqual(await j.readArm(),f.arm);await assert.rejects(j.arm(f.arm),/already armed/);
 await j.recordTerminal(f.pass);assert.deepEqual(await j.readTerminal(),f.pass);await assert.rejects(j.recordTerminal(f.pass),/already recorded/);assert.equal(f.log.length,2);
});
test('journal rejects incorrect marker before writing',async()=>{const f=fixture(),j=f.journal();f.arm.marker='foreign';await assert.rejects(j.arm(f.arm));assert.equal(f.log.length,0);});
test('journal ignores untrusted commenter but refuses edited or duplicate bot arm',async()=>{
 const f=fixture(),j=f.journal();await j.arm(f.arm);f.comments.push({...structuredClone(f.comments[0]),user:{login:'attacker',type:'User'}});assert.deepEqual(await j.readArm(),f.arm);
 f.comments[0].updated_at='2026-12-09T00:01:00Z';await assert.rejects(j.readArm(),/edited/);
 f.comments[0].updated_at=time;f.comments.push(structuredClone(f.comments[0]));await assert.rejects(j.readArm(),/duplicate/);
});
test('watchdog on a completed release with no arm never restores',async()=>{const f=fixture();f.run.status='completed';assert.equal((await f.watch()).status,'NO_ARM');assert.equal(f.log.length,0);});
test('watchdog recovers exact owned deployment even after issue closure or body edit',async()=>{
 const f=fixture();await f.journal().arm(f.arm);f.run.status='completed';f.issue.state='closed';f.issue.body='edited';
 const result=await f.watch();assert.equal(result.status,'RECOVERED');assert.equal(result.deployment,uid(9));assert.deepEqual(f.log,['comment','comment','restore','comment']);
 assert.equal((await f.watch()).status,'TERMINAL_RECOVERY_CONFIRMED');assert.equal(f.log.filter(x=>x==='restore').length,1);
});
test('watchdog preserves exact terminal PASS, not a failed run conclusion alone',async()=>{
 const f=fixture(),j=f.journal();await j.arm(f.arm);await j.recordTerminal(f.pass);f.run.status='completed';f.run.conclusion='failure';assert.equal((await f.watch()).status,'TERMINAL_PASS_CONFIRMED');assert.ok(!f.log.includes('restore'));
});
test('watchdog refuses foreign deployment even with a trusted arm',async()=>{
 const f=fixture();await f.journal().arm(f.arm);f.run.status='completed';f.history[0].annotations['workers/message']='foreign';assert.equal((await f.watch()).status,'HOLD');assert.ok(!f.log.includes('restore'));
});
test('armed baseline with uncertain effect is HOLD, not a terminal receipt',async()=>{
 const f=fixture();await f.journal().arm(f.arm);f.run.status='completed';f.history.shift();assert.equal((await f.watch()).reason,'ARMED_EFFECT_UNRESOLVED');assert.deepEqual(f.log,['comment']);
});
test('watchdog does not write if recovery admission denied',async()=>{
 const f=fixture();await f.journal().arm(f.arm);f.run.status='completed';
 const result=await reconcileWaveWatchdog({...f,readComments:f.readComments,writeComment:f.writeComment,recoveryPreflight:async()=>false,attempts:1,wait:async()=>{}});
 assert.equal(result.status,'HOLD');assert.deepEqual(f.log,['comment']);
});
test('watchdog cannot record product PASS',async()=>{
 const f=fixture();await f.journal().arm(f.arm);f.run.status='completed';const j=createWaveReleaseJournal({run:f.run,issue:f.issue,readComments:f.readComments,writeComment:f.writeComment,recovery:true});await assert.rejects(j.recordTerminal(f.pass),/cannot certify/);assert.deepEqual(f.log,['comment']);
});
test('watchdog detects candidate drift even after terminal PASS',async()=>{
 const f=fixture(),j=f.journal();await j.arm(f.arm);await j.recordTerminal(f.pass);f.run.status='completed';f.history[0].id=uid(20);assert.equal((await f.watch()).reason,'TERMINAL_PROVIDER_DRIFT');assert.ok(!f.log.includes('restore'));
});


import {readFileSync} from 'node:fs';
import {makeWaveRestoreIntent} from './team-wave-production-journal.mjs';
import {createGithubWaveIO} from './team-wave-production-trusted-io.mjs';

test('malformed trusted receipt run cannot disappear from journal',async()=>{
 const f=fixture(),j=f.journal();await j.arm(f.arm);f.comments[0].body=f.comments[0].body.replace('Workflow run: 13','Workflow run: 14');
 await assert.rejects(j.readState(),/run mismatch/);
});
test('restore intent is one-shot and excludes later product PASS',async()=>{
 const f=fixture(),j=f.journal();await j.arm(f.arm);
 const intent=makeWaveRestoreIntent(f.arm,uid(8));await j.armRestore(intent);
 assert.deepEqual(await j.readRestoreIntent(),intent);
 await assert.rejects(j.armRestore(intent),/already armed/);
 await assert.rejects(j.recordTerminal(f.pass),/restore intent/);
});
test('hard-kill after durable restore intent never causes a second restore',async()=>{
 const f=fixture(),j=f.journal();await j.arm(f.arm);await j.armRestore(makeWaveRestoreIntent(f.arm,uid(8)));f.run.status='completed';
 assert.equal((await f.watch()).reason,'RESTORE_EFFECT_UNRESOLVED');assert.ok(!f.log.includes('restore'));
});
test('watchdog reconciles lost restore response across a process boundary',async()=>{
 const f=fixture(),j=f.journal();await j.arm(f.arm);const intent=makeWaveRestoreIntent(f.arm,uid(8));await j.armRestore(intent);
 await f.provider.restore({strategy:'percentage',versions:[{version_id:f.arm.oldVersion,percentage:100}],annotations:{'workers/message':intent.restoreMarker}});
 f.run.status='completed';
 assert.equal((await f.watch()).status,'RECOVERED');assert.equal(f.log.filter(x=>x==='restore').length,1);
});
test('uncertain restoration is not replayed on next watchdog invocation',async()=>{
 const f=fixture();await f.journal().arm(f.arm);f.run.status='completed';
 f.provider.restore=async()=>{f.log.push('restore');throw Error('lost response');};
 assert.equal((await f.watch()).status,'HOLD');assert.equal((await f.watch()).reason,'RESTORE_EFFECT_UNRESOLVED');
 assert.equal(f.log.filter(x=>x==='restore').length,1);
});
test('restoration without durable intent is not certified',async()=>{
 const f=fixture();await f.journal().arm(f.arm);const intent=makeWaveRestoreIntent(f.arm,uid(8));
 await f.provider.restore({strategy:'percentage',versions:[{version_id:f.arm.oldVersion,percentage:100}],annotations:{'workers/message':intent.restoreMarker}});
 f.run.status='completed';assert.equal((await f.watch()).status,'HOLD');assert.equal(f.comments.length,1);
});
test('eligible successful workflow without durable arm is not a pass',async()=>{
 const f=fixture();f.run.status='completed';f.run.conclusion='success';assert.equal((await f.watch()).status,'HOLD');
});
function githubFixture(f,{rerun=false}={}){
 f.run.status='completed';f.run.conclusion??='failure';
 const first=structuredClone(f.run),latest=structuredClone(first);
 if(rerun){latest.run_attempt=2;latest.triggering_actor={login:'other-maintainer'};}
 const state={first,latest,commentPages:null,runPages:null,issueCount:null,requests:[],trusted:true};
 const request=async(path,opts={})=>{
  state.requests.push({path,opts});
  if(path.includes('/actions/workflows/'))return structuredClone(state.runPages??[{total_count:1,workflow_runs:[state.latest]}]);
  if(path.endsWith('/actions/runs/13/attempts/1'))return structuredClone(state.first);
  if(path.endsWith('/actions/runs/13'))return structuredClone(state.latest);
  if(path.endsWith('/issues/42'))return {...structuredClone(f.issue),comments:state.issueCount??f.comments.length};
  if(path.endsWith('/issues/42/comments?per_page=100'))return structuredClone(state.commentPages??[f.comments.map((c,i)=>({...c,id:i+1}))]);
  if(path.endsWith('/issues/42/comments')&&opts.method==='POST'){await f.writeComment(opts.body.body);return {id:f.comments.length};}
  throw Error('unexpected fixture endpoint '+path);
 };
 const io=createGithubWaveIO({request,assertTrustedSource:async source=>{assert.equal(source,sha);assert.equal(state.trusted,true,'untrusted source');}});
 return {io,state,event:{action:'completed',repository:{full_name:RELEASE_REPO},workflow_run:structuredClone(latest)}};
}
test('trusted IO resolves first attempt even after a different maintainer rerun',async()=>{
 const f=fixture();await f.journal().arm(f.arm);const {io,state,event}=githubFixture(f,{rerun:true});
 const loaded=await io.load('13',{event});assert.equal(loaded.run.run_attempt,1);assert.equal((await loaded.readComments()).length,1);
 assert.ok(state.requests.some(r=>r.path.endsWith('/attempts/1')));
});
test('trusted IO denies active latest attempt, foreign event and untrusted source',async()=>{
 const f=fixture(),{io,state,event}=githubFixture(f);state.latest.status='in_progress';await assert.rejects(io.load('13',{event}),/active/);
 state.latest.status='completed';const bad=structuredClone(event);bad.workflow_run.head_repository.full_name='fork/repo';await assert.rejects(io.load('13',{event:bad}));
 state.trusted=false;await assert.rejects(io.load('13',{event}),/untrusted source/);
});
test('trusted IO rejects partial and duplicate comment pagination',async()=>{
 const f=fixture();await f.journal().arm(f.arm);const {io,state}=githubFixture(f),loaded=await io.load('13');
 state.commentPages=[[]];await assert.rejects(loaded.readComments(),/incomplete/);
 state.commentPages=[[{...f.comments[0],id:1}],[{...f.comments[0],id:1}]];state.issueCount=2;
 await assert.rejects(loaded.readComments(),/duplicate comment/);
});
test('historical audit blocks unresolved arm and accepts exact terminal evidence read-only',async()=>{
 const f=fixture(),j=f.journal();await j.arm(f.arm);const {io,state}=githubFixture(f);
 await assert.rejects(io.audit(),/unresolved wave recovery/);
 // Fixture-only terminal receipt produced by the exact prior run.
 f.run.status='in_progress';await f.journal().recordTerminal(f.pass);f.run.status='completed';
 assert.equal((await io.audit()).status,'WAVE_RECOVERY_CENSUS_PASS');
 assert.ok(state.requests.every(x=>x.opts.method!=='POST'));
});
test('historical audit rejects truncated or saturated run census',async()=>{
 const f=fixture(),{io,state}=githubFixture(f);
 state.runPages=[{total_count:2,workflow_runs:[state.latest]}];await assert.rejects(io.audit(),/incomplete wave run census/);
 state.runPages=[{total_count:1000,workflow_runs:[]}];await assert.rejects(io.audit(),/saturated/);
});
test('watchdog IO cannot publish a release PASS or a promotion arm',async()=>{
 const f=fixture(),{io,state}=githubFixture(f);const loaded=await io.load('13');
 await assert.rejects(loaded.writeComment('TEAM_WAVE_GUARDED_PRODUCTION_RELEASE: **PASS**\n'),/recovery receipts only/);
 await assert.rejects(loaded.writeComment('PINO_TEAM_WAVE_PRODUCTION_RELEASE: **RECOVERY_ARMED**\n'),/recovery receipts only/);
 assert.ok(state.requests.every(x=>x.opts.method!=='POST'));
});
test('wave watchdog is wired to the same production mutex and trusted default checkout',()=>{
 const wf=readFileSync('.github/workflows/production-release-recovery-watchdog.yml','utf8'),job=wf.split('  wave-recover:')[1];
 assert.ok(job);assert.ok(job.includes('group: pino-team-production'));assert.ok(job.includes('head_repository.full_name == github.repository'));
 assert.ok(job.includes('ref: $'+'{{ github.sha }}'));assert.ok(!job.includes('ref: $'+'{{ github.event.workflow_run.head_sha }}'));
 assert.ok(job.includes('team-wave-production-watchdog-cli.mjs watchdog'));
 const guard=readFileSync('scripts/assert-no-unresolved-recovery.sh','utf8');assert.ok(guard.includes('team-wave-production-watchdog-cli.mjs audit'));
});

test('every existing release consumer has full checkout history for wave recovery audit',()=>{
 const names=['access-sync-worker-secret.yml','bo-manager-access-reconcile.yml','team-access-perimeter-retire.yml','tos-canonical-external-eval.yml','tos-google-idp-reconcile.yml','team-runtime-production-release.yml','team-wave-protected-candidate.yml'];
 for(const name of names){
  const wf=readFileSync('.github/workflows/'+name,'utf8');assert.ok(wf.includes('assert-no-unresolved-recovery.sh')||name==='team-wave-protected-candidate.yml',name);
  assert.match(wf,/uses: actions\/checkout@v4[\s\S]*?fetch-depth: 0/,name);
 }
});

test('wave watchdog YAML preserves the entire authority predicate', async () => {
 const {parse}=await import('yaml');
 const workflow=parse(readFileSync('.github/workflows/production-release-recovery-watchdog.yml','utf8'));
 const expected=[
  "github.event.workflow_run.path == '.github/workflows/team-wave-guarded-production-release.yml'",
  "startsWith(github.event.workflow_run.display_title, 'Team wave guarded production release #')",
  "github.event.workflow_run.event == 'issues'",
  "github.event.workflow_run.head_branch == 'main'",
  "github.event.workflow_run.head_repository.full_name == github.repository",
  "github.event.workflow_run.actor.login == 'vmtct'",
  "(github.event.workflow_run.run_attempt > 1 || github.event.workflow_run.triggering_actor.login == 'vmtct')"
].join(' && ');
 assert.equal(workflow.jobs['wave-recover'].if,expected);
 assert.equal(workflow.jobs['wave-recover'].concurrency.group,'pino-team-production');
 assert.deepEqual(workflow.on.workflow_run.workflows,['Team Runtime Production Release','Team wave guarded production release']);
});


function activeGithubFixture(f){
 const state={requests:[],main:sha,tree,checkout:true,runner:true};
 const request=async(path,opts={})=>{
  state.requests.push({path,method:opts.method});
  if(path.endsWith('/actions/runs/13'))return structuredClone(f.run);
  if(path.endsWith('/commits/main'))return {sha:state.main,commit:{tree:{sha:state.tree}}};
  if(path.endsWith('/issues/42'))return {...structuredClone(f.issue),comments:f.comments.length};
  if(path.endsWith('/issues/42/comments?per_page=100'))return [f.comments.map((c,i)=>({...c,id:i+1}))];
  if(path.endsWith('/issues/42/comments')&&opts.method==='POST'){await f.writeComment(opts.body.body);return {id:f.comments.length};}
  throw Error('unexpected active fixture endpoint');
 };
 const io=createGithubWaveIO({request,assertTrustedSource:()=>{},assertExactCheckout:(h,t)=>{assert.equal(state.checkout,true);assert.equal(h,sha);assert.equal(t,tree);},assertActiveRunner:(n,e)=>{assert.equal(state.runner,true);assert.equal(n,'13');assert.deepEqual(e,f.event);}});
 return {io,state,load:()=>io.loadActive('13',{event:f.event})};
}
test('active trusted IO constructs the only promotion-capable exact journal and reads arm back',async()=>{
 const f=fixture(),{load,state}=activeGithubFixture(f),active=await load();
 assert.deepEqual(active.admission,f.admission());assert.equal(typeof active.writeComment,'undefined');
 assert.deepEqual(await active.refresh(),f.admission());
 await active.journal.arm(f.arm);assert.deepEqual(await active.journal.readArm(),f.arm);
 await active.journal.recordTerminal(f.pass);assert.deepEqual(await active.journal.readTerminal(),f.pass);
 assert.equal(state.requests.filter(x=>x.method==='POST').length,2);
 await assert.rejects(active.journal.arm(f.arm));
});
test('active IO never admits edited issue, changed main, untrusted checkout, or rerun',async()=>{
 for(const mutate of [(f,s)=>f.issue.body+=' ',(f,s)=>s.main='d'.repeat(40),(f,s)=>s.checkout=false,(f,s)=>s.runner=false,(f,s)=>f.run.run_attempt=2,(f,s)=>f.run.status='completed']){
  const f=fixture(),{load,state}=activeGithubFixture(f);mutate(f,state);await assert.rejects(load());assert.equal(state.requests.filter(x=>x.method==='POST').length,0);
 }
});
test('active journal rechecks exact live issue before arm; rejects PASS after authority drift',async()=>{
 const f=fixture(),{load,state}=activeGithubFixture(f),active=await load();
 f.issue.state='closed';await assert.rejects(active.journal.arm(f.arm));assert.equal(state.requests.filter(x=>x.method==='POST').length,0);
 f.issue.state='open';await active.journal.arm(f.arm);f.issue.body+=' ';
 await assert.rejects(active.journal.recordTerminal(f.pass));assert.equal(state.requests.filter(x=>x.method==='POST').length,1);
});
test('active recovery remains possible after issue closure; no later release PASS',async()=>{
 const f=fixture(),{load,state}=activeGithubFixture(f),active=await load();await active.journal.arm(f.arm);
 f.issue.state='closed';f.issue.body='edited';
 const intent={schemaVersion:1,runId:'13',attempt:1,marker:f.arm.marker,ownedDeployment:f.pass.deployment,restoreMarker:f.arm.marker.replace('PINO_TEAM_WAVE_PRODUCTION:','PINO_TEAM_WAVE_RECOVERY:')};
 await active.journal.armRestore(intent);assert.deepEqual(await active.journal.readRestoreIntent(),intent);
 const recovered={status:'RECOVERED',runId:'13',marker:f.arm.marker,deployment:uid(9),productionAcceptance:false};
 await active.journal.recordTerminal(recovered);assert.deepEqual(await active.journal.readTerminal(),recovered);
 assert.equal(state.requests.filter(x=>x.method==='POST').length,3);
});
