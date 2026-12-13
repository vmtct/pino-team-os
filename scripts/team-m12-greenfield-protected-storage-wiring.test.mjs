
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {credentialPolicyDraft,credentialPolicySha256,expectedCredentialPolicies} from './team-m12-greenfield-credential-admission.mjs';
import {createProtectedGreenfieldStorageWiring} from './team-m12-greenfield-protected-storage-wiring.mjs';
const draft=credentialPolicyDraft(),plan=JSON.parse(readFileSync(new URL('./fixtures/pap2724-greenfield-topology-draft.json',import.meta.url)));
const h=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'),keys=['read','create','cleanup'],base='/client/v4/accounts/'+draft.accountId,dbId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
function harness({badApproval=false,badPolicy=false,wrongEnv=false}={}){
 const env={GITHUB_REPOSITORY:'vmtct/pino-team-os',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'issues',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:plan.runId,GITHUB_ACTOR:'vmtct',GITHUB_TRIGGERING_ACTOR:'vmtct',GITHUB_SHA:'a'.repeat(40),PINO_M12_PROTECTED_ENVIRONMENT:'g5-team-private-rehearsal'};
 if(wrongEnv)env.GITHUB_REF='refs/heads/local';
 const tokens={},details={},trace=[],journal=[],rows=new Map();
 let revoked=false,clock='2026-12-13T10:00:00.000Z';
 for(const [i,k] of keys.entries()){
  const token='synthetic-local-test-'+k+'-not-a-provider-token',id=String(i+1).repeat(32);
  env[draft.lanes[k].secret]=tokens[k]=token;
  const expires_on=k==='create'?'2026-12-13T17:00:00.000Z':'2026-12-15T09:00:00.000Z';
  details[k]={id,name:draft.lanes[k].name,status:'active',issued_on:'2026-12-13T09:00:00.000Z',expires_on,policies:expectedCredentialPolicies(k)};
 }
 if(badPolicy)details.read.policies.push({effect:'allow',resources:{'com.cloudflare.api.account.*':'*'},permission_groups:[{id:'f'.repeat(32)}]});
 const created='2026-12-13T10:00:00.000Z';
 const ok=(result,result_info)=>Response.json({success:true,errors:[],result,...(result_info?{result_info}:{})});
 const fetchImpl=async(url,opts)=>{
  const u=new URL(url);assert.equal(u.origin,'https://api.cloudflare.com');assert.equal(opts.redirect,'error');
  const k=keys.find(k=>opts.headers.Authorization==='Bearer '+tokens[k]);assert.ok(k);
  trace.push({lane:k,method:opts.method,path:u.pathname});
  if(u.pathname===base+'/tokens/verify'){
   if(k==='create'&&revoked)return new Response('',{status:403});
   const {id,status,expires_on}=details[k];return ok({id,status,expires_on});
  }
  const p=u.pathname,d1=base+'/d1/database',r2=base+'/r2/buckets',method=opts.method;
  if(method==='POST'){assert.equal(k,'create');assert.equal(revoked,false);const {name}=JSON.parse(opts.body);assert.ok(!rows.has(name));const row=p===d1?{name,uuid:dbId,created_at:created}:{name,creation_date:created,jurisdiction:'default',bucketId:'d'.repeat(32)};rows.set(name,row);return ok(row);}
  if(method==='DELETE'){assert.equal(k,'cleanup');const name=p.endsWith(dbId)?plan.resourceNames.d1:p.split('/').at(-1);assert.ok(rows.has(name));rows.delete(name);return ok({});}
  assert.equal(k,'read');assert.equal(method,'GET');
  if(p===d1){const arr=[...rows.values()].filter(x=>x.uuid&&x.name===u.searchParams.get('name'));return ok(arr,{page:1,per_page:1000,count:arr.length});}
  if(p===d1+'/'+dbId){return ok(rows.get(plan.resourceNames.d1));}
  if(p===r2)return ok({buckets:[...rows.values()].filter(x=>x.bucketId&&x.name===u.searchParams.get('name_contains'))},{total_count:rows.size});
  if(p.startsWith(r2+'/')){const [name,...tail]=p.slice(r2.length+1).split('/');const row=rows.get(name);assert.ok(row);
   if(tail.join('/')==='domains/managed')return ok({bucketId:row.bucketId,enabled:false});
   if(tail.join('/')==='domains/custom')return ok({domains:[]});
   if(tail.join('/')==='objects')return ok([],{is_truncated:false});
   return ok(row);
  }
  throw Error('unexpected endpoint');
 };
 const args={plan,env,readNativeAdmission:async()=>({kind:'M12_NATIVE_PROTECTED_CREDENTIAL_ADMISSION',repository:env.GITHUB_REPOSITORY,environment:env.PINO_M12_PROTECTED_ENVIRONMENT,event:env.GITHUB_EVENT_NAME,branch:env.GITHUB_REF,attempt:1,runId:plan.runId,planHash:h(plan),policySha256:credentialPolicySha256,providerScope:draft.providerScope,namespaceScope:draft.namespaceScope,scopeAdmission:badApproval?'PREPARATION_ONLY':'EXPLICIT_ACCOUNT_SCOPE_AND_DISPOSABLE_FENCE_APPROVED',reviewState:'approved',reviewer:'vmtct',nativeReviewReadback:true,policyReadbackSource:'AUTHORIZED_ACCOUNT_POLICY_DETAILS',synthetic:false,releaseAuthorized:false,workflowHead:env.GITHUB_SHA,approvalReceiptSha256:'b'.repeat(64)}),readAccountPolicyDetails:async id=>structuredClone(Object.values(details).find(x=>x.id===id)),assertNativeFence:async()=>{},assertNoReferences:async()=>{},record:async r=>journal.push(r),fetchImpl,now:()=>clock};
 return {args,trace,journal,rows,revoke(){revoked=true;clock='2026-12-13T18:00:00.000Z';}};
}
test('native transport wiring denies non-protected context before any API call',()=>{const x=harness({wrongEnv:true});assert.throws(()=>createProtectedGreenfieldStorageWiring(x.args),{name:'AssertionError'});assert.equal(x.trace.length,0);});
test('preparation-only scope and policy drift stop before any storage mutation',async()=>{for(const a of [{badApproval:true},{badPolicy:true}]){const x=harness(a),p=createProtectedGreenfieldStorageWiring(x.args);await assert.rejects(()=>p.createOne('d1'));assert.ok(!x.trace.some(r=>r.method==='POST'||r.method==='DELETE'));}});
test('three native credential lanes, exact DB identity, independent cleanup after writer revocation',async()=>{
 const x=harness(),p=createProtectedGreenfieldStorageWiring(x.args);
 await p.preflight();const db=await p.createOne('d1');const media=await p.createOne('media');
 assert.equal(db.providerKey,dbId);
 const before=x.trace.length;x.revoke();
 assert.equal((await p.removeOne('media',media)).kind,'ABSENT');
 assert.equal((await p.removeOne('d1',db)).kind,'ABSENT');
 assert.equal(x.rows.size,0);
 assert.ok(!x.trace.slice(before).some(r=>r.lane==='create'));
 assert.equal(x.trace.filter(r=>r.method==='POST'&&r.lane==='create').length,2);
 assert.equal(x.trace.filter(r=>r.method==='DELETE'&&r.lane==='cleanup').length,2);
 assert.ok(x.journal.every(r=>!JSON.stringify(r).includes('not-a-provider-token')));
});
