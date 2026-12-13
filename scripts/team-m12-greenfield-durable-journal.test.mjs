
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createM12DurableJournal,assertM12JournalRecord,createM12NativeDurableJournal} from './team-m12-greenfield-durable-journal.mjs';
const plan=JSON.parse(readFileSync(new URL('./fixtures/pap2724-greenfield-topology-draft.json',import.meta.url)));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'),planHash=hash(plan);
const run={id:1,run_attempt:1,status:'in_progress',repository:{full_name:'vmtct/pino-team-os'},actor:{login:'vmtct'},head_sha:'a'.repeat(40),created_at:'2026-12-13T10:00:00Z'},issue={number:999999};
const common={runId:plan.runId,planHash,releaseAuthorized:false};
const arm={...common,kind:'M12_PRIVATE_COHORT_COORDINATOR_JOURNAL',stage:'COHORT_ARMED',sequence:1,perimeterSha256:'b'.repeat(64)};
const create={...common,kind:'M12_DISPOSABLE_STORAGE_JOURNAL',stage:'CREATE_ARMED',key:'d1',name:plan.resourceNames.d1,type:'d1'};
function fixture(mode='ok'){
 const comments=[];let posts=0;
 const j=createM12DurableJournal({plan,issue,run,bodySha256:'c'.repeat(64),readAdmission:async()=>({kind:'M12_NATIVE_PROTECTED_CREDENTIAL_ADMISSION',runId:plan.runId,planHash,workflowHead:run.head_sha,releaseAuthorized:false}),readComments:async()=>structuredClone(comments),writeComment:async body=>{posts++;if(mode==='not-applied')throw Error('lost');comments.push({id:1000+posts,body,user:{login:'github-actions[bot]',type:'Bot'},created_at:'2026-12-13T10:01:00Z',updated_at:'2026-12-13T10:01:00Z'});if(mode==='applied-lost')throw Error('lost');}});
 return {j,comments,posts:()=>posts};
}
test('durable intent and readback chain before mutation',async()=>{const x=fixture();const a=await x.j.record(arm);assert.equal(a.sequence,1);assert.equal(a.writeResponseLost,false);const b=await x.j.record(create);assert.equal(b.sequence,2);assert.equal((await x.j.readState()).count,2);assert.equal(x.posts(),2);});
test('lost response accepted only when exact native readback proves comment; no second write',async()=>{const x=fixture('applied-lost');assert.equal((await x.j.record(arm)).writeResponseLost,true);assert.equal(x.posts(),1);const y=fixture('not-applied');await assert.rejects(()=>y.j.record(arm));await assert.rejects(()=>y.j.record(arm));assert.equal(y.posts(),1);});
test('edited or repeated intent stops all new journal writes',async()=>{const x=fixture();await x.j.record(arm);await assert.rejects(()=>x.j.record(arm));await assert.rejects(()=>x.j.record(create));assert.equal(x.posts(),1);const y=fixture();await y.j.record(arm);y.comments[0].updated_at='2026-12-13T10:02:00Z';await assert.rejects(()=>y.j.record(create));assert.equal(y.posts(),1);});
test('reject arbitrary journal data, live resource names, secret values or promotion claims',()=>{for(const x of [{...create,token:'unexpected'},{...create,name:'pino-core'},{...create,releaseAuthorized:true},{...arm,perimeterSha256:'not-a-hash'},{...arm,kind:'PRODUCTION_PROMOTION'}])assert.throws(()=>assertM12JournalRecord(plan,x),{name:'AssertionError'});});

test('native journal uses fixed issue endpoint and confirms bot comment readback',async()=>{
 const comments=[],trace=[],env={GITHUB_REPOSITORY:'vmtct/pino-team-os',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'issues',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:plan.runId,GITHUB_ACTOR:'vmtct',GITHUB_TRIGGERING_ACTOR:'vmtct',GITHUB_SHA:run.head_sha,PINO_M12_PROTECTED_ENVIRONMENT:'g5-team-private-rehearsal',GH_TOKEN:'synthetic-local-only-journal-token'};
 const j=createM12NativeDurableJournal({plan,issue,run,bodySha256:'c'.repeat(64),env,readAdmission:async()=>({kind:'M12_NATIVE_PROTECTED_CREDENTIAL_ADMISSION',runId:plan.runId,planHash,workflowHead:run.head_sha,releaseAuthorized:false}),fetchImpl:async(url,o)=>{
  assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer '+env.GH_TOKEN);
  assert.equal(new URL(url).pathname,'/repos/vmtct/pino-team-os/issues/'+issue.number+'/comments');trace.push(o.method);
  if(o.method==='GET'){assert.equal(new URL(url).search,'?per_page=100&page=1');return Response.json(comments);}
  assert.equal(o.method,'POST');comments.push({id:12345,body:JSON.parse(o.body).body,user:{login:'github-actions[bot]',type:'Bot'},created_at:'2026-12-13T10:01:00Z',updated_at:'2026-12-13T10:01:00Z'});
  return Response.json({id:12345},{status:201});
 }});
 assert.equal((await j.record(arm)).commentId,'12345');assert.deepEqual(trace,['GET','POST','GET']);assert.equal(Object.hasOwn(j,'writeComment'),false);
});