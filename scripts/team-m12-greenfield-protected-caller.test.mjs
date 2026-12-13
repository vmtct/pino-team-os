
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {credentialPolicyDraft} from './team-m12-greenfield-credential-admission.mjs';
import {observeRevokedStaffContext} from './team-m12-greenfield-native-smoke.mjs';
import {prepareM12PrivateCallerClient,createM12FixtureRevoker,runProtectedGreenfieldCaller} from './team-m12-greenfield-protected-caller.mjs';
const plan=JSON.parse(readFileSync(new URL('./fixtures/pap2724-greenfield-topology-draft.json',import.meta.url))),inputBytes=readFileSync(new URL('./fixtures/pap2724-greenfield-input-draft.json',import.meta.url));
const id=n=>'019d0000-0001-7000-8000-'+String(n).padStart(12,'0'),draft=credentialPolicyDraft(),h=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const identities={founder:{email:'qa-pap2724-founder@example.invalid',userId:id(1),staffMemberId:null},manager:{email:'qa-pap2724-manager@example.invalid',userId:id(2),staffMemberId:id(3)},staff:{email:'qa-pap2724-staff@example.invalid',userId:id(4),staffMemberId:id(5)}};
const cohort={identities,centerId:id(6),foreignCenterId:id(7),assignments:{manager:id(8),staff:id(9)}};
const database={name:plan.resourceNames.d1,kind:'OWNED',type:'d1',providerKey:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',creationFingerprint:'a'.repeat(64)};
const seed={kind:'M12_EXACT_SYNTHETIC_SEED_READBACK',databaseId:database.providerKey,syntheticOnly:true,migrations:219,identities:3,centers:2,exactReadback:true,liveData:false,seedSha256:'b'.repeat(64),cohort,releaseAuthorized:false};
const env={GITHUB_REPOSITORY:'vmtct/pino-team-os',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'issues',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:plan.runId,GITHUB_ACTOR:'vmtct',GITHUB_TRIGGERING_ACTOR:'vmtct',GITHUB_SHA:'a'.repeat(40),PINO_M12_PROTECTED_ENVIRONMENT:'g5-team-private-rehearsal'};
for(const k of ['read','create','cleanup'])env[draft.lanes[k].secret]='synthetic-only-test-token-'+k;
const base={plan,seed,database,inputBytes,env};
test('one remote CALLER service only, no public preview or direct serving binding',()=>{
 const r=prepareM12PrivateCallerClient(base);assert.deepEqual(r.config.services,[{binding:'CALLER',service:plan.resourceNames.caller,remote:true}]);assert.equal(r.config.workers_dev,false);assert.equal(r.config.preview_urls,false);assert.equal(r.hostedAuthorized,false);
 assert.throws(()=>prepareM12PrivateCallerClient({...base,database:{...database,name:'pino-core-d1'}}),{name:'AssertionError'});
 assert.throws(()=>prepareM12PrivateCallerClient({...base,seed:{...seed,cohort:{...cohort,assignments:{manager:cohort.identities.founder.userId,staff:cohort.assignments.staff}}}}),{name:'AssertionError'});
});
test('revoked TOS 200 is denial only for same identity and no entitled data',async()=>{
 const row={...identities.staff,founderMode:false,centers:[],termWeeks:[]};assert.equal(await observeRevokedStaffContext(Response.json({data:row}),identities.staff),200);
 assert.equal(await observeRevokedStaffContext(new Response(null,{status:403}),identities.staff),403);
 for(const p of [{centers:[{id:cohort.centerId}]},{termWeeks:[{id:id(11)}]},{founderMode:true},{permissionKeys:['workforce.availability.submit']},{userId:identities.manager.userId},{entitled:true}])await assert.rejects(()=>observeRevokedStaffContext(Response.json({data:{...row,...p}}),identities.staff),{name:'AssertionError'});
});
function revoker({wrongIdentity=false,lost=false,drift=false}={}){
 const journal=[],trace=[],rows={};
 for(const role of ['manager','staff'])rows[cohort.assignments[role]]={id:cohort.assignments[role],user_id:identities[role].userId,scope_type:'CENTER',scope_id:cohort.centerId,status:'active',removed_at:null,removed_by_user_id:null,role_key:'qa-pap2724-'+role};
 if(wrongIdentity)rows[cohort.assignments.manager].user_id=identities.founder.userId;
 const f=createM12FixtureRevoker({...base,storage:{observe:async()=>drift?{...database,providerKey:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}:database,readAuthority:async()=>{}},assertFence:async()=>{},record:async x=>journal.push(x),now:()=> '2026-12-13T10:00:00.000Z',fetchImpl:async(url,opt)=>{
  assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+draft.accountId+'/d1/database/'+database.providerKey+'/query');
  const q=JSON.parse(opt.body);const lane=q.sql.startsWith('SELECT')?'read':'create';assert.equal(opt.headers.Authorization,'Bearer '+env[draft.lanes[lane].secret]);trace.push(lane);
  if(lane==='read')return Response.json({success:true,errors:[],result:[{success:true,results:[rows[q.params[0]]],meta:{changed_db:false}}]});
  const [at,founder,assignment,user,center,role]=q.params;const r=rows[assignment];assert.equal(r.user_id,user);assert.equal(r.scope_id,center);assert.equal(r.role_key,role);assert.equal(founder,identities.founder.userId);assert.equal(r.status,'active');Object.assign(r,{status:'removed',removed_at:at,removed_by_user_id:founder});
  if(lost)throw Error('lost response');return Response.json({success:true,errors:[],result:[{success:true,meta:{changes:1}}]});
 }});
 return {f,trace,journal,rows};
}
test('only two exact synthetic assignments may be revoked, not founder; readback exact',async()=>{const x=revoker();await assert.rejects(()=>x.f('founder'));for(const k of ['manager','staff']){const r=await x.f(k);assert.equal(r.exactReadback,true);assert.equal(r.nativeRoleCommandAcceptance,false);}await assert.rejects(()=>x.f('manager'));assert.deepEqual(x.trace,['read','create','read','read','create','read']);assert.equal(x.journal.length,4);});
test('fixture identity drift, database drift and lost response cannot permit repeat mutation',async()=>{for(const args of [{wrongIdentity:true},{drift:true},{lost:true}]){const x=revoker(args);await assert.rejects(()=>x.f('manager'));if(args.lost){await assert.rejects(()=>x.f('manager'));assert.equal(x.trace.filter(k=>k==='create').length,1);}else assert.ok(!x.trace.includes('create'));}});
test('before proxy open, missing or changed qualified worker receipt fails closed',async()=>{const root=mkdtempSync(join(tmpdir(),'pino-m12-caller-'));let opened=0;try{await assert.rejects(()=>runProtectedGreenfieldCaller({...base,worker:{revalidateQualified:async()=>({kind:'NOT_QUALIFIED'}),observePrivateClientPerimeter:async()=>{throw Error('not reached')}},storage:{observe:async()=>database,readAuthority:async()=>{}},workRoot:root,assertFence:async()=>{},record:async()=>{},secretFor:async()=>{throw Error('not reached')},revokeFixtureRole:async()=>{throw Error('not reached')},platformProxy:async()=>{opened++;throw Error('not reached')}}));assert.equal(opened,0);}finally{rmSync(root,{recursive:true,force:true});}});
