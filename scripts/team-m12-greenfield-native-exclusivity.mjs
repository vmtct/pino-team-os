/** PAP-2724 native exclusive execution, scoped to the first Greenfield cohort.
 * The native job's actual workflow bytes and concurrency group are required.
 * Legacy recovery is checked through the existing guard; a prior Greenfield
 * attempt requires explicit reconciliation, not a replay. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {parse} from 'yaml';
const repo='vmtct/pino-team-os',path='.github/workflows/team-wave-qualified-private-rehearsal.yml',job='m12-greenfield-disposable-cohort',workflowId=447707712;
const title='Team M12 Greenfield protected disposable cohort',group='pino-team-production';
const sha=/^[a-f0-9]{64}$/,id=/^[1-9][0-9]{0,14}$/;
const h=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function assertM12NativeJobContract(bytes){
 const w=parse(bytes.toString('utf8')),j=w.jobs[job];
 assert.deepEqual(w.on,{issues:{types:['opened']}});assert.equal(j.environment,'g5-team-private-rehearsal');
 assert.deepEqual(j.concurrency,{group,'cancel-in-progress':false});
 assert.equal(j.if,"github.event.issue.title == 'Team M12 Greenfield protected disposable cohort' && github.event.issue.user.login == 'vmtct' && github.ref == 'refs/heads/main' && github.run_attempt == '1'");
 assert.deepEqual(j.permissions,{contents:'read',actions:'read',issues:'write'});
 assert.ok(j.steps.some(s=>s.run==='node scripts/team-m12-greenfield-hosted-entry.mjs'));
 return true;
}
export function assertPriorPrivatePilotResolved({run,comments}){
 assert.equal(run.status,'completed');assert.equal(run.run_attempt,1);
 const match=run.display_title.match(/^Team wave qualified private rehearsal #([1-9][0-9]*) @ ([a-f0-9]{40})$/);assert.ok(match);
 const rows=comments.filter(c=>typeof c.body==='string'&&c.body.startsWith('PINO_TEAM_WAVE_PRIVATE_LIFECYCLE: '));
 const entries=[];
 for(const c of rows){
  assert.equal(c.user?.login,'github-actions[bot]');assert.equal(c.user?.type,'Bot');assert.equal(c.created_at,c.updated_at);
  const x=c.body.match(/^PINO_TEAM_WAVE_PRIVATE_LIFECYCLE: (PRIVATE_LIFECYCLE_ARMED|PRIVATE_CLEANUP_VERIFIED)\n\nWorkflow run: ([1-9][0-9]*)\nWorkflow attempt: 1\nReceipt: (\{.*\})$/s);assert.ok(x);
  if(x[2]!==String(run.id))continue;
  const r=JSON.parse(x[3]);assert.equal(r.run,String(run.id));assert.equal(r.stage,x[1]);assert.equal(r.releaseAuthorized,false);
  entries.push(r);
 }
 assert.ok(entries.length===0||entries.length===2,'prior pilot cleanup unresolved');assert.ok(entries.length===2||run.conclusion!=='success','successful prior pilot has no cleanup receipt');
 if(entries.length){const [a,b]=entries;assert.equal(a.stage,'PRIVATE_LIFECYCLE_ARMED');assert.equal(b.stage,'PRIVATE_CLEANUP_VERIFIED');for(const k of ['run','source','candidateVersion','privateScript','callerScript'])assert.equal(a[k],b[k]);}
 return {runId:String(run.id),armed:entries.length!==0,cleanupResolved:true};
}
export function createM12NativeExclusivity({env,proof,workflowBytes,root=process.cwd(),fetchImpl=fetch,spawn=spawnSync}){
 assert.equal(env.GITHUB_REPOSITORY,repo);assert.equal(env.GITHUB_REF,'refs/heads/main');assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.equal(env.GITHUB_ACTOR,'vmtct');assert.equal(env.GITHUB_TRIGGERING_ACTOR,'vmtct');assert.equal(env.GITHUB_JOB,job);assert.equal(env.PINO_M12_PROTECTED_ENVIRONMENT,'g5-team-private-rehearsal');
 assert.match(env.GITHUB_RUN_ID,id);assert.equal(env.GITHUB_RUN_ID,proof.runId);assert.equal(env.GITHUB_SHA,proof.workflowHead);assert.match(proof.planSha256,sha);
 assert.ok(typeof env.GH_TOKEN==='string'&&env.GH_TOKEN.length>=24&&!/\s/.test(env.GH_TOKEN));
 assertM12NativeJobContract(workflowBytes);
 const base='https://api.github.com/repos/'+repo,runId=env.GITHUB_RUN_ID;
 const get=async p=>{
  let r;try{r=await fetchImpl(base+p,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+env.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(30000)});}catch{throw Error('M12_EXCLUSIVE_NATIVE_TRANSPORT_STOP')}
  if(!r?.ok)throw Error('M12_EXCLUSIVE_NATIVE_HTTP_'+(Number.isInteger(r?.status)?r.status:'UNKNOWN'));
  return {value:await r.json(),next:/rel="next"/.test(r.headers.get('link')??'')};
 };
 const list=async(p,key)=>{
  const out=[];let total=null;
  for(let page=1;page<=10;page++){
   const r=await get(p+(p.includes('?')?'&':'?')+'per_page=100&page='+page),rows=key?r.value[key]:r.value;assert.ok(Array.isArray(rows)&&rows.length<=100);
   if(key){assert.ok(Number.isInteger(r.value.total_count)&&r.value.total_count<=1000);if(total===null)total=r.value.total_count;else assert.equal(r.value.total_count,total);}
   out.push(...rows);if(!r.next){if(total!==null)assert.equal(out.length,total);assert.equal(new Set(out.map(x=>String(x.id))).size,out.length);return out;}
   assert.equal(rows.length,100);
  }
  throw Error('M12_EXCLUSIVE_CENSUS_INCOMPLETE');
 };
 let prior=null;
 const verifyPrior=async()=>{
  const history=await list('/actions/workflows/'+workflowId+'/runs?event=issues','workflow_runs');
  assert.equal(history.filter(r=>String(r.id)===runId&&r.display_title.startsWith(title+' #')).length,1);
  assert.ok(!history.some(r=>String(r.id)!==runId&&r.display_title.startsWith(title+' #')),'prior Greenfield attempt requires independent reconciliation');
  const prior=[];
  for(const r of history.filter(x=>x.display_title.startsWith('Team wave qualified private rehearsal #')&&x.conclusion!=='skipped')){
   const match=r.display_title.match(/^Team wave qualified private rehearsal #([1-9][0-9]*) @ [a-f0-9]{40}$/);assert.ok(match);
   prior.push(assertPriorPrivatePilotResolved({run:r,comments:await list('/issues/'+match[1]+'/comments',null)}));
  }
  const child={};for(const k of ['PATH','Path','HOME','USERPROFILE','SystemRoot','SYSTEMROOT','TEMP','TMP','LANG','LC_ALL'])if(typeof env[k]==='string')child[k]=env[k];
  const result=spawn('bash',['scripts/assert-no-unresolved-recovery.sh'],{cwd:resolve(root),env:{...child,GH_TOKEN:env.GH_TOKEN,GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GH_PROMPT_DISABLED:'1'},encoding:'utf8',timeout:180000,maxBuffer:4*1024*1024,stdio:['ignore','pipe','pipe']});
  if(result.error||result.status!==0)throw Error('M12_LEGACY_RECOVERY_GUARD_HOLD');
  return h({prior,history:history.map(r=>({id:r.id,attempt:r.run_attempt,status:r.status,conclusion:r.conclusion})),legacyRecoveryGuard:'PASS'});
 };
 return async({runId:actual,planHash,purpose,lane})=>{
  assert.equal(actual,runId);assert.equal(planHash,proof.planSha256);assert.ok(['READ','CREATE','CLEANUP'].includes(lane));assert.ok(typeof purpose==='string'&&purpose.length<=80);
  if(prior===null)prior=await verifyPrior();
  // Native concurrency is held by this live job. Every effect checks for
  // additional in-progress runs; an unknown competing workflow is a HOLD.
  // A queued run in the same group cannot execute while this job holds it.
  if(lane!=='READ'||purpose==='COHORT_FINAL_ABSENCE'){
   const [runs,jobs]=await Promise.all([list('/actions/runs?status=in_progress','workflow_runs'),list('/actions/runs/'+runId+'/jobs?filter=latest','jobs')]);
   assert.ok(runs.some(r=>String(r.id)===runId&&r.head_sha===env.GITHUB_SHA&&r.workflow_id===workflowId));
   assert.ok(!runs.some(r=>String(r.id)!==runId),'competing active Team workflow');
   const active=jobs.filter(j=>j.status==='in_progress');assert.equal(active.length,1);assert.equal(active[0].name,job);
  }
  return {kind:'M12_NATIVE_EXCLUSIVE_EXECUTION_READBACK',runId,planHash,workflowHead:env.GITHUB_SHA,nativeConcurrencyGroup:group,competingWriters:0,unresolvedPriorLifecycle:false,priorCensusSha256:prior,synthetic:false,releaseAuthorized:false};
 };
}
