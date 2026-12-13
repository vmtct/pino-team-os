
/** PAP-2724 bounded D1/R2 provider adapter for the private Greenfield cohort.
 * No CLI entrypoint. The protected runner must supply independently authenticated
 * read/create/cleanup transports, verified admission and native writer fence.
 * A local injected transport is never provider qualification. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {exactResources} from './team-m12-greenfield-lifecycle-simulation.mjs';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const hex=/^[a-f0-9]{32}$/i;
const sha=/^[a-f0-9]{64}$/;
const time=t=>typeof t==='string'&&Number.isFinite(Date.parse(t));
const identity=(s,x)=>({name:s.name,type:s.type,providerKey:x.providerKey,createdAt:x.createdAt});
const fingerprint=(s,x)=>digest(identity(s,x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createGreenfieldStorageProvider({plan,accountId,read,create,cleanup,readAuthority,assertFence,assertNoReferences,record}){
 const specs=exactResources(plan).filter(s=>s.type==='d1'||s.type==='r2');
 assert.match(accountId,hex);
 const ids=Object.fromEntries(specs.map(s=>[s.key,s]));
 for(const fn of [read,create,cleanup,readAuthority,assertFence,assertNoReferences,record])assert.equal(typeof fn,'function');
 assert.ok(read!==create&&read!==cleanup&&create!==cleanup,'separate transports required');
 const planHash=digest(plan),runId=plan.runId,base='/accounts/'+accountId,owned=new Map(),createArmed=new Set(),deleteArmed=new Set();
 let credentialSet=null;
 const spec=key=>{assert.ok(Object.hasOwn(ids,key),'unknown storage key');return ids[key];};
 const path=s=>s.type==='d1'?base+'/d1/database':base+'/r2/buckets';
 const note=(stage,s,extra={})=>record({kind:'M12_DISPOSABLE_STORAGE_JOURNAL',stage,runId,planHash,name:s.name,key:s.key,type:s.type,...extra,releaseAuthorized:false});
 // The runner obtains these non-secret identifiers from provider-native policy
 // readback. Presence of a repository secret is not sufficient.
 const authority=async(purpose)=>{
  const a=await readAuthority(purpose);
  assert.equal(a.kind,'M12_PROTECTED_STORAGE_ADMISSION');assert.equal(a.accountId,accountId);assert.equal(a.runId,runId);assert.equal(a.planHash,planHash);assert.equal(a.purpose,purpose);
  assert.equal(a.policyReadbackVerified,true);assert.equal(a.exactScopeVerified,true);assert.equal(a.nativeProtectedReview,true);assert.equal(a.releaseAuthorized,false);
  const c=a.credentials;assert.ok(c&&Object.keys(c).length===3);for(const k of ['read','create','cleanup'])assert.match(c[k],hex);
  assert.equal(new Set(Object.values(c)).size,3,'cleanup custody must be independent');
  if(credentialSet)assert.deepEqual(c,credentialSet);else credentialSet={...c};
  return a;
 };
 const call=async(lane,method,url,body)=>{
  // A request is built exclusively by this adapter, not accepted from callers.
  const fn=lane==='read'?read:lane==='create'?create:cleanup;
  const r=await fn({method,path:url,...(body===undefined?{}:{body})});
  assert.ok(r&&r.success===true,'provider request not proven');
  assert.ok(Array.isArray(r.errors)&&r.errors.length===0);
  return r;
 };
 const list=async s=>{
  const matches=[];
  if(s.type==='d1'){
   let page=1;
   for(;;){
    const q=await call('read','GET',path(s)+'?name='+encodeURIComponent(s.name)+'&page='+page+'&per_page=1000');
    assert.ok(Array.isArray(q.result));assert.equal(q.result_info?.page,page);assert.equal(q.result_info?.count,q.result.length);
    assert.equal(q.result_info?.per_page,1000);
    matches.push(...q.result.filter(x=>x.name===s.name));
    if(q.result.length<1000)break;
    assert.ok(++page<=20,'incomplete D1 inventory');
   }
  }else{
   let cursor;const seen=new Set();
   for(let page=0;;page++){
    assert.ok(page<20,'incomplete R2 inventory');
    const q=await call('read','GET',path(s)+'?name_contains='+encodeURIComponent(s.name)+'&per_page=1000'+(cursor?'&cursor='+encodeURIComponent(cursor):''));
    assert.ok(Array.isArray(q.result?.buckets)&&q.result_info);
    matches.push(...q.result.buckets.filter(x=>x.name===s.name));
    cursor=q.result_info.cursor;
    if(!cursor){assert.ok(q.result.buckets.length<1000,'R2 pagination ambiguous');break;}
    assert.ok(typeof cursor==='string'&&cursor.length<=4096&&!seen.has(cursor),'invalid R2 cursor');seen.add(cursor);
   }
  }
  assert.ok(matches.length<=1,'duplicate storage name');return matches[0]??null;
 };
 const metadata=async s=>{
  const row=await list(s);if(row===null)return null;
  if(s.type==='d1'){
   assert.match(row.uuid,uuid);assert.ok(time(row.created_at));
   const g=(await call('read','GET',path(s)+'/'+row.uuid)).result;
   assert.equal(g.name,s.name);assert.equal(g.uuid,row.uuid);assert.equal(g.created_at,row.created_at);
   return {providerKey:g.uuid,createdAt:g.created_at,private:true};
  }
  assert.equal(row.name,s.name);assert.ok(time(row.creation_date));assert.equal(row.jurisdiction,'default');
  const g=(await call('read','GET',path(s)+'/'+s.name)).result;
  assert.equal(g.name,s.name);assert.equal(g.creation_date,row.creation_date);assert.equal(g.jurisdiction,'default');
  const m=(await call('read','GET',path(s)+'/'+s.name+'/domains/managed')).result;
  const c=(await call('read','GET',path(s)+'/'+s.name+'/domains/custom')).result;
  assert.match(m.bucketId,hex);assert.equal(m.enabled,false);assert.deepEqual(c.domains,[]);
  return {providerKey:m.bucketId,createdAt:g.creation_date,private:true};
 };
 const observe=async key=>{
  const s=spec(key);await authority('READ');const m=await metadata(s);
  if(m===null)return {kind:'ABSENT',name:s.name,type:s.type,readbackSha256:digest({name:s.name,type:s.type,absent:true})};
  const f=fingerprint(s,m),claim=owned.get(key);
  return {kind:claim&&claim.creationFingerprint===f?'OWNED':'UNPROVEN',name:s.name,type:s.type,providerKey:m.providerKey,createdAt:m.createdAt,creationFingerprint:f,readbackSha256:digest(m)};
 };
 const assertEmpty=async s=>{
  if(s.type!=='r2')return;
  const p=await call('read','GET',path(s)+'/'+s.name+'/objects?per_page=1');
  assert.deepEqual(p.result,[]);assert.equal(p.result_info?.is_truncated,false);assert.ok(!p.result_info?.cursor);assert.deepEqual(p.result_info?.delimited??[],[]);
 };
 const createOne=async key=>{
  const s=spec(key);assert.ok(!createArmed.has(key)&&!owned.has(key),'one create attempt only');
  await authority('CREATE');await authority('CLEANUP');await assertFence({runId,planHash,purpose:'CREATE',key});assert.equal((await observe(key)).kind,'ABSENT','storage name not absent');
  await note('CREATE_ARMED',s);createArmed.add(key);
  // Native response is required to claim ownership; a lost response can only
  // be reconciled as absent or unproven by the separate read path.
  const raw=(await call('create','POST',path(s),{name:s.name})).result;
  assert.equal(raw.name,s.name);
  const m=await metadata(s);assert.ok(m&&m.private===true);
  if(s.type==='d1'){assert.equal(m.providerKey,raw.uuid);assert.equal(m.createdAt,raw.created_at);}
  else{assert.equal(m.createdAt,raw.creation_date);assert.equal(raw.jurisdiction,'default');await assertEmpty(s);}
  await assertFence({runId,planHash,purpose:'CREATE_READBACK',key});
  const claim={kind:'OWNED',name:s.name,type:s.type,providerKey:m.providerKey,createdAt:m.createdAt,creationFingerprint:fingerprint(s,m),readbackSha256:digest(m)};
  // Persist exact native identity before exposing it for bindings or cleanup.
  await note('CREATE_OBSERVED',s,{identity:claim});owned.set(key,claim);return structuredClone(claim);
 };
 const removeOne=async(key,expected)=>{
  const s=spec(key),claim=owned.get(key);assert.ok(claim&&same(expected,claim),'exact creation receipt required');
  assert.ok(!deleteArmed.has(key),'one delete attempt only');
  await authority('CLEANUP');await assertFence({runId,planHash,purpose:'CLEANUP',key});
  const now=await observe(key);
  if(now.kind==='ABSENT'){await note('ALREADY_ABSENT',s);return now;}
  assert.equal(now.kind,'OWNED');assert.equal(now.creationFingerprint,claim.creationFingerprint);
  await assertNoReferences({key,name:s.name,type:s.type,providerKey:claim.providerKey,runId,planHash});
  await assertEmpty(s);
  await authority('CLEANUP');await assertFence({runId,planHash,purpose:'DELETE',key});
  const again=await observe(key);assert.equal(again.kind,'OWNED');assert.equal(again.creationFingerprint,claim.creationFingerprint);
  await note('DELETE_ARMED',s,{identity:claim});deleteArmed.add(key);
  // No force, recursive deletes, object purges, fallback transport, or retry.
  let failed=false;try{await call('cleanup','DELETE',path(s)+'/'+(s.type==='d1'?claim.providerKey:s.name));}catch{failed=true;}
  const back=await observe(key);assert.equal(back.kind,'ABSENT','cleanup outcome unresolved');
  await note('DELETE_OBSERVED',s,{responseLost:failed});return back;
 };
 const preflight=async()=>{
  await authority('READ');await authority('CREATE');await authority('CLEANUP');await assertFence({runId,planHash,purpose:'PREFLIGHT'});
  const rows=[];for(const s of specs){const r=await observe(s.key);assert.equal(r.kind,'ABSENT');rows.push(r);}
  return {kind:'M12_STORAGE_PREFLIGHT_OBSERVATION',runId,planHash,rows,releaseAuthorized:false,hostedAcceptance:false};
 };
 return {preflight,observe,createOne,removeOne};
}
