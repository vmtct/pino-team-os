
/** PAP-2724 bounded protected storage wiring. No standalone CLI.
 * Only a separately admitted protected runner may supply native admission,
 * account policy readback, fence and its three credential values.
 * Native operation transport is fixed to the Cloudflare API; no fallback. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {credentialPolicyDraft,credentialPolicySha256,bindCredentialAuthority} from './team-m12-greenfield-credential-admission.mjs';
import {createGreenfieldStorageProvider} from './team-m12-greenfield-storage-provider.mjs';
import {exactResources} from './team-m12-greenfield-lifecycle-simulation.mjs';
const draft=credentialPolicyDraft(),keys=['read','create','cleanup'];
const h=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const hex=/^[a-f0-9]{32}$/;
const origin='https://api.cloudflare.com',prefix='/client/v4',base='/accounts/'+draft.accountId;
const oneOf=(x,a)=>a.includes(x);
export function createProtectedGreenfieldStorageWiring({plan,env,readNativeAdmission,readAccountPolicyDetails,assertNativeFence,assertNoReferences,record,fetchImpl=fetch,now=()=>new Date().toISOString()}){
 const specs=exactResources(plan),planHash=h(plan);
 assert.ok(env&&typeof env==='object');
 assert.equal(env.GITHUB_REPOSITORY,'vmtct/pino-team-os');assert.equal(env.GITHUB_REF,'refs/heads/main');
 assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.equal(env.GITHUB_RUN_ID,plan.runId);
 assert.equal(env.GITHUB_ACTOR,'vmtct');assert.equal(env.GITHUB_TRIGGERING_ACTOR,'vmtct');
 assert.match(env.GITHUB_SHA,/^[a-f0-9]{40}$/);
 assert.equal(env.PINO_M12_PROTECTED_ENVIRONMENT,'g5-team-private-rehearsal');
 for(const fn of [readNativeAdmission,readAccountPolicyDetails,assertNativeFence,assertNoReferences,record,fetchImpl,now])assert.equal(typeof fn,'function');
 const tokens=Object.fromEntries(keys.map(k=>{
  const token=env[draft.lanes[k].secret];assert.ok(typeof token==='string'&&token.length>=24&&token.length<=512&&!/\s/.test(token),'designated credential unavailable');return [k,token];
 }));
 assert.ok(new Set(Object.values(tokens)).size===3,'independent credential values required');
 // Never expose tokens in returned object, journal or subprocess environment.
 const storageSpecs=specs.filter(s=>s.type!=='worker');
 const dbName=plan.resourceNames.d1,r2Names=storageSpecs.filter(s=>s.type==='r2').map(s=>s.name);
 let observedDbId=null,createdDbId=null;const createdBuckets=new Set();
 const tokenIds={};
 const exactAdmission=async purpose=>{
  const a=await readNativeAdmission(purpose);
  assert.equal(a.kind,'M12_NATIVE_PROTECTED_CREDENTIAL_ADMISSION');
  assert.equal(a.repository,env.GITHUB_REPOSITORY);assert.equal(a.workflowHead,env.GITHUB_SHA);
  assert.equal(a.runId,plan.runId);assert.equal(a.planHash,planHash);assert.equal(a.policySha256,credentialPolicySha256);
  assert.equal(a.environment,env.PINO_M12_PROTECTED_ENVIRONMENT);assert.equal(a.event,env.GITHUB_EVENT_NAME);assert.equal(a.branch,env.GITHUB_REF);
  assert.equal(a.attempt,1);assert.equal(a.nativeReviewReadback,true);assert.equal(a.reviewState,'approved');assert.equal(a.reviewer,'vmtct');
  assert.equal(a.scopeAdmission,'EXPLICIT_ACCOUNT_SCOPE_AND_DISPOSABLE_FENCE_APPROVED');assert.equal(a.providerScope,draft.providerScope);assert.equal(a.namespaceScope,draft.namespaceScope);
  assert.equal(a.policyReadbackSource,'AUTHORIZED_ACCOUNT_POLICY_DETAILS');assert.equal(a.synthetic,false);assert.equal(a.releaseAuthorized,false);
  assert.match(a.approvalReceiptSha256,/^[a-f0-9]{64}$/);
  return a;
 };
 const request=async(lane,method,path,body)=>{
  assert.ok(keys.includes(lane));assert.ok(path.startsWith(base+'/')&&!path.includes('#')&&!path.includes('\\'));
  // No remote redirects or inherited generic token. Sanitize all failures.
  let r;try{r=await fetchImpl(origin+prefix+path,{method,redirect:'error',headers:{Authorization:'Bearer '+tokens[lane],Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(30000)});}catch{throw Error('M12_PROVIDER_TRANSPORT_FAILED');}
  if(!r?.ok)throw Error('M12_PROVIDER_HTTP_'+(Number.isInteger(r?.status)?r.status:'UNKNOWN'));
  const reader=r.body?.getReader();assert.ok(reader,'provider JSON body missing');let size=0;const chunks=[];
  try{for(;;){const x=await reader.read();if(x.done)break;size+=x.value.length;if(size>4*1024*1024){await reader.cancel();throw Error('M12_PROVIDER_RESPONSE_LIMIT')}chunks.push(Buffer.from(x.value));}}
  finally{reader.releaseLock();}
  let j;try{j=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Error('M12_PROVIDER_JSON_INVALID');}
  assert.ok(j?.success===true&&Array.isArray(j.errors)&&j.errors.length===0,'provider result not proven');
  return j;
 };
 const readNativeEvidence=async(purpose,{requiredLanes})=>{
  const admission=await exactAdmission(purpose);
  await assertNativeFence({purpose,runId:plan.runId,planHash,policySha256:credentialPolicySha256});
  assert.ok(Array.isArray(requiredLanes)&&requiredLanes.length>0&&requiredLanes.every(k=>keys.includes(k)));
  const policyDetails={},tokenVerification={};
  for(const k of requiredLanes){
   const v=(await request(k,'GET',base+'/tokens/verify')).result;
   assert.ok(v&&hex.test(v.id)&&v.status==='active','native token not active');
   if(tokenIds[k]!==undefined)assert.equal(v.id,tokenIds[k],'native token identity drift');
   tokenIds[k]=v.id;
   const p=await readAccountPolicyDetails(v.id);
   // Only allowlisted metadata enters verification. Never serialize raw token
   // details or token prefix/suffix, and never print raw provider responses.
   assert.ok(p&&p.id===v.id,'policy readback not bound to token');
   policyDetails[k]={id:p.id,name:p.name,status:p.status,issued_on:p.issued_on,expires_on:p.expires_on,not_before:p.not_before,condition:p.condition,policies:p.policies};
   tokenVerification[k]={id:v.id,status:v.status,expires_on:v.expires_on,not_before:v.not_before};
  }
  return {policyDetails,tokenVerification,nowIso:now(),admission};
 };
 const readAuthority=bindCredentialAuthority({plan,readNativeEvidence,assertNativeFence});
 const checkedRead=async({method,path,body})=>{
  assert.equal(method,'GET');assert.equal(body,undefined);
  const u=new URL(origin+prefix+path);assert.equal(u.origin,origin);
  const p=u.pathname.slice(prefix.length),q=u.searchParams;
  const d1=base+'/d1/database',r2=base+'/r2/buckets';
  if(p===d1){
   assert.equal(q.get('name'),dbName);assert.ok([...q.keys()].length===3&&q.get('per_page')==='1000'&&/^[1-9][0-9]*$/.test(q.get('page')??''));
   const r=await request('read','GET',path);const match=r.result?.filter(x=>x.name===dbName);assert.ok(Array.isArray(match)&&match.length<=1);
   if(match.length){assert.match(match[0].uuid,uuid);observedDbId=match[0].uuid;}
   return r;
  }
  if(p===d1+'/'+observedDbId){assert.ok(observedDbId&&uuid.test(observedDbId)&&!u.search);return request('read','GET',path);}
  if(p===r2){
   assert.ok(oneOf(q.get('name_contains'),r2Names)&&q.get('per_page')==='1000');
   assert.ok([...q.keys()].every(k=>['name_contains','per_page','cursor'].includes(k))&&new Set([...q.keys()]).size===[...q.keys()].length);
   return request('read','GET',path);
  }
  for(const n of r2Names){
   if([r2+'/'+n,r2+'/'+n+'/domains/managed',r2+'/'+n+'/domains/custom'].includes(p)){assert.equal(u.search,'');return request('read','GET',path);}
   if(p===r2+'/'+n+'/objects'){assert.deepEqual([...q.entries()],[['per_page','1']]);return request('read','GET',path);}
  }
  throw Error('M12_STORAGE_READ_OUT_OF_SCOPE');
 };
 const checkedCreate=async({method,path,body})=>{
  assert.equal(method,'POST');assert.deepEqual(Object.keys(body),['name']);
  const db=path===base+'/d1/database'&&body.name===dbName;
  const bucket=path===base+'/r2/buckets'&&oneOf(body.name,r2Names);
  assert.ok(db||bucket,'M12_STORAGE_CREATE_OUT_OF_SCOPE');
  const r=await request('create','POST',path,body);
  assert.equal(r.result?.name,body.name);
  if(db){assert.match(r.result.uuid,uuid);createdDbId=r.result.uuid;}else createdBuckets.add(body.name);
  return r;
 };
 const checkedCleanup=async({method,path,body})=>{
  assert.equal(method,'DELETE');assert.equal(body,undefined);
  assert.ok((createdDbId&&path===base+'/d1/database/'+createdDbId)||[...createdBuckets].some(n=>path===base+'/r2/buckets/'+n),'M12_STORAGE_CLEANUP_OUT_OF_SCOPE');
  return request('cleanup','DELETE',path);
 };
 return {...createGreenfieldStorageProvider({plan,accountId:draft.accountId,read:checkedRead,create:checkedCreate,cleanup:checkedCleanup,readAuthority,assertFence:assertNativeFence,assertNoReferences,record}),readAuthority};
}
