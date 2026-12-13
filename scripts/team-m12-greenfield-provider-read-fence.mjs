
/** PAP-2724 read-only provider fence. No business data query, token issuance,
 * generic API forwarder, deployment or delete. Serving pins are immutable.
 * Current and latest Worker bindings are checked separately for cleanup.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {exactResources} from './team-m12-greenfield-lifecycle-simulation.mjs';
import {credentialPolicyDraft} from './team-m12-greenfield-credential-admission.mjs';
import {assertServingPin,assertNoPreview} from './team-wave-protected-candidate-authority.mjs';
import {canonicalProviderValue,sortProviderRecords} from './team-wave-provider-perimeter.mjs';
const draft=credentialPolicyDraft(),base='/accounts/'+draft.accountId,workerBase=base+'/workers/scripts';
const routePath='/zones/'+draft.zoneId+'/workers/routes',domainPath=base+'/workers/domains';
const h=o=>createHash('sha256').update(JSON.stringify(canonicalProviderValue(o))).digest('hex');
const hex=/^[a-f0-9]{32}$/i,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const scriptName=/^[a-z0-9][a-z0-9_-]{0,127}$/;
const inputDigest='b2c573ed14a2405b228381bd02ca5e17b4c02f19949ca83e25f2b6887e7237fa';
const rawHash=b=>createHash('sha256').update(b).digest('hex');
export function createM12ProviderReadFence({plan,inputBytes,env,fetchImpl=fetch}){
 const specs=exactResources(plan);assert.equal(rawHash(inputBytes),inputDigest);const input=JSON.parse(inputBytes);
 assert.equal(env.GITHUB_REPOSITORY,'vmtct/pino-team-os');assert.equal(env.GITHUB_REF,'refs/heads/main');assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.equal(env.GITHUB_RUN_ID,plan.runId);assert.equal(env.GITHUB_ACTOR,'vmtct');assert.equal(env.GITHUB_TRIGGERING_ACTOR,'vmtct');assert.equal(env.PINO_M12_PROTECTED_ENVIRONMENT,'g5-team-private-rehearsal');
 const token=env[draft.lanes.read.secret];assert.ok(typeof token==='string'&&token.length>=24&&!/\s/.test(token));assert.equal(typeof fetchImpl,'function');
 const names=Object.fromEntries(specs.map(s=>[s.key,s.name])),runPrefix='pino-qa-m12-'+plan.runId+'-';
 const get=async path=>{
  // All paths are constructed inside this module from provider-observed
  // script names or exact pinned IDs. Nothing is forwarded from a caller.
  let r;try{r=await fetchImpl('https://api.cloudflare.com/client/v4'+path,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(30000)});}catch{throw Error('M12_PROVIDER_READ_TRANSPORT_FAILED')}
  if(!r?.ok)throw Error('M12_PROVIDER_READ_HTTP_'+(Number.isInteger(r?.status)?r.status:'UNKNOWN'));
  const b=await r.json();assert.ok(b?.success===true&&Array.isArray(b.errors)&&b.errors.length===0);
  if(Array.isArray(b.result)&&b.result_info?.total_count!==undefined)assert.equal(b.result.length,b.result_info.total_count,'incomplete provider inventory');
  return b.result;
 };
 const inventory=async()=>{
  const [scripts,domains,routes]=await Promise.all([get(workerBase),get(domainPath),get(routePath)]);
  assert.ok(Array.isArray(scripts)&&scripts.length<=500&&scripts.every(s=>typeof s.id==='string'&&scriptName.test(s.id)&&typeof s.tag==='string'&&hex.test(s.tag)));
  assert.equal(new Set(scripts.map(s=>s.id)).size,scripts.length);
  assert.ok(Array.isArray(domains)&&domains.every(d=>typeof d.hostname==='string'&&typeof d.service==='string'));
  assert.ok(Array.isArray(routes)&&routes.every(r=>typeof r.pattern==='string'));
  assert.ok(!domains.some(d=>d.service.startsWith(runPrefix))&&!routes.some(r=>typeof r.script==='string'&&r.script.startsWith(runPrefix)),'disposable public ingress');
  for(const host of ['bo.pinohouse.art','tos.pinohouse.art'])assert.equal(domains.filter(d=>d.hostname===host&&d.service==='pino-team-os'&&d.environment==='production').length,1);
  assert.ok(!domains.some(d=>['pino-core','pino-access-evaluator'].includes(d.service))&&!routes.some(r=>['pino-core','pino-access-evaluator'].includes(r.script)));
  return {scripts,domains,routes};
 };
 const pins={'pino-core':input.core,'pino-team-os':input.teamPredecessor,'pino-access-evaluator':input.evaluator};
 const readServingBaseline=async()=>{
  const i=await inventory(),serving={};
  for(const [name,pin] of Object.entries(pins)){
   assert.ok(i.scripts.some(x=>x.id===name));const path=workerBase+'/'+name;
   const [d,v,s]=await Promise.all([get(path+'/deployments'),get(path+'/versions/'+pin.version),get(path+'/subdomain')]);
   assertServingPin(d,pin);assert.equal(v.id,pin.version);assert.ok(Array.isArray(v.resources?.bindings));assert.ok(v.resources?.script_runtime);
   if(name!=='pino-access-evaluator')assertNoPreview(s);else {assert.equal(typeof s.enabled,'boolean');assert.equal(typeof s.previews_enabled,'boolean');}
   if(name==='pino-core'){
    const flags=v.resources.bindings.filter(x=>x.name==='PINO_GREENFIELD_INGRESS_MODE');assert.equal(flags.length,1);assert.equal(flags[0].type,'plain_text');assert.equal(flags[0].text,'OPEN');
   }
   serving[name]={deployment:pin.deployment,version:pin.version,bindingsSha256:h(sortProviderRecords(v.resources.bindings)),runtimeSha256:h(v.resources.script_runtime),preview:s};
  }
  return {kind:'M12_INDEPENDENT_SERVING_BASELINE',coreVersion:pins['pino-core'].version,perimeterSha256:h({domains:sortProviderRecords(i.domains),routes:sortProviderRecords(i.routes),serving}),productionMutation:false};
 };
 const assertWorkersAbsent=async({allPrivate=false}={})=>{
  const i=await inventory();
  assert.ok(!i.scripts.some(s=>s.id.startsWith(runPrefix)),'run namespace is not absent');
  if(allPrivate)assert.ok(!i.scripts.some(s=>s.id.startsWith('pino-qa-m12-')||s.id.startsWith('pino-team-os-rehearsal-')),'prior private lifecycle unresolved');
  return {kind:'M12_NATIVE_WORKER_NAMESPACE_ABSENCE',runId:plan.runId,absent:true,releaseAuthorized:false};
 };
 const assertNoReferences=async({key,name,type,providerKey,identity,runId,planHash})=>{
  assert.equal(runId,plan.runId);assert.equal(planHash,rawHash(JSON.stringify(plan)));
  const spec=specs.find(s=>s.key===key);assert.ok(spec);
  if(spec.type==='worker'){assert.equal(identity?.name,spec.name);assert.match(identity?.tag,hex);}
  else{assert.equal(type,spec.type);assert.equal(name,spec.name);assert.match(providerKey,type==='d1'?uuid:hex);}
  const before=await inventory();
  const scan=b=>{
   assert.ok(Array.isArray(b));
   for(const x of b){
    assert.equal(typeof x.type,'string');
    if(spec.type==='worker')assert.ok(x.service!==spec.name&&x.script_name!==spec.name&&x.worker_name!==spec.name,'Worker reference remains');
    if(spec.type==='d1')assert.ok(x.database_id!==providerKey&&!(x.type==='d1'&&x.id===providerKey),'D1 reference remains');
    if(spec.type==='r2')assert.ok(x.bucket_name!==spec.name,'R2 reference remains');
   }
  };
  // Observe active traffic versions AND latest settings, not just one view.
  // Absence is about current/latest provider bindings, not hypothetical
  // runtime external HTTP calls. Unknown inventory or read refusal fails.
  for(const s of before.scripts){
   if(spec.type==='worker'&&s.id===spec.name)continue;
   const path=workerBase+'/'+s.id;
   const [settings,deployment]=await Promise.all([get(path+'/settings'),get(path+'/deployments')]);
   scan(settings.bindings);assert.ok(Array.isArray(deployment.deployments));if(spec.type==='worker'){for(const t of settings.tail_consumers??[]){assert.ok(t.service!==spec.name&&t.script!==spec.name&&t.script_name!==spec.name,'Worker tail reference remains');}}
   const current=deployment.deployments[0];assert.ok(current&&Array.isArray(current.versions)&&current.versions.length>0&&current.versions.length<=2);
   assert.equal(current.versions.reduce((n,v)=>n+v.percentage,0),100);
   for(const v of current.versions){assert.match(v.version_id,uuid);const item=await get(path+'/versions/'+v.version_id);assert.equal(item.id,v.version_id);scan(item.resources?.bindings);}
  }
  const after=await inventory();
  // Use script metadata including deployment id/etag so concurrent
  // modifications cannot masquerade as a completed reference scan.
  assert.equal(h(sortProviderRecords(after.scripts)),h(sortProviderRecords(before.scripts)),'concurrent Worker inventory drift');
  assert.equal(h(sortProviderRecords(after.domains)),h(sortProviderRecords(before.domains)));assert.equal(h(sortProviderRecords(after.routes)),h(sortProviderRecords(before.routes)));
  return {kind:'M12_NATIVE_CURRENT_BINDING_REFERENCE_ABSENCE',runId:plan.runId,key,observedWorkers:before.scripts.length,releaseAuthorized:false};
 };
 return {readServingBaseline,assertWorkersAbsent,assertNoReferences};
}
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
