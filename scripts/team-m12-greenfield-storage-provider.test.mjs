
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createGreenfieldStorageProvider} from './team-m12-greenfield-storage-provider.mjs';
const plan=JSON.parse(readFileSync(new URL('./fixtures/pap2724-greenfield-topology-draft.json',import.meta.url)));
const h=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const account='1'.repeat(32),base='/accounts/'+account,created='2026-12-13T09:00:00.000Z',dbId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
function harness({createLost=false,deleteLost=false,cleanupDenied=false,publicBucket=false,nonempty=false,refExists=false,preexisting=false,drift=false,badPage=false,sameCredentials=false,denyRead=false}={}){
 const trace=[],journal=[],rows=new Map(),creds={read:'a'.repeat(32),create:'b'.repeat(32),cleanup:sameCredentials?'b'.repeat(32):'c'.repeat(32)};
 const planHash=h(plan);const keyName=k=>plan.resourceNames[k];
 const mk=name=>name===keyName('d1')?{name,uuid:dbId,created_at:created}:{name,creation_date:created,jurisdiction:'default',bucketId:'d'.repeat(32)};
 if(preexisting)rows.set(keyName('d1'),mk(keyName('d1')));
 const ok=(result,result_info)=>({success:true,errors:[],result,...(result_info?{result_info}:{})});
 const read=async({method,path})=>{
  trace.push(['read',method,path]);assert.equal(method,'GET');if(denyRead)throw Error('read denied');
  const url=new URL('https://test.invalid'+path),p=url.pathname;
  if(p===base+'/d1/database'){const arr=[...rows.values()].filter(x=>x.uuid&&x.name===url.searchParams.get('name'));return ok(arr,{page:1,per_page:1000,count:badPage?99:arr.length});}
  if(p===base+'/d1/database/'+dbId){const v=[...rows.values()].find(x=>x.uuid===dbId);assert.ok(v);return ok(v);}
  if(p===base+'/r2/buckets'){const q=url.searchParams.get('name_contains');return ok({buckets:[...rows.values()].filter(x=>x.bucketId&&x.name.includes(q))},{total_count:rows.size});}
  if(p.startsWith(base+'/r2/buckets/')){
   const [name,...tail]=p.slice((base+'/r2/buckets/').length).split('/');const r=rows.get(name);assert.ok(r);
   if(tail.join('/')==='domains/managed')return ok({bucketId:drift&&trace.some(x=>x[0]==='delete-check')?'e'.repeat(32):r.bucketId,enabled:publicBucket});
   if(tail.join('/')==='domains/custom')return ok({domains:[]});
   if(tail.join('/')==='objects')return ok(nonempty?[{key:'synthetic'}]:[],{is_truncated:false});
   return ok(r);
  }throw Error('unexpected read');
 };
 const create=async({method,path,body})=>{trace.push(['create',method,path,body]);assert.equal(method,'POST');assert.ok([base+'/d1/database',base+'/r2/buckets'].includes(path));assert.ok(!rows.has(body.name));assert.deepEqual(Object.keys(body),['name']);const row=mk(body.name);rows.set(body.name,row);if(createLost)throw Error('response lost');return ok(row);};
 const cleanup=async({method,path})=>{trace.push(['cleanup',method,path]);assert.equal(method,'DELETE');const name=path.endsWith(dbId)?keyName('d1'):path.split('/').at(-1);assert.ok(Object.values(plan.resourceNames).includes(name));rows.delete(name);if(deleteLost)throw Error('lost response');return ok({});};
 const provider=createGreenfieldStorageProvider({plan,accountId:account,read,create,cleanup,readAuthority:async purpose=>{if(cleanupDenied&&purpose==='CLEANUP')throw Error('no cleanup authority');return {kind:'M12_PROTECTED_STORAGE_ADMISSION',purpose,runId:plan.runId,planHash,accountId:account,policyReadbackVerified:true,exactScopeVerified:true,nativeProtectedReview:true,releaseAuthorized:false,credentials:creds};},assertFence:async()=>{},assertNoReferences:async()=>{trace.push(['delete-check']);assert.equal(refExists,false);},record:async e=>{journal.push(e);}});
 return {provider,trace,journal,rows};
}
test('all four disposable resources create/readback/cleanup; separate mutation lanes',async()=>{const a=harness();await a.provider.preflight();const receipts={};for(const k of ['d1','media','staffDocs','memberMedia']){receipts[k]=await a.provider.createOne(k);assert.equal((await a.provider.observe(k)).kind,'OWNED');}for(const k of ['memberMedia','staffDocs','media','d1'])await a.provider.removeOne(k,receipts[k]);assert.equal(a.rows.size,0);assert.equal(a.trace.filter(x=>x[0]==='create').length,4);assert.equal(a.trace.filter(x=>x[0]==='cleanup').length,4);assert.equal(a.journal.filter(x=>x.stage==='CREATE_ARMED').length,4);assert.equal(a.journal.filter(x=>x.stage==='DELETE_ARMED').length,4);});
test('reject same credential and missing independent cleanup authority before create',async()=>{for(const args of [{sameCredentials:true},{cleanupDenied:true}]){const a=harness(args);await assert.rejects(()=>a.provider.createOne('d1'));assert.ok(!a.trace.some(x=>x[0]==='create'));}});
test('pre-existing D1 and malformed inventory cannot authorize create',async()=>{for(const args of [{preexisting:true},{badPage:true},{denyRead:true}]){const a=harness(args);await assert.rejects(()=>a.provider.createOne('d1'));assert.ok(!a.trace.some(x=>x[0]==='create'));}});
test('lost create response is unproven and cannot be deleted or retried',async()=>{const a=harness({createLost:true});await assert.rejects(()=>a.provider.createOne('d1'));assert.equal((await a.provider.observe('d1')).kind,'UNPROVEN');await assert.rejects(()=>a.provider.createOne('d1'));await assert.rejects(()=>a.provider.removeOne('d1',{}));assert.equal(a.trace.filter(x=>x[0]==='create').length,1);assert.ok(!a.trace.some(x=>x[0]==='cleanup'));});
test('lost delete response reconciled by independent absence; no repeat delete',async()=>{const a=harness({deleteLost:true});const o=await a.provider.createOne('d1');assert.equal((await a.provider.removeOne('d1',o)).kind,'ABSENT');await assert.rejects(()=>a.provider.removeOne('d1',o));assert.equal(a.trace.filter(x=>x[0]==='cleanup').length,1);});
test('public R2 or nonempty bucket prevents ownership claim',async()=>{for(const args of [{publicBucket:true},{nonempty:true}]){const a=harness(args);await assert.rejects(()=>a.provider.createOne('media'));assert.ok(!a.trace.some(x=>x[0]==='cleanup'));}});
test('reference or changed native bucket identity prevents delete',async()=>{for(const args of [{refExists:true},{drift:true}]){const a=harness(args);const o=await a.provider.createOne('media');await assert.rejects(()=>a.provider.removeOne('media',o));assert.ok(!a.trace.some(x=>x[0]==='cleanup'));}});
test('arbitrary storage keys, mutated receipts and nonstorage resources rejected',async()=>{const a=harness();await assert.rejects(()=>a.provider.createOne('pino-core'));await assert.rejects(()=>a.provider.createOne('core'));const r=await a.provider.createOne('d1');await assert.rejects(()=>a.provider.removeOne('d1',{...r,providerKey:'other'}));assert.ok(!a.trace.some(x=>x[0]==='cleanup'));});
