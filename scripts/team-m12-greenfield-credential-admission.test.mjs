
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {credentialPolicyDraft,credentialPolicySha256,expectedCredentialPolicies,verifyCredentialPolicyEvidence,bindCredentialAuthority} from './team-m12-greenfield-credential-admission.mjs';
const draft=credentialPolicyDraft(),nowIso='2026-12-13T10:00:00.000Z',keys=['read','create','cleanup'];
const h=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const plan=JSON.parse(readFileSync(new URL('./fixtures/pap2724-greenfield-topology-draft.json',import.meta.url)));
function evidence(){const policyDetails={},tokenVerification={};for(const [i,k] of keys.entries()){
 const id=String(i+1).repeat(32),expires_on=k==='create'?'2026-12-13T17:00:00.000Z':'2026-12-15T09:00:00.000Z';
 policyDetails[k]={id,name:draft.lanes[k].name,status:'active',issued_on:'2026-12-13T09:00:00.000Z',expires_on,policies:expectedCredentialPolicies(k)};
 tokenVerification[k]={id,status:'active',expires_on};}
 return {policyDetails,tokenVerification,nowIso};}
function admission(){return {kind:'M12_NATIVE_PROTECTED_CREDENTIAL_ADMISSION',repository:'vmtct/pino-team-os',environment:'g5-team-private-rehearsal',event:'issues',branch:'refs/heads/main',attempt:1,runId:plan.runId,planHash:h(plan),policySha256:credentialPolicySha256,providerScope:'ACCOUNT_AND_EXACT_ZONE',namespaceScope:'OPERATOR_ENFORCED',scopeAdmission:'EXPLICIT_ACCOUNT_SCOPE_AND_DISPOSABLE_FENCE_APPROVED',reviewState:'approved',reviewer:'vmtct',nativeReviewReadback:true,policyReadbackSource:'AUTHORIZED_ACCOUNT_POLICY_DETAILS',synthetic:false,releaseAuthorized:false,workflowHead:'a'.repeat(40),approvalReceiptSha256:'b'.repeat(64)};}
test('draft explicitly discloses native account scope and no issuance or hosted authority',()=>{assert.equal(draft.providerSupportsNamespaceRestriction,false);assert.equal(draft.requiresSeparateScopeAdmission,true);assert.equal(draft.issued,false);assert.equal(draft.hostedAuthorized,false);assert.equal(draft.lanes.read.zoneGroups.length,1);assert.equal(draft.lanes.create.zoneGroups.length,0);assert.equal(draft.lanes.cleanup.zoneGroups.length,0);});
test('exact independent policy evidence and TTL pass without granting execution',()=>{const p=verifyCredentialPolicyEvidence(evidence());assert.equal(p.hostedAuthorized,false);assert.equal(p.scopeAdmissionRequired,true);assert.equal(new Set(Object.values(p.credentialIds)).size,3);});
test('policy evidence rejects substitutions, wildcard resources, unexpected groups and mutation grants to reader',()=>{for(const m of [
 e=>e.policyDetails.read.policies[0].permission_groups.push({id:'a'.repeat(32)}),
 e=>e.policyDetails.create.policies[0].resources={'com.cloudflare.api.account.*':'*'},
 e=>e.policyDetails.cleanup.policies.push({effect:'allow',resources:{['com.cloudflare.api.account.zone.'+draft.zoneId]:'*'},permission_groups:[{id:'a'.repeat(32)}]}),
 e=>e.policyDetails.read.policies[0].permission_groups=expectedCredentialPolicies('create')[0].permission_groups,
 e=>e.policyDetails.read.condition={request_ip:{in:['0.0.0.0/0']}},
 e=>e.policyDetails.create.name='cdv2-m4c-writer-20261212-i5'
 ]){const e=evidence();m(e);assert.throws(()=>verifyCredentialPolicyEvidence(e),{name:'AssertionError'});}});
test('wrong token ID, reused token and inactive/short/overlong lifetime denied',()=>{for(const m of [
 e=>e.tokenVerification.read.id='f'.repeat(32),
 e=>{e.policyDetails.cleanup.id=e.policyDetails.create.id;e.tokenVerification.cleanup.id=e.policyDetails.create.id},
 e=>e.tokenVerification.create.status='disabled',
 e=>{e.policyDetails.create.expires_on='2026-12-13T10:30:00.000Z';e.tokenVerification.create.expires_on=e.policyDetails.create.expires_on},
 e=>{e.policyDetails.create.expires_on='2026-12-14T10:00:00.000Z';e.tokenVerification.create.expires_on=e.policyDetails.create.expires_on},
 e=>{e.policyDetails.cleanup.expires_on='2026-12-13T18:00:00.000Z';e.tokenVerification.cleanup.expires_on=e.policyDetails.cleanup.expires_on}
 ]){const e=evidence();m(e);assert.throws(()=>verifyCredentialPolicyEvidence(e),{name:'AssertionError'});}});
test('cannot wire draft alone, synthetic proof, wrong run, or missing native scope admission',async()=>{for(const m of [
 a=>a.scopeAdmission='PREPARATION_ONLY',a=>a.synthetic=true,a=>a.runId='2',a=>a.nativeReviewReadback=false,a=>a.releaseAuthorized=true,a=>a.policySha256='0'.repeat(64),a=>a.reviewState='pending'
 ]){const a=admission();m(a);const f=bindCredentialAuthority({plan,readNativeEvidence:async()=>({...evidence(),admission:a}),assertNativeFence:async()=>{}});await assert.rejects(()=>f('CREATE'),{name:'AssertionError'});}});
test('stable exact admission can wire all three lanes; fence failure and rotation fail closed',async()=>{let drift=false,blocked=false;const f=bindCredentialAuthority({plan,readNativeEvidence:async(_purpose,{requiredLanes})=>{const e=evidence();if(drift){e.policyDetails.read.id='9'.repeat(32);e.tokenVerification.read.id='9'.repeat(32);}for(const k of keys)if(!requiredLanes.includes(k)){delete e.policyDetails[k];delete e.tokenVerification[k];}return {...e,admission:admission()}},assertNativeFence:async()=>{assert.equal(blocked,false);}});for(const purpose of ['READ','CREATE','CLEANUP'])assert.equal((await f(purpose)).purpose,purpose);blocked=true;await assert.rejects(()=>f('CLEANUP'));blocked=false;drift=true;await assert.rejects(()=>f('CREATE'));});
test('cleanup and readback remain eligible after the original writer expires or is revoked',async()=>{
 let writerRevoked=false;const requested=[];
 const f=bindCredentialAuthority({plan,readNativeEvidence:async(purpose,{requiredLanes})=>{
  requested.push({purpose,lanes:requiredLanes});
  const e=evidence();
  if(writerRevoked){e.nowIso='2026-12-13T18:00:00.000Z';e.policyDetails.create.status='disabled';e.tokenVerification.create.status='disabled';}
  for(const k of keys)if(!requiredLanes.includes(k)){delete e.policyDetails[k];delete e.tokenVerification[k];}
  return {...e,admission:admission()};
 },assertNativeFence:async()=>{}});
 const before=await f('CREATE');writerRevoked=true;
 const cleanup=await f('CLEANUP');const readback=await f('READ');
 assert.deepEqual(cleanup.credentials,before.credentials);assert.deepEqual(readback.credentials,before.credentials);
 assert.deepEqual(requested.slice(1).map(r=>r.lanes),[['read','cleanup'],['read','cleanup']]);
 await assert.rejects(()=>f('CREATE'),{name:'AssertionError'});
});
test('cannot bootstrap cleanup without prior full credential admission; cleanup rotation remains denied',async()=>{
 let newCleanup=false,writerMissing=true;
 const f=bindCredentialAuthority({plan,readNativeEvidence:async(purpose,{requiredLanes})=>{
  const e=evidence();
  if(writerMissing){delete e.policyDetails.create;delete e.tokenVerification.create;}
  if(newCleanup){e.policyDetails.cleanup.id='9'.repeat(32);e.tokenVerification.cleanup.id='9'.repeat(32);}
  for(const k of keys)if(!requiredLanes.includes(k)){delete e.policyDetails[k];delete e.tokenVerification[k];}
  return {...e,admission:admission()};
 },assertNativeFence:async()=>{}});
 await assert.rejects(()=>f('CLEANUP'),{name:'AssertionError'});
 writerMissing=false;await f('CREATE');newCleanup=true;
 await assert.rejects(()=>f('CLEANUP'),{name:'AssertionError'});
});
