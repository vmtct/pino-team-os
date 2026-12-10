/** PAP-2606. Exact GitHub journal IO for protected release/recovery runners. */
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {RELEASE_REPO,RELEASE_PATH,RELEASE_WORKFLOW,assertWaveRunIdentity,assertWaveReleaseAdmission,createWaveReleaseJournal} from './team-wave-production-journal.mjs';
const id=/^[1-9][0-9]*$/,sha=/^[0-9a-f]{40}$/;
export const WAVE_WORKFLOW_FILE=RELEASE_PATH.split('/').at(-1);
const base='/repos/'+RELEASE_REPO;
const runPath=n=>{assert.match(String(n),id);return base+'/actions/runs/'+n;};
const issuePath=n=>{assert.match(String(n),id);return base+'/issues/'+n;};
export function waveIssueNumber(run){
 assert.match(run.head_sha,sha);
 const match=new RegExp('^'+RELEASE_WORKFLOW+' #([1-9][0-9]*) @ '+run.head_sha+'$').exec(run.display_title);
 assert.ok(match,'noncanonical wave run name');return match[1];
}
export function assertExactWaveAttempt({latest,first,issue}){
 assert.ok(Number.isInteger(latest.run_attempt)&&latest.run_attempt>=1);
 assert.equal(latest.status,'completed','latest attempt active');
 assert.equal(first.status,'completed');assert.equal(first.run_attempt,1);
 assert.equal(String(latest.id),String(first.id));
 assert.equal(latest.head_sha,first.head_sha);
 assertWaveRunIdentity({run:{...latest,run_attempt:1,triggering_actor:first.triggering_actor},issue});
 assertWaveRunIdentity({run:first,issue});
 return first;
}
export function assertWaveCompletionEvent(event,latest){
 assert.equal(event.action,'completed');
 assert.equal(event.repository?.full_name,RELEASE_REPO);
 const r=event.workflow_run;
 assert.equal(r?.repository?.full_name,RELEASE_REPO);
 assert.equal(r?.head_repository?.full_name,RELEASE_REPO);
 assert.equal(r?.head_branch,'main');assert.equal(r?.event,'issues');
 assert.ok([RELEASE_WORKFLOW,r?.display_title].includes(r?.name),'unexpected API run name');assert.equal(r?.path,RELEASE_PATH);
 assert.equal(r?.actor?.login,'vmtct');if(r?.run_attempt===1)assert.equal(r?.triggering_actor?.login,'vmtct');
 assert.equal(r?.status,'completed');
 assert.ok(Number.isInteger(r.run_attempt)&&r.run_attempt>=1);
 assert.equal(String(r.id),String(latest.id));assert.equal(r.head_sha,latest.head_sha);
 assert.equal(r.display_title,latest.display_title);
 assert.ok(latest.run_attempt>=r.run_attempt,'provider attempt regressed');
 waveIssueNumber(r);
}
export function createGithubWaveIO({request,assertTrustedSource,assertExactCheckout,assertActiveRunner}){
 assert.equal(typeof request,'function');assert.equal(typeof assertTrustedSource,'function');
 function commentReader(number,issue){return async()=>{
   const before=await request(issuePath(number));
   const pages=await request(issuePath(number)+'/comments?per_page=100',{paginate:true});
   const after=await request(issuePath(number));
   assert.equal(before.number,issue.number);assert.equal(after.number,issue.number);
   assert.equal(before.user?.login,'vmtct');assert.equal(after.user?.login,'vmtct');
   assert.ok(Number.isInteger(before.comments)&&before.comments>=0);
   assert.equal(after.comments,before.comments,'journal changed during pagination');
   assert.ok(Array.isArray(pages)&&pages.every(Array.isArray),'incomplete comment pages');
   const comments=pages.flat();
   assert.equal(comments.length,after.comments,'comment pagination incomplete');
   assert.ok(comments.every(c=>id.test(String(c.id))),'comment identity missing');
   assert.equal(new Set(comments.map(c=>String(c.id))).size,comments.length,'duplicate comment pages');
   return comments;
 };}
 async function load(runId,{event}={}){
  const latest=await request(runPath(runId));
  assert.equal(String(latest.id),String(runId));
  if(event)assertWaveCompletionEvent(event,latest);
  const number=waveIssueNumber(latest);
  const first=latest.run_attempt===1?latest:await request(runPath(runId)+'/attempts/1');
  const issue=await request(issuePath(number));
  assert.equal(String(issue.number),number);
  const run=assertExactWaveAttempt({latest,first,issue});
  await assertTrustedSource(run.head_sha);
  const readComments=commentReader(number,issue);
  const writeComment=async body=>{
   assert.equal(typeof body,'string');
   assert.ok(body.startsWith('TEAM_WAVE_GUARDED_PRODUCTION_RELEASE: **RECOVERED**\n')||body.startsWith('PINO_TEAM_WAVE_PRODUCTION_RELEASE: **RESTORE_ARMED**\n'),'watchdog writes recovery receipts only');
   await request(issuePath(number)+'/comments',{method:'POST',body:{body}});
  };
  return {run,issue,readComments,writeComment};
 }
 async function loadActive(runId,{event}={}){
  assert.equal(typeof assertActiveRunner,'function','active runner boundary required');
  assert.equal(typeof assertExactCheckout,'function','exact checkout boundary required');
  await assertActiveRunner(runId,event);
  const initial=async()=>{
   const run=await request(runPath(runId));
   assert.equal(String(run.id),String(runId));
   const number=waveIssueNumber(run);
   assert.equal(number,String(event?.issue?.number),'active issue/run mismatch');
   const issue=await request(issuePath(number));
   const main=await request(base+'/commits/main');
   assert.match(main.sha,sha);assert.match(main.commit?.tree?.sha,sha);
   await assertExactCheckout(main.sha,main.commit.tree.sha);
   const admission=assertWaveReleaseAdmission({event,issue,run,main:main.sha,tree:main.commit.tree.sha});
   return {run,issue,number,admission};
  };
  const {run,issue,number,admission}=await initial();
  const refresh=async()=>{
   await assertActiveRunner(runId,event);
   const latest=await initial();
   assert.equal(latest.run.created_at,run.created_at,'run identity drift');
   assert.deepEqual(latest.admission,admission,'active authorization drift');
   return structuredClone(latest.admission);
  };
  const readComments=commentReader(number,issue);
  // This writer is private to the exact journal. The journal validates all
  // envelopes, arm ownership and state transitions before the single POST.
  const writeComment=async body=>{
   const recovery=body.startsWith('TEAM_WAVE_GUARDED_PRODUCTION_RELEASE: **RECOVERED**\n')||body.startsWith('PINO_TEAM_WAVE_PRODUCTION_RELEASE: **RESTORE_ARMED**\n');
   const live=body.startsWith('TEAM_WAVE_GUARDED_PRODUCTION_RELEASE: **PASS**\n')||body.startsWith('PINO_TEAM_WAVE_PRODUCTION_RELEASE: **RECOVERY_ARMED**\n');
   assert.ok(recovery||live,'unknown journal receipt');
   if(live)await refresh();
   else{
    // Recovery must remain possible after authority closure/edit; never arm
    // a new promotion. The original immutable bot arm remains authoritative.
    await assertActiveRunner(runId,event);
    const r=await request(runPath(runId));
    assert.equal(String(r.id),String(runId));assert.equal(r.status,'in_progress');
    assert.equal(r.created_at,run.created_at);assert.equal(r.head_sha,run.head_sha);
    assertWaveRunIdentity({run:r,issue});
   }
   await request(issuePath(number)+'/comments',{method:'POST',body:{body}});
  };
  const journal=createWaveReleaseJournal({run,issue,admission,readComments,writeComment});
  return {admission:structuredClone(admission),refresh,journal};
 }
 return {load,loadActive,async audit(){
  const pages=await request(base+'/actions/workflows/'+WAVE_WORKFLOW_FILE+'/runs?event=issues&status=completed&per_page=100',{paginate:true});
  assert.ok(Array.isArray(pages)&&pages.length>0);
  const total=pages[0].total_count;
  assert.ok(Number.isInteger(total)&&total>=0&&total<1000,'wave run census saturated; explicit reconciliation required');
  const runs=pages.flatMap(p=>{assert.equal(p.total_count,total,'wave run census changed');assert.ok(Array.isArray(p.workflow_runs));return p.workflow_runs;});
  assert.equal(runs.length,total,'incomplete wave run census');
  assert.equal(new Set(runs.map(r=>String(r.id))).size,runs.length,'duplicate run pages');
  for(const r of runs){
   if(typeof r.display_title!=='string')throw Error('run title missing');
   if(!r.display_title.startsWith(RELEASE_WORKFLOW+' #'))continue;
   const loaded=await load(r.id);
   const j=createWaveReleaseJournal({...loaded,recovery:true,writeComment:async()=>{throw Error('audit is read-only');}});
   const {arm,terminal}=await j.readState();
   if(arm)assert.ok(terminal,'unresolved wave recovery run '+r.id);
   else assert.notEqual(loaded.run.conclusion,'success','successful wave has no durable arm');
  }
  return {status:'WAVE_RECOVERY_CENSUS_PASS',runs:total};
 }};
}
export function createRunnerGithubIO(){
 assert.equal(process.env.GITHUB_REPOSITORY,RELEASE_REPO);
 assert.equal(process.env.GITHUB_REF,'refs/heads/main');
 assert.ok(process.env.GH_TOKEN);
 const request=(path,{paginate=false,method='GET',body}={})=>{
  assert.ok(path.startsWith(base+'/'),'foreign GitHub endpoint');
  assert.ok(['GET','POST'].includes(method));
  const args=['api','-X',method];
  if(paginate){assert.equal(method,'GET');args.push('--paginate','--slurp');}
  args.push(path);
  if(method==='POST'){assert.match(path,/\/issues\/[1-9][0-9]*\/comments$/);args.push('--input','-');}
  const env={...process.env};for(const k of Object.keys(env))if(/TOKEN|SECRET|PASSWORD|CREDENTIAL|API_KEY|^(CF_|CLOUDFLARE_)/i.test(k))delete env[k];
  env.GH_TOKEN=process.env.GH_TOKEN;
  const result=spawnSync('gh',args,{env,encoding:'utf8',maxBuffer:64*1024*1024,timeout:90000,...(body?{input:JSON.stringify(body)}:{})});
  assert.equal(result.status,0,'GitHub journal IO failed');return JSON.parse(result.stdout);
 };
 const assertTrustedSource=source=>{
  assert.match(source,sha);
  const env={...process.env};for(const k of Object.keys(env))if(/TOKEN|SECRET|PASSWORD|CREDENTIAL|API_KEY|^(CF_|CLOUDFLARE_)/i.test(k))delete env[k];
  const out=spawnSync('git',['merge-base','--is-ancestor',source,'HEAD'],{env,encoding:'utf8',timeout:30000});
  assert.equal(out.status,0,'release source is not an ancestor of trusted checkout');
 };
 const git=(...args)=>{
  const env={...process.env};for(const k of Object.keys(env))if(/TOKEN|SECRET|PASSWORD|CREDENTIAL|API_KEY|^(CF_|CLOUDFLARE_)/i.test(k))delete env[k];
  const r=spawnSync('git',args,{env,encoding:'utf8',timeout:30000});assert.equal(r.status,0,'trusted checkout inspection failed');return r.stdout.trim();
 };
 const assertExactCheckout=(source,tree)=>{
  assert.equal(git('rev-parse','HEAD'),source,'checkout source drift');
  assert.equal(git('rev-parse','HEAD^{tree}'),tree,'checkout tree drift');
  assert.equal(git('status','--porcelain'),'','dirty protected checkout');
 };
 const assertActiveRunner=(runId,event)=>{
  assert.equal(process.env.GITHUB_EVENT_NAME,'issues');assert.equal(process.env.GITHUB_RUN_ATTEMPT,'1');
  assert.equal(process.env.GITHUB_WORKFLOW,RELEASE_WORKFLOW);
  assert.equal(process.env.GITHUB_RUN_ID,String(runId));
  assert.equal(process.env.GITHUB_SHA,git('rev-parse','HEAD'));
  assert.ok(process.env.GITHUB_EVENT_PATH,'trusted issue event missing');
  assert.deepEqual(JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')),event,'issue event mismatch');
 };
 return createGithubWaveIO({request,assertTrustedSource,assertExactCheckout,assertActiveRunner});
}
