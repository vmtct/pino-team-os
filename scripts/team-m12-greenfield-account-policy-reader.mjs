import assert from 'node:assert/strict';
import {credentialPolicyDraft} from './team-m12-greenfield-credential-admission.mjs';
const draft=credentialPolicyDraft(),base='/accounts/'+draft.accountId,hex=/^[a-f0-9]{32}$/i;
/** Separately authorized account policy-read source; read-only permission
 * group must be the only scope. This does not issue or store a token. */
export function createM12AccountPolicyReader({token,fetchImpl=fetch,now=()=>new Date().toISOString()}){
 assert.ok(typeof token==='string'&&token.length>=24&&!/\s/.test(token));assert.equal(typeof fetchImpl,'function');assert.equal(typeof now,'function');
 let policyId=null;
 const get=async path=>{
  let r;try{r=await fetchImpl('https://api.cloudflare.com/client/v4'+base+'/tokens/'+path,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(30000)});}catch{throw Error('M12_POLICY_READ_TRANSPORT_FAILED')}
  if(!r?.ok)throw Error('M12_POLICY_READ_HTTP_'+(Number.isInteger(r?.status)?r.status:'UNKNOWN'));
  const b=await r.json();assert.ok(b?.success===true&&Array.isArray(b.errors)&&b.errors.length===0);return b.result;
 };
 const assertAuthority=async()=>{
  const v=await get('verify');assert.match(v.id,hex);assert.equal(v.status,'active');if(policyId!==null)assert.equal(v.id,policyId);
  const p=await get(v.id);assert.equal(p.id,v.id);assert.equal(p.status,'active');
  assert.ok(Date.parse(p.expires_on)>Date.parse(now())&&Date.parse(v.expires_on)===Date.parse(p.expires_on));assert.ok(!p.not_before||Date.parse(p.not_before)<=Date.parse(now()));
  assert.ok(Array.isArray(p.policies)&&p.policies.length===1);
  const a=p.policies[0];assert.equal(a.effect,'allow');assert.deepEqual(a.resources,{['com.cloudflare.api.account.'+draft.accountId]:'*'});assert.deepEqual(a.permission_groups.map(g=>g.id),['eb56a6953c034b9d97dd838155666f06']);
  policyId=v.id;
 };
 return async id=>{
  assert.match(id,hex);await assertAuthority();assert.notEqual(id,policyId,'policy reader is not an execution lane');
  const p=await get(id);assert.equal(p.id,id);assert.ok(Object.values(draft.lanes).some(l=>l.name===p.name));
  // Return only metadata consumed by existing policy verification.
  return {id:p.id,name:p.name,status:p.status,issued_on:p.issued_on,expires_on:p.expires_on,not_before:p.not_before,condition:p.condition,policies:p.policies};
 };
}
