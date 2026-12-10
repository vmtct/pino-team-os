/** PAP-2606: narrow protected Cloudflare adapter for the two run-owned private
 * rehearsal scripts. No operation targets serving Team/Core/Evaluator, D1,
 * DNS, public routes or secrets. Exact live admission is supplied by caller. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {cpSync,mkdirSync,writeFileSync,readFileSync,lstatSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {assertServingPin,assertNoPreview} from './team-wave-protected-candidate-authority.mjs';
import {privateRehearsalNames} from './team-wave-private-provider-contract.mjs';
import {assertUploadLayout,assertNoBundleOutput} from './team-wave-sealed-package-guard.mjs';
const account='952c3c8a236f8e4cbcf6ee10b86ad70c',zone='48b2809afabf3d65d30f80f346126213';
const base='/accounts/'+account+'/workers/',scripts=base+'scripts',domains=base+'domains',routes='/zones/'+zone+'/workers/routes';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const hash=x=>createHash('sha256').update(x).digest('hex');
const sort=x=>[...x].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'));
const namesOf=x=>x.map(v=>v.id??v.name);
function childEnv(env){const e={};for(const k of ['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','HOME','USERPROFILE','LOCALAPPDATA','LANG','LC_ALL','CI'])if(typeof env[k]==='string')e[k]=env[k];return {...e,CI:'true',WRANGLER_SEND_METRICS:'false'};}
async function bytes(r,max){
 const len=r.headers.get('content-length');assert.ok(len===null||(Number.isSafeInteger(Number(len))&&Number(len)<=max),'provider content too large');
 const reader=r.body?.getReader();assert.ok(reader);let size=0;const chunks=[];
 try{for(;;){const x=await reader.read();if(x.done)break;size+=x.value.length;if(size>max){await reader.cancel();throw Error('provider content limit');}chunks.push(Buffer.from(x.value));}}
 finally{reader.releaseLock();}
 return Buffer.concat(chunks);
}
export async function readSinglePrivateModule(response,entry){
 assert.equal(response.status,200);const type=response.headers.get('content-type')??'';
 assert.ok(type.startsWith('multipart/form-data;'),'module response required');
 assert.equal(response.headers.get('cf-entrypoint'),entry,'unexpected provider entrypoint');
 const data=await bytes(response,128*1024*1024);
 const form=await new Response(data,{headers:{'content-type':type}}).formData();
 const modules=[...form.entries()];assert.equal(modules.length,1,'unexpected provider module inventory');
 assert.equal(modules[0][0],entry);assert.ok(modules[0][1] instanceof Blob);
 return Buffer.from(await modules[0][1].arrayBuffer());
}
export function createPrivateProviderIO({authorization:a,run,prepared,packageProof,layout,temp,spec,token,env=process.env,fetchImpl=fetch,spawn=spawnSync,cli=resolve('node_modules/wrangler/bin/wrangler.js'),refreshAuthority}){
 assert.deepEqual(prepared.names,privateRehearsalNames(run,a.source));
 assert.ok(typeof token==='string'&&token.length>0);assert.equal(typeof refreshAuthority,'function');
 assertUploadLayout(layout,packageProof);assert.equal(prepared.config.name,prepared.names.name);
 const names=prepared.names,privateNames=[names.name,names.callerName];
 const pins={team:a.baseline,core:a.core,evaluator:a.evaluator};
 const path=n=>{assert.ok(privateNames.includes(n),'unexpected private script');return scripts+'/'+n;};
 const marker=n=>n===names.name?names.marker:names.callerMarker;
 const get=async p=>{
  const r=await fetchImpl('https://api.cloudflare.com/client/v4'+p,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});
  assert.ok(r.ok,'private provider GET failed');const b=await r.json();assert.equal(b.success,true);
  if(b.result_info?.total_count!==undefined&&Array.isArray(b.result))assert.equal(b.result.length,b.result_info.total_count,'incomplete inventory');
  return b.result;
 };
 const perimeter=async()=>{
  const [s,d,r,p,t,c,e]=await Promise.all([get(scripts),get(domains),get(routes),get(scripts+'/pino-team-os/subdomain'),get(scripts+'/pino-team-os/deployments'),get(scripts+'/pino-core/deployments'),get(scripts+'/pino-access-evaluator/deployments')]);
  assert.ok([s,d,r].every(Array.isArray));assert.ok(namesOf(s).every(x=>typeof x==='string'));assert.equal(new Set(namesOf(s)).size,s.length);
  assert.ok(d.every(x=>typeof x.service==='string'&&typeof x.hostname==='string'));assert.ok(!d.some(x=>privateNames.includes(x.service))&&!r.some(x=>privateNames.includes(x.script)),'unexpected private ingress');
  assertServingPin(t,pins.team);assertServingPin(c,pins.core);assertServingPin(e,pins.evaluator);assertNoPreview(p);
  return {scripts:s,domains:d,routes:r,pins:structuredClone(pins),perimeterSha256:hash(JSON.stringify({domains:sort(d),routes:sort(r),preview:p}))};
 };
 const readOwned=async n=>{
  const before=await perimeter();if(!namesOf(before.scripts).includes(n))return null;
  const [d,p]=await Promise.all([get(path(n)+'/deployments'),get(path(n)+'/subdomain')]);
  const deployment=d.deployments?.[0];assert.match(deployment?.id,uuid);assert.equal(deployment.versions?.length,1);const v=deployment.versions[0];assert.equal(v.percentage,100);assert.match(v.version_id,uuid);
  const version=await get(path(n)+'/versions/'+v.version_id);assert.equal(version.id,v.version_id);assert.equal(version.annotations?.['workers/message'],marker(n),'unowned private script');assertNoPreview(p);
  return {name:n,version,deployment,preview:p};
 };
 const observeProvider=async()=>{
  const before=await perimeter(),t=await readOwned(names.name),c=await readOwned(names.callerName);assert.ok(t&&c,'missing private pair');
  const after=await perimeter();assert.equal(after.perimeterSha256,before.perimeterSha256);assert.deepEqual(namesOf(after.scripts).sort(),namesOf(before.scripts).sort());
  return {...after,target:t.version,caller:c.version,targetDeployment:t.deployment,callerDeployment:c.deployment,targetPreview:t.preview,callerPreview:c.preview};
 };
 const source=async(n,versionId)=>{
  const before=await readOwned(n);assert.equal(before?.version.id,versionId,'source version drift');
  const r=await fetchImpl('https://api.cloudflare.com/client/v4'+path(n)+'/content/v2',{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});
  const sourceBytes=await readSinglePrivateModule(r,n===names.name?'worker.ho-production.mjs':'caller.mjs');
  assert.deepEqual(await readOwned(n),before,'source observation drift');return {version:versionId,sourceBytes};
 };
 const makeTarget=()=>{
  const dir=join(temp,'provider-target');cpSync(layout,dir,{recursive:true,errorOnExist:true,force:false});assertUploadLayout(dir,packageProof);
  const cfg=join(dir,'wrangler.jsonc');writeFileSync(cfg,prepared.body,{mode:0o600});
  return {dir,cfg,entry:'script/worker.ho-production.mjs',digest:packageProof.workerSha256};
 };
 const makeCaller=()=>{
  const dir=join(temp,'provider-caller');mkdirSync(dir);const cfg=join(dir,'wrangler.jsonc');
  writeFileSync(cfg,JSON.stringify(spec.callerConfig,null,2)+'\n',{flag:'wx',mode:0o600});writeFileSync(join(dir,'caller.mjs'),spec.source,{flag:'wx',mode:0o600});
  return {dir,cfg,entry:'caller.mjs',digest:spec.sourceSha256};
 };
 const checkOutput=(output,entry,digest)=>{
  if(entry==='script/worker.ho-production.mjs')return assertNoBundleOutput(output,digest);
  const files=readdirSync(output).sort();assert.deepEqual(files,['README.md','caller.mjs']);
  const p=join(output,'caller.mjs');assert.ok(lstatSync(p).isFile()&&!lstatSync(p).isSymbolicLink());assert.equal(hash(readFileSync(p)),digest);
 };
 const deploy=async n=>{
  assert.ok(privateNames.includes(n));assert.equal(await readOwned(n),null,'existing private name');
  const l=n===names.name?makeTarget():makeCaller();
  const cfg=JSON.parse(readFileSync(l.cfg,'utf8'));assert.equal(cfg.name,n);assert.equal(cfg.workers_dev,false);assert.equal(cfg.preview_urls,false);assert.equal(cfg.keep_vars,false);assert.ok(!cfg.routes&&!cfg.route&&!cfg.triggers);
  const args=[cli,'deploy',l.entry,'--no-bundle','--config',l.cfg,'--message',marker(n)];
  const runCli=(extra,e)=>{const r=spawn(process.execPath,[...args,...extra],{cwd:l.dir,env:e,encoding:null,maxBuffer:16*1024*1024,timeout:180000});assert.ok(!r.error&&r.status===0,'private deploy subprocess failed');};
  const dry=join(temp,n+'-dry');runCli(['--dry-run','--outdir',dry],childEnv(env));checkOutput(dry,l.entry,l.digest);
  await refreshAuthority();assert.equal(await readOwned(n),null,'private name appeared');assertUploadLayout(layout,packageProof);
  const out=join(temp,n+'-out');runCli(['--outdir',out],{...childEnv(env),CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:account});checkOutput(out,l.entry,l.digest);
  const owned=await readOwned(n);assert.ok(owned,'private deploy not observed');assert.equal(hash((await source(n,owned.version.id)).sourceBytes),l.digest,'provider module differs');
  return owned;
 };
 const remove=async(n,expected)=>{
  const now=await readOwned(n);if(now===null)return;
  assert.ok(expected&&expected.name===n);assert.deepEqual(now,expected,'private cleanup ownership drift');
  // No force flag; provider refuses if still referenced by another service.
  const r=await fetchImpl('https://api.cloudflare.com/client/v4'+path(n),{method:'DELETE',redirect:'error',headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});
  assert.ok(r.ok,'private cleanup failed');const b=await r.json();assert.equal(b.success,true);
  assert.equal(await readOwned(n),null,'private cleanup not proven');
 };
 return {perimeter,readOwned,observeProvider,observeCallerSource:v=>source(names.callerName,v),observeWorkerSource:v=>source(names.name,v),deploy,remove};
}
