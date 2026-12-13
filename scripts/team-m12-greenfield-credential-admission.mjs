
/** PAP-2724 M12: credential policy preparation and verification.
 * No token minting, secret storage, network calls, or credential disclosure.
 * A pure local validation receipt is not protected execution authority. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const h=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const hex=/^[a-f0-9]{32}$/;
const sha=/^[a-f0-9]{64}$/;
const keys=['read','create','cleanup'];
const exact=(x,y)=>assert.deepEqual(Object.keys(x).sort(),[...y].sort());
const date=(t)=>{assert.equal(typeof t,'string','invalid credential time');const n=Date.parse(t);assert.ok(Number.isFinite(n),'invalid credential time');return n};
const draft=JSON.parse(readFileSync(new URL('./fixtures/pap2724-m12-credential-policy-draft.json',import.meta.url),'utf8'));
export const credentialPolicyDraft=()=>structuredClone(draft);
export const credentialPolicySha256=h(draft);
export function expectedCredentialPolicies(lane){
 assert.ok(keys.includes(lane));
 const l=draft.lanes[lane];
 const p=[{effect:'allow',resources:{['com.cloudflare.api.account.'+draft.accountId]:'*'},permission_groups:l.accountGroups.map(g=>({id:g.id}))}];
 if(l.zoneGroups.length)p.push({effect:'allow',resources:{['com.cloudflare.api.account.zone.'+draft.zoneId]:'*'},permission_groups:l.zoneGroups.map(g=>({id:g.id}))});
 return p;
}
function normPolicies(p){
 assert.ok(Array.isArray(p)&&p.length>0);
 return p.map(x=>{
  assert.equal(x.effect,'allow');assert.ok(x.resources&&typeof x.resources==='object'&&!Array.isArray(x.resources));
  const resources=Object.fromEntries(Object.entries(x.resources).sort());
  assert.ok(Object.values(resources).every(v=>v==='*'));
  assert.ok(Array.isArray(x.permission_groups)&&x.permission_groups.length>0);
  const ids=x.permission_groups.map(g=>{assert.match(g.id,hex);return g.id}).sort();
  assert.equal(new Set(ids).size,ids.length);
  return {effect:'allow',resources,groups:ids};
 }).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'));
}
function verifyLanes({policyDetails,tokenVerification,nowIso,lanes,initial}){
 exact(policyDetails,lanes);exact(tokenVerification,lanes);
 const now=date(nowIso),rows={};const ids=[];
 for(const k of lanes){
  const expected=draft.lanes[k],p=policyDetails[k],v=tokenVerification[k];
  assert.ok(p&&v);assert.match(p.id,hex);assert.equal(p.id,v.id);assert.equal(p.name,expected.name);
  assert.equal(p.status,'active');assert.equal(v.status,'active');
  assert.deepEqual(normPolicies(p.policies),normPolicies(expectedCredentialPolicies(k)),'permission policy drift');
  // IP conditions, additional restrictions, or scope changes must receive a
  // new exact policy review instead of silently accepting changed custody.
  assert.ok(p.condition===undefined||p.condition===null||Object.keys(p.condition).length===0,'unexpected token condition');
  const issued=date(p.issued_on),expires=date(p.expires_on);
  assert.equal(date(v.expires_on),expires);
  if(p.not_before!=null){assert.ok(date(p.not_before)<=now);assert.equal(date(v.not_before),date(p.not_before));}
  else assert.ok(v.not_before==null);
  assert.ok(issued<=now&&expires>now&&expires-issued<=expected.maxLifetimeHours*3600000,'credential lifetime drift');
  assert.ok(expires-now>=(initial?expected.minRemainingMinutes:5)*60000,'credential remaining lifetime too short');
  ids.push(p.id);
  // Record hashes, not raw secret values, token prefixes/suffixes or account
  // administrator credentials. Native token IDs stay within protected runtime.
  rows[k]={id:p.id,expiresOn:p.expires_on,issuedOn:p.issued_on,policyDigest:h(normPolicies(p.policies))};
 }
 assert.equal(new Set(ids).size,lanes.length,'credential identities must be independent');
 return rows;
}
export function verifyCredentialPolicyEvidence({policyDetails,tokenVerification,nowIso}){
 const rows=verifyLanes({policyDetails,tokenVerification,nowIso,lanes:keys,initial:true});
 for(const k of ['read','cleanup'])assert.ok(date(rows[k].expiresOn)-date(rows.create.expiresOn)>=12*3600000,'recovery credential must outlast writer');
 const credentialIds=Object.fromEntries(keys.map(k=>[k,rows[k].id]));
 return {kind:'PAP2724_M12_CREDENTIAL_POLICY_EVIDENCE',policySha256:credentialPolicySha256,accountId:draft.accountId,scope:draft.scope,providerScope:draft.providerScope,namespaceScope:draft.namespaceScope,credentialIds,rows,observedAt:nowIso,scopeAdmissionRequired:true,hostedAuthorized:false,releaseAuthorized:false};
}
// Wire the verified evidence into the storage adapter only when an independent
// protected runner supplies actual native approval and exact scope admission.
// This does not authenticate the supplied observations; the runner must obtain
// them from Cloudflare and GitHub rather than a local fixture or issue text.
export function bindCredentialAuthority({plan,readNativeEvidence,assertNativeFence}){
 assert.equal(typeof readNativeEvidence,'function');assert.equal(typeof assertNativeFence,'function');
 assert.equal(plan.scope,draft.scope);assert.match(plan.runId,/^[1-9][0-9]{0,14}$/);
 const planHash=h(plan);
 let stable=null;
 return async purpose=>{
  assert.ok(['READ','CREATE','CLEANUP'].includes(purpose));
  // After an exact first admission, independent cleanup and its readbacks
  // must not need the writer token. A revoked writer must not be probed or
  // used to block cleanup. CREATE always requires all three live credentials.
  const full=stable===null||purpose==='CREATE';
  const lanes=full?keys:['read','cleanup'];
  const observed=await readNativeEvidence(purpose,{requiredLanes:[...lanes]});
  const {policyDetails,tokenVerification,nowIso,admission}=observed;
  const rows=full?verifyCredentialPolicyEvidence({policyDetails,tokenVerification,nowIso}).rows:
   {...stable.rows,...verifyLanes({policyDetails,tokenVerification,nowIso,lanes,initial:false})};
  assert.equal(admission.kind,'M12_NATIVE_PROTECTED_CREDENTIAL_ADMISSION');
  assert.equal(admission.repository,'vmtct/pino-team-os');assert.equal(admission.environment,'g5-team-private-rehearsal');
  assert.equal(admission.event,'issues');assert.equal(admission.branch,'refs/heads/main');assert.equal(admission.attempt,1);
  assert.equal(admission.runId,plan.runId);assert.equal(admission.planHash,planHash);assert.equal(admission.policySha256,credentialPolicySha256);
  assert.equal(admission.providerScope,'ACCOUNT_AND_EXACT_ZONE');assert.equal(admission.namespaceScope,'OPERATOR_ENFORCED');
  assert.equal(admission.scopeAdmission,'EXPLICIT_ACCOUNT_SCOPE_AND_DISPOSABLE_FENCE_APPROVED');
  assert.equal(admission.reviewState,'approved');assert.equal(admission.reviewer,'vmtct');assert.equal(admission.nativeReviewReadback,true);
  assert.equal(admission.policyReadbackSource,'AUTHORIZED_ACCOUNT_POLICY_DETAILS');assert.equal(admission.synthetic,false);
  assert.equal(admission.releaseAuthorized,false);assert.match(admission.workflowHead,/^[a-f0-9]{40}$/);
  assert.match(admission.approvalReceiptSha256,sha);
  const fingerprint=h({credentials:rows,workflowHead:admission.workflowHead,approval:admission.approvalReceiptSha256});
  if(stable!==null)assert.equal(fingerprint,stable.fingerprint,'credential or approval changed during lifecycle');
  await assertNativeFence({purpose,runId:plan.runId,planHash,policySha256:credentialPolicySha256});
  if(stable===null)stable={fingerprint,rows:structuredClone(rows)};
  return {kind:'M12_PROTECTED_STORAGE_ADMISSION',purpose,runId:plan.runId,planHash,accountId:draft.accountId,policyReadbackVerified:true,exactScopeVerified:true,nativeProtectedReview:true,credentials:Object.fromEntries(keys.map(k=>[k,rows[k].id])),releaseAuthorized:false};
 };
}
