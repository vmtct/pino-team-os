
/** PAP-2724 disposable-only journal. A durable native bot comment precedes
 * each effect; exact readback is required before the caller may continue.
 * No retries, credential/data payloads, promotion receipts or recovery writes
 * from an unadmitted run. Uses the existing GitHub release-journal pattern. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {exactResources} from './team-m12-greenfield-lifecycle-simulation.mjs';
const prefix='PINO_M12_DISPOSABLE_LIFECYCLE_V1\n',repo='vmtct/pino-team-os',hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sha=/^[a-f0-9]{64}$/,sha40=/^[a-f0-9]{40}$/,hex=/^[a-f0-9]{32}$/,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i,id=/^[1-9][0-9]{0,14}$/;
const exact=(a,b)=>assert.deepEqual(Object.keys(a).sort(),[...b].sort());
const fields={
 M12_PRIVATE_COHORT_COORDINATOR_JOURNAL:{COHORT_ARMED:['perimeterSha256'],SYNTHETIC_SEED_VERIFIED:['seedSha256','migrations'],PRIVATE_CHECKS_OBSERVED:['nativeChecks','assets','eligibleActionSafety'],COHORT_TERMINAL:['outcome','finalAbsence','perimeterUnchanged']},
 M12_DISPOSABLE_STORAGE_JOURNAL:{CREATE_ARMED:[],CREATE_OBSERVED:['identity'],ALREADY_ABSENT:[],DELETE_ARMED:['identity'],DELETE_OBSERVED:['responseLost']},
 M12_PRIVATE_WORKER_JOURNAL:{CREATE_ARMED:['moduleSha256','configSha256'],CREATE_OBSERVED:['identity'],QUALIFIED:['version','bindingDigest','moduleSha256'],ALREADY_ABSENT:[],DELETE_ARMED:['identity'],DELETE_OBSERVED:['responseLost']},
 M12_PRIVATE_SEED_JOURNAL:{MIGRATIONS_ARMED:['count','schemaSha256'],MIGRATIONS_VERIFIED:['count'],SEED_BATCH_ARMED:['ordinal','rows','statementDigest'],SEED_BATCH_OBSERVED:['ordinal','rows'],SEED_VERIFIED:['tables','rows']},
 M12_FIXTURE_ASSIGNMENT_STIMULUS:{ARMED:[],OBSERVED:['exactReadback']},
 M12_PRIVATE_CALLER_SESSION:{OPEN_ARMED:[],OPEN_OBSERVED:[],DISPOSED:[],TERMINAL:['outcome','disposed','closed','calls']}
};
const common=['kind','stage','runId','planHash','releaseAuthorized'];
const extra={
 M12_PRIVATE_COHORT_COORDINATOR_JOURNAL:['sequence'],
 M12_DISPOSABLE_STORAGE_JOURNAL:['name','key','type'],
 M12_PRIVATE_WORKER_JOURNAL:['name','key'],
 M12_PRIVATE_SEED_JOURNAL:['databaseId','seedSha256'],
 M12_FIXTURE_ASSIGNMENT_STIMULUS:['role','assignmentId','fixtureOnly','nativeRoleCommandAcceptance'],
 M12_PRIVATE_CALLER_SESSION:['configSha256']
};
export function assertM12JournalRecord(plan,record){
 const specs=exactResources(plan);assert.ok(Object.hasOwn(fields,record.kind)&&Object.hasOwn(fields[record.kind],record.stage));
 exact(record,[...common,...extra[record.kind],...fields[record.kind][record.stage]]);
 assert.equal(record.runId,plan.runId);assert.equal(record.planHash,hash(plan));assert.equal(record.releaseAuthorized,false);
 const resource=record.key===undefined?null:specs.find(s=>s.key===record.key);
 if(resource){assert.equal(record.name,resource.name);if(record.kind==='M12_DISPOSABLE_STORAGE_JOURNAL'){assert.equal(record.type,resource.type);assert.ok(['d1','r2'].includes(resource.type));}else assert.equal(resource.type,'worker');}
 else assert.ok(!Object.hasOwn(record,'key'));
 if(record.identity){
  const v=record.identity;assert.ok(resource);
  if(resource.type==='worker'){
   exact(v,['name','tag','createdOn','deployment','version','marker']);assert.equal(v.name,resource.name);assert.match(v.tag,hex);assert.match(v.deployment,uuid);assert.match(v.version,uuid);assert.ok(Number.isFinite(Date.parse(v.createdOn)));assert.equal(v.marker,'PAP2724-M12-'+plan.runId+'-'+resource.key+'-'+plan.pins.input.slice(0,12));
  }else{
   exact(v,['kind','name','type','providerKey','createdAt','creationFingerprint','readbackSha256']);assert.equal(v.kind,'OWNED');assert.equal(v.name,resource.name);assert.equal(v.type,resource.type);assert.match(v.providerKey,resource.type==='d1'?uuid:hex);assert.ok(Number.isFinite(Date.parse(v.createdAt)));assert.equal(v.creationFingerprint,hash({name:v.name,type:v.type,providerKey:v.providerKey,createdAt:v.createdAt}));assert.match(v.readbackSha256,sha);
  }
 }
 for(const [k,v] of Object.entries(record)){
  if(k.endsWith('Sha256')||['bindingDigest','statementDigest'].includes(k))assert.match(v,sha);
  if(['version','databaseId','assignmentId'].includes(k))assert.match(v,uuid);
  if(['sequence','ordinal','rows','count','migrations','nativeChecks','assets','tables','calls'].includes(k))assert.ok(Number.isSafeInteger(v)&&v>=0&&v<=10000);
  if(['finalAbsence','perimeterUnchanged','responseLost','disposed','closed'].includes(k))assert.equal(typeof v,'boolean');
  if(k==='outcome')assert.ok(['HOLD','NATIVE_OBSERVATIONS_COMPLETE'].includes(v));
  if(k==='eligibleActionSafety')assert.ok(['PASS','NOT_RUN'].includes(v));
 }
 if(record.kind==='M12_FIXTURE_ASSIGNMENT_STIMULUS'){assert.ok(['manager','staff'].includes(record.role));assert.equal(record.fixtureOnly,true);assert.equal(record.nativeRoleCommandAcceptance,false);if(record.stage==='OBSERVED')assert.equal(record.exactReadback,true);}
 return record;
}
const slot=r=>[r.kind,r.stage,r.key??r.role??r.ordinal??''].join(':');
function envelope({issue,run,bodySha256,sequence,previous,record}){return {schemaVersion:1,issue:String(issue.number),runId:String(run.id),workflowHead:run.head_sha,issueBodySha256:bodySha256,sequence,previous,record};}
export function createM12DurableJournal({plan,issue,run,bodySha256,readComments,writeComment,readAdmission}){
 exactResources(plan);assert.equal(String(run.id),plan.runId);assert.match(String(issue.number),id);assert.match(run.head_sha,sha40);assert.match(bodySha256,sha);assert.equal(run.run_attempt,1);assert.equal(run.status,'in_progress');assert.equal(run.repository.full_name,repo);assert.equal(run.actor.login,'vmtct');
 for(const f of [readComments,writeComment,readAdmission])assert.equal(typeof f,'function');
 let blocked=false,busy=false;const maxRecords=96;
 const read=async()=>{
  const comments=await readComments();assert.ok(Array.isArray(comments)&&comments.length<=1000);
  const records=[];
  for(const c of comments){
   if(typeof c.body!=='string'||!c.body.startsWith(prefix))continue;
   assert.equal(c.user?.login,'github-actions[bot]');assert.equal(c.user?.type,'Bot');assert.equal(c.created_at,c.updated_at);assert.ok(Number.isFinite(Date.parse(run.created_at))&&Date.parse(c.created_at)>=Date.parse(run.created_at));assert.match(String(c.id),id);
   const x=JSON.parse(c.body.slice(prefix.length));exact(x,['schemaVersion','issue','runId','workflowHead','issueBodySha256','sequence','previous','record']);
   assert.equal(x.schemaVersion,1);assert.equal(x.issue,String(issue.number));assert.equal(x.runId,plan.runId);assert.equal(x.workflowHead,run.head_sha);assert.equal(x.issueBodySha256,bodySha256);
   assertM12JournalRecord(plan,x.record);assert.equal(c.body,prefix+JSON.stringify(x));records.push({x,body:c.body,id:String(c.id)});
  }
  records.sort((a,b)=>a.x.sequence-b.x.sequence);assert.ok(records.length<=maxRecords);
  let previous='0'.repeat(64);const slots=new Set();
  for(const [i,r] of records.entries()){assert.equal(r.x.sequence,i+1);assert.equal(r.x.previous,previous);assert.ok(!slots.has(slot(r.x.record)),'duplicate lifecycle intent');slots.add(slot(r.x.record));previous=hash(r.x);}
  return {records,previous,slots};
 };
 const append=async record=>{
  assert.equal(blocked,false,'durable journal blocked; reconcile unknown effect');assert.equal(busy,false,'concurrent journal write');busy=true;
  try{
   assertM12JournalRecord(plan,record);
   const purpose=record.stage.includes('DELETE')||record.stage==='ALREADY_ABSENT'?'CLEANUP':record.stage.endsWith('ARMED')?'CREATE':'READ';const a=await readAdmission(purpose);
   assert.equal(a.kind,'M12_NATIVE_PROTECTED_CREDENTIAL_ADMISSION');assert.equal(a.runId,plan.runId);assert.equal(a.planHash,hash(plan));assert.equal(a.workflowHead,run.head_sha);assert.equal(a.releaseAuthorized,false);
   const state=await read();assert.ok(state.records.length<maxRecords&&!state.slots.has(slot(record)),'journal budget or repeated intent');
   assert.ok(!state.records.some(r=>r.x.record.kind==='M12_PRIVATE_COHORT_COORDINATOR_JOURNAL'&&r.x.record.stage==='COHORT_TERMINAL'),'terminal lifecycle');
   const x=envelope({issue,run,bodySha256,sequence:state.records.length+1,previous:state.previous,record});const body=prefix+JSON.stringify(x);
   // An uncertain comment write is reconciled only by independent exact
   // readback; no second POST. Any unresolved result stops future effects.
   let writeError=false;try{await writeComment(body);}catch{writeError=true;}
   const back=await read();
   assert.equal(back.records.length,state.records.length+1);assert.equal(back.records.at(-1).body,body);assert.equal(back.previous,hash(x));
   return {kind:'M12_DURABLE_JOURNAL_READBACK',sequence:x.sequence,commentId:back.records.at(-1).id,recordSha256:back.previous,writeResponseLost:writeError,releaseAuthorized:false};
  }catch(e){blocked=true;throw Error('M12_DURABLE_JOURNAL_HOLD',{cause:undefined});}finally{busy=false;}
 };
 return {record:append,readState:async()=>{const x=await read();return {count:x.records.length,tip:x.previous,records:x.records.map(r=>r.x.record)};}};
}

/** Actual native comment transport for a separately admitted runner.
 * Bounded complete pagination; immutable issue only; no retry of POST.
 * The returned recorder never exposes a generic comment-writing function. */
export function createM12NativeDurableJournal({plan,issue,run,bodySha256,env,readAdmission,fetchImpl=fetch}){
 assert.equal(env.GITHUB_REPOSITORY,repo);assert.equal(env.GITHUB_REF,'refs/heads/main');assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.equal(env.GITHUB_RUN_ID,plan.runId);
 assert.equal(env.GITHUB_ACTOR,'vmtct');assert.equal(env.GITHUB_TRIGGERING_ACTOR,'vmtct');assert.equal(env.GITHUB_SHA,run.head_sha);assert.equal(env.PINO_M12_PROTECTED_ENVIRONMENT,'g5-team-private-rehearsal');
 assert.ok(typeof env.GH_TOKEN==='string'&&env.GH_TOKEN.length>=24&&!/\s/.test(env.GH_TOKEN));assert.match(String(issue.number),id);
 assert.equal(typeof fetchImpl,'function');const root='https://api.github.com/repos/'+repo+'/issues/'+issue.number+'/comments';
 const request=async(method,url,body)=>{
  let r;try{r=await fetchImpl(url,{method,redirect:'error',headers:{Authorization:'Bearer '+env.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(method==='POST'?{'Content-Type':'application/json'}:{})},...(body===undefined?{}:{body:JSON.stringify({body})}),signal:AbortSignal.timeout(30000)});}catch{throw Error('M12_JOURNAL_TRANSPORT_FAILED')}
  if(!r?.ok)throw Error('M12_JOURNAL_HTTP_'+(Number.isInteger(r?.status)?r.status:'UNKNOWN'));return r;
 };
 const readComments=async()=>{
  const rows=[];
  for(let page=1;page<=10;page++){
   const r=await request('GET',root+'?per_page=100&page='+page),b=await r.json();assert.ok(Array.isArray(b)&&b.length<=100);
   rows.push(...b);
   const link=r.headers.get('link')??'';
   const next=link.split(',').find(s=>/rel="next"/.test(s));
   if(!next){assert.equal(new Set(rows.map(c=>String(c.id))).size,rows.length);return rows;}
   assert.equal(b.length,100);assert.ok(page<10,'journal pagination budget');
   // Never follow an arbitrary link from a provider response.
  }
  throw Error('M12_JOURNAL_PAGINATION_UNRESOLVED');
 };
 const writeComment=async body=>{
  assert.ok(typeof body==='string'&&body.startsWith(prefix)&&Buffer.byteLength(body)<=8192);
  const x=JSON.parse(body.slice(prefix.length));assert.equal(x.issue,String(issue.number));assert.equal(x.runId,plan.runId);assert.equal(x.workflowHead,run.head_sha);assert.equal(x.issueBodySha256,bodySha256);assertM12JournalRecord(plan,x.record);
  await request('POST',root,body);
 };
 return createM12DurableJournal({plan,issue,run,bodySha256,readComments,writeComment,readAdmission});
}