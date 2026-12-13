
/** PAP-2724: run-owned Core/Team/Caller Workers on isolated storage.
 * Actual transport; no standalone entrypoint, credential issuance, live
 * mutations, route changes or production promotion. Protected admission
 * and durable journal must be supplied by the native runner. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync,readFileSync,readdirSync,lstatSync,rmSync} from 'node:fs';
import {resolve,join,dirname,basename} from 'node:path';
import {spawnSync} from 'node:child_process';
import {prepareGreenfieldWorkerLayouts} from './team-m12-greenfield-worker-layouts.mjs';
import {credentialPolicyDraft} from './team-m12-greenfield-credential-admission.mjs';
import {readSinglePrivateModule} from './team-wave-private-provider-io.mjs';
import {canonicalProviderValue,sortProviderRecords} from './team-wave-provider-perimeter.mjs';
import {assertServingPin,assertNoPreview} from './team-wave-protected-candidate-authority.mjs';
const draft=credentialPolicyDraft(),account=draft.accountId,zone=draft.zoneId;
const origin='https://api.cloudflare.com/client/v4',scripts='/accounts/'+account+'/workers/scripts';
const domains='/accounts/'+account+'/workers/domains',routes='/zones/'+zone+'/workers/routes';
const keys=['core','team','caller'],uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i,hex=/^[a-f0-9]{32}$/i;
const h=b=>createHash('sha256').update(b).digest('hex'),hash=o=>h(JSON.stringify(o));
const sorted=a=>sortProviderRecords(a);
const same=(a,b)=>assert.deepEqual(canonicalProviderValue(a),canonicalProviderValue(b));
const workerEntry=(layout,k)=>basename(layout.configs[k].main);
export function expectedGreenfieldWorkerBindings(config,secretNames=[]){
 const b=Object.entries(config.vars??{}).map(([name,text])=>({name,type:'plain_text',text}));
 for(const x of config.services??[])b.push({name:x.binding,type:'service',service:x.service,environment:'production',...(x.entrypoint?{entrypoint:x.entrypoint}:{})});
 for(const x of config.d1_databases??[])b.push({name:x.binding,type:'d1',database_id:x.database_id});
 for(const x of config.r2_buckets??[])b.push({name:x.binding,type:'r2_bucket',bucket_name:x.bucket_name});
 if(config.assets)b.push({name:config.assets.binding,type:'assets'});
 for(const name of secretNames)b.push({name,type:'secret_text'});
 assert.equal(new Set(b.map(x=>x.name)).size,b.length);return sorted(b);
}
export function assertGreenfieldWorkerVersion({config,version,marker,secretNames=[]}){
 assert.match(version.id,uuid);assert.equal(version.annotations?.['workers/message'],marker);
 const rt=version.resources?.script_runtime;assert.equal(rt?.compatibility_date,config.compatibility_date);
 assert.deepEqual([...(rt.compatibility_flags??[])].sort(),[...(config.compatibility_flags??[])].sort());
 const b=version.resources?.bindings;assert.ok(Array.isArray(b));
 assert.equal(new Set(b.map(x=>x.name)).size,b.length);
 const got=b.map(x=>{
  assert.equal(typeof x.name,'string');
  if(x.type==='plain_text')return {name:x.name,type:x.type,text:x.text};
  if(x.type==='service'){assert.equal(x.environment,'production');return {name:x.name,type:x.type,service:x.service,environment:x.environment,...(x.entrypoint?{entrypoint:x.entrypoint}:{})};}
  if(x.type==='d1'){assert.match(x.database_id,uuid);if(x.id!==undefined)assert.equal(x.id,x.database_id);return {name:x.name,type:x.type,database_id:x.database_id};}
  if(x.type==='r2_bucket')return {name:x.name,type:x.type,bucket_name:x.bucket_name};
  assert.ok(['assets','secret_text'].includes(x.type),'unexpected worker binding type');return {name:x.name,type:x.type};
 });
 assert.deepEqual(sorted(got),expectedGreenfieldWorkerBindings(config,secretNames),'private binding drift');
 return {version:version.id,bindingDigest:hash(sorted(got))};
}
export function assertExactPrivateDryRun(output,entry,digest){
 const names=readdirSync(output).sort();assert.deepEqual(names,['README.md',entry].sort(),'unexpected module inventory');
 for(const n of names){const s=lstatSync(join(output,n));assert.ok(s.isFile()&&!s.isSymbolicLink());}
 assert.equal(h(readFileSync(join(output,entry))),digest,'private module bytes drift');
}
export function createProtectedGreenfieldWorkerProvider({layoutInputs,storage,env,workRoot,assertFence,assertNoReferences,record,coreSecrets,readAsset,fetchImpl=fetch,spawn=spawnSync,cli=resolve('node_modules/wrangler/bin/wrangler.js')}){
 const layout=prepareGreenfieldWorkerLayouts(layoutInputs),plan=layoutInputs.plan,input=JSON.parse(layoutInputs.inputBytes),planHash=hash(plan);
 assert.equal(env.GITHUB_REPOSITORY,'vmtct/pino-team-os');assert.equal(env.GITHUB_REF,'refs/heads/main');assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.equal(env.GITHUB_RUN_ID,plan.runId);assert.equal(env.GITHUB_ACTOR,'vmtct');assert.equal(env.GITHUB_TRIGGERING_ACTOR,'vmtct');
 assert.equal(env.PINO_M12_PROTECTED_ENVIRONMENT,'g5-team-private-rehearsal');
 for(const f of [storage?.readAuthority,storage?.observe,assertFence,assertNoReferences,record,readAsset,fetchImpl,spawn])assert.equal(typeof f,'function');
 const tokens=Object.fromEntries(['read','create','cleanup'].map(k=>[k,env[draft.lanes[k].secret]]));
 assert.ok(Object.values(tokens).every(v=>typeof v==='string'&&v.length>=24&&v.length<=512&&!/\s/.test(v)));
 assert.equal(new Set(Object.values(tokens)).size,3);
 assert.deepEqual(Object.keys(coreSecrets).sort(),[...layout.requiredEphemeralSecretNames].sort());
 assert.match(coreSecrets.STAFF_PASSWORD_PEPPER,/^[a-f0-9]{64}$/);assert.match(coreSecrets.PINO_BOOTSTRAP_FOUNDER_PASSWORD,/^QA-[a-f0-9]{48}!$/);assert.match(coreSecrets.STAFF_REGISTRATION_PII_KEY,/^[a-f0-9]{64}$/);
 assert.equal(new Set(Object.values(coreSecrets)).size,3);
 const root=resolve(workRoot);assert.ok(!lstatSync(root).isSymbolicLink()&&lstatSync(root).isDirectory());
 const names=keys.map(k=>layout.configs[k].name),owned=new Map(),qualified=new Set(),createArmed=new Set(),deleteArmed=new Set();
 const pins={'pino-core':input.core,'pino-team-os':input.teamPredecessor,'pino-access-evaluator':input.evaluator};
 const p=k=>{assert.ok(keys.includes(k));return scripts+'/'+layout.configs[k].name;};
 const fence=purpose=>assertFence({runId:plan.runId,planHash,purpose});
 const journal=(stage,k,extra={})=>record({kind:'M12_PRIVATE_WORKER_JOURNAL',stage,runId:plan.runId,planHash,key:k,name:layout.configs[k].name,...extra,releaseAuthorized:false});
 const request=async(lane,method,path)=>{
  // Only private script delete is mutable. Deployment uses the pinned CLI.
  assert.ok(method==='GET'||(lane==='cleanup'&&method==='DELETE'&&keys.some(k=>p(k)===path)));
  let r;try{r=await fetchImpl(origin+path,{method,redirect:'error',headers:{Authorization:'Bearer '+tokens[lane],Accept:method==='GET'&&path.endsWith('/content/v2')?'*/*':'application/json'},signal:AbortSignal.timeout(30000)});}catch{throw Error('M12_WORKER_PROVIDER_TRANSPORT_FAILED');}
  if(!r?.ok)throw Error('M12_WORKER_PROVIDER_HTTP_'+(Number.isInteger(r?.status)?r.status:'UNKNOWN'));
  return r;
 };
 const json=async(lane,method,path)=>{
  const r=await request(lane,method,path),b=await r.json();
  assert.ok(b?.success===true&&Array.isArray(b.errors)&&b.errors.length===0,'provider response not proven');
  if(b.result_info?.total_count!==undefined&&Array.isArray(b.result))assert.equal(b.result_info.total_count,b.result.length,'incomplete inventory');
  return b.result;
 };
 const get=x=>json('read','GET',x);
 const inventory=async()=>{
  const [s,d,r]=await Promise.all([get(scripts),get(domains),get(routes)]);
  for(const x of [s,d,r])assert.ok(Array.isArray(x));
  assert.ok(s.every(x=>typeof x.id==='string'));assert.equal(new Set(s.map(x=>x.id)).size,s.length);
  assert.ok(d.every(x=>typeof x.service==='string'&&typeof x.hostname==='string'));
  const runPrefix='pino-qa-m12-'+plan.runId+'-';assert.ok(!d.some(x=>x.service.startsWith(runPrefix))&&!r.some(x=>typeof x.script==='string'&&x.script.startsWith(runPrefix)),'unexpected private ingress');
  return {scripts:s,domains:d,routes:r};
 };
 let baseline=null;
 const perimeter=async()=>{
  const i=await inventory();const proof={};
  for(const [name,pin] of Object.entries(pins)){
   assert.ok(pin&&uuid.test(pin.version)&&uuid.test(pin.deployment));
   const path=scripts+'/'+name,d=await get(path+'/deployments');assertServingPin(d,pin);
   const v=await get(path+'/versions/'+pin.version),preview=await get(path+'/subdomain');
   assert.equal(v.id,pin.version);assert.ok(Array.isArray(v.resources?.bindings));assert.equal(typeof preview.enabled,'boolean');assert.equal(typeof preview.previews_enabled,'boolean');
   if(name!=='pino-access-evaluator')assertNoPreview(preview);
   proof[name]={deployment:pin.deployment,version:pin.version,preview,bindingDigest:hash(sorted(v.resources.bindings)),runtimeDigest:hash(canonicalProviderValue(v.resources.script_runtime))};
  }
  return {digest:hash(canonicalProviderValue({domains:sorted(i.domains),routes:sorted(i.routes),proof})),inventory:i};
 };
 const observe=async k=>{
  const cfg=layout.configs[k],i=await inventory();const row=i.scripts.find(x=>x.id===cfg.name);
  if(!row)return null;
  assert.match(row.tag,hex);assert.ok(Number.isFinite(Date.parse(row.created_on)));
  const d=(await get(p(k)+'/deployments')).deployments?.[0];assert.match(d?.id,uuid);
  assert.equal(d.versions?.length,1);assert.equal(d.versions[0].percentage,100);const vId=d.versions[0].version_id;assert.match(vId,uuid);
  const version=await get(p(k)+'/versions/'+vId),preview=await get(p(k)+'/subdomain');assert.equal(version.id,vId);
  assert.equal(version.annotations?.['workers/message'],layout.markers[k],'private run marker mismatch');assertNoPreview(preview);
  return {identity:{name:cfg.name,tag:row.tag,createdOn:row.created_on,deployment:d.id,version:vId,marker:layout.markers[k]},version};
 };
 const fresh=async()=>{const b=await perimeter();assert.ok(baseline&&b.digest===baseline,'live perimeter drift');return b;};
 const preflight=async()=>{
  assert.equal(baseline,null,'one preflight only');await storage.readAuthority('CREATE');await storage.readAuthority('CLEANUP');await fence('WORKER_PREFLIGHT');
  const b=await perimeter();for(const n of names)assert.ok(!b.inventory.scripts.some(x=>x.id===n),'private worker name not absent');
  baseline=b.digest;return {kind:'M12_WORKER_PREFLIGHT',runId:plan.runId,perimeterSha256:baseline,releaseAuthorized:false};
 };
 const verifyStorage=async()=>{
  for(const [key,claim] of Object.entries(layoutInputs.storageReceipts)){const current=await storage.observe(key);assert.equal(current.kind,'OWNED');assert.equal(current.creationFingerprint,claim.creationFingerprint);}
 };
 const materialize=k=>{
  const cfg=layout.configs[k],dir=join(root,k);mkdirSync(dir);
  for(const [path,bytes] of Object.entries(layout.files[k])){const f=join(dir,path);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,bytes,{flag:'wx',mode:0o600});}
  if(k==='team')for(const a of layout.assets){const b=readAsset(a.path);assert.ok(Buffer.isBuffer(b));assert.equal(b.length,a.bytes);assert.equal(h(b),a.sha256);const f=join(dir,'.open-next',a.path);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,b,{flag:'wx',mode:0o600});}
  const file=join(dir,'wrangler.jsonc');writeFileSync(file,JSON.stringify(cfg,null,2)+'\n',{flag:'wx',mode:0o600});
  const entry=workerEntry(layout,k),digest=h(layout.files[k][cfg.main]);return {dir,file,entry,digest};
 };
 const childEnv=()=>{const e={};for(const k of ['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','HOME','USERPROFILE','LOCALAPPDATA','LANG','LC_ALL'])if(typeof env[k]==='string')e[k]=env[k];return {...e,CI:'true',WRANGLER_SEND_METRICS:'false'};};
 const execute=(l,k,out,real)=>{
  const cfg=layout.configs[k];same(JSON.parse(readFileSync(l.file,'utf8')),cfg);
  const secretFile=join(l.dir,'ephemeral-secrets.json');
  const args=[cli,'deploy',cfg.main,'--no-bundle','--no-autoconfig','--config',l.file,'--message',layout.markers[k],'--outdir',out];
  if(!real)args.push('--dry-run');
  if(real&&k==='core'){writeFileSync(secretFile,JSON.stringify(coreSecrets),{flag:'wx',mode:0o600});args.push('--secrets-file',secretFile);}
  try{
   const r=spawn(process.execPath,args,{cwd:l.dir,env:real?{...childEnv(),CLOUDFLARE_API_TOKEN:tokens.create,CLOUDFLARE_ACCOUNT_ID:account}:childEnv(),encoding:null,maxBuffer:16*1024*1024,timeout:180000});
   assert.ok(!r.error&&r.status===0,'M12_PRIVATE_WRANGLER_FAILED');
  }finally{if(real&&k==='core')rmSync(secretFile,{force:true});}
 };
 const verifyOwned=async(k,o,l)=>{
  const c=assertGreenfieldWorkerVersion({config:layout.configs[k],version:o.version,marker:layout.markers[k],secretNames:k==='core'?layout.requiredEphemeralSecretNames:[]});
  const source=await readSinglePrivateModule(await request('read','GET',p(k)+'/content/v2'),l.entry);
  assert.equal(h(source),l.digest,'provider module bytes drift');
  same((await observe(k))?.identity,o.identity);
  return {...c,moduleSha256:l.digest};
 };
 const deployOne=async k=>{
  assert.ok(keys.includes(k)&&baseline&&!createArmed.has(k),'private deploy not eligible');
  const index=keys.indexOf(k);for(const prior of keys.slice(0,index))assert.ok(qualified.has(prior),'dependency not qualified');
  await storage.readAuthority('CREATE');await storage.readAuthority('CLEANUP');await fence('WORKER_CREATE');await fresh();await verifyStorage();assert.equal(await observe(k),null);
  const l=materialize(k),dry=join(root,k+'-dry');execute(l,k,dry,false);assertExactPrivateDryRun(dry,l.entry,l.digest);
  await storage.readAuthority('CREATE');await fence('WORKER_CREATE');await fresh();await verifyStorage();assert.equal(await observe(k),null);
  await journal('CREATE_ARMED',k,{moduleSha256:l.digest,configSha256:hash(layout.configs[k])});createArmed.add(k);
  const out=join(root,k+'-out');execute(l,k,out,true);
  const o=await observe(k);assert.ok(o,'private deployment not observed');
  // Record ownership first so a later failed module/binding check is
  // recoverable. If deployment response is lost, never infer ownership.
  await journal('CREATE_OBSERVED',k,{identity:o.identity});owned.set(k,o.identity);
  assertExactPrivateDryRun(out,l.entry,l.digest);const proof=await verifyOwned(k,o,l);await fresh();
  qualified.add(k);await journal('QUALIFIED',k,proof);return {...o.identity,...proof};
 };
 const removeOne=async k=>{
  assert.ok(keys.includes(k)&&owned.has(k)&&!deleteArmed.has(k),'no exact private creation receipt');
  const idx=keys.indexOf(k);for(const later of keys.slice(idx+1))assert.equal(await observe(later),null,'dependent private worker remains');
  await storage.readAuthority('CLEANUP');await fence('WORKER_CLEANUP');
  const expected=owned.get(k),now=await observe(k);
  if(now===null){await journal('ALREADY_ABSENT',k);return {kind:'ABSENT',name:expected.name};}
  same(now.identity,expected);await assertNoReferences({runId:plan.runId,planHash,key:k,identity:expected});
  await storage.readAuthority('CLEANUP');await fence('WORKER_DELETE');same((await observe(k))?.identity,expected);
  await journal('DELETE_ARMED',k,{identity:expected});deleteArmed.add(k);
  let lost=false;try{await json('cleanup','DELETE',p(k));}catch{lost=true;}
  assert.equal(await observe(k),null,'private deletion unresolved');await journal('DELETE_OBSERVED',k,{responseLost:lost});return {kind:'ABSENT',name:expected.name};
 };
 const revalidateQualified=async()=>{
  await storage.readAuthority('READ');await fence('WORKER_QUALIFIED_READBACK');await fresh();await verifyStorage();
  const receipts={};
  for(const k of keys){
   assert.ok(qualified.has(k)&&owned.has(k),'private worker has not been qualified');
   const observed=await observe(k);assert.ok(observed);same(observed.identity,owned.get(k));
   const digest=h(layout.files[k][layout.configs[k].main]);
   const proof=await verifyOwned(k,observed,{entry:workerEntry(layout,k),digest});
   receipts[k]={...observed.identity,...proof};
  }
  await fresh();return {kind:'M12_QUALIFIED_PRIVATE_WORKERS_READBACK',runId:plan.runId,planHash,perimeterSha256:baseline,workers:receipts,releaseAuthorized:false};
 };
 const observePrivateClientPerimeter=async()=>{
  await storage.readAuthority('READ');await fence('WORKER_CLIENT_PERIMETER');const b=await fresh();
  const runPrefix='pino-qa-m12-'+plan.runId+'-',clientName=layout.configs.caller.name+'-client';
  const unexpected=b.inventory.scripts.filter(x=>x.id.startsWith(runPrefix)&&!names.includes(x.id));
  assert.equal(unexpected.length,0,'unexpected durable private proxy resource');
  return {kind:'M12_PRIVATE_CLIENT_PERIMETER_READBACK',runId:plan.runId,planHash,clientName,unexpectedDurableWorkers:0,unexpectedPublicIngress:false,transientProviderSessionEnumeration:'NOT_PROVEN',releaseAuthorized:false};
 };
 const finalAbsence=async()=>{
  await storage.readAuthority('READ');const b=await fresh();assert.ok(!b.inventory.scripts.some(x=>x.id.startsWith('pino-qa-m12-'+plan.runId+'-')),'run-owned durable Worker remains');
  return {kind:'M12_PRIVATE_WORKER_FINAL_ABSENCE',runId:plan.runId,perimeterSha256:baseline,privateWorkersAbsent:true,releaseAuthorized:false};
 };
 return {preflight,deployOne,removeOne,finalAbsence,observe,revalidateQualified,observePrivateClientPerimeter,ownedKeys:()=>keys.filter(k=>owned.has(k)),layoutProof:structuredClone(layout.proof)};
}
