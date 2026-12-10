/** PAP-2606. Exact private-copy provider contract. No network, secret lookup,
 * or mutation here. Use only independently read candidate metadata and sealed
 * config bytes. Never inherit or export secret bindings. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CONFIG_SHA} from './team-wave-contract.mjs';
import {assertProviderPerimeter} from './team-wave-receipt-guard.mjs';
import {assertNoPreview} from './team-wave-protected-candidate-authority.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const sha=/^[0-9a-f]{40}$/,id=/^[1-9][0-9]*$/;
const hash=b=>createHash('sha256').update(b).digest('hex');
const sort=x=>[...x].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'));
export const OMITTED_PRIVATE_BINDINGS=Object.freeze([['NOTION_TOKEN','secret_text'],['PINO_STAFF_PASSWORD_EMAIL','send_email'],['SCHEDULE_E2E_SECRET','secret_text']].map(Object.freeze));
export const PRIVATE_CONFIG_DELTA=Object.freeze(['script-name','disable-public-ingress','omit-unneeded-effect-bindings','credential-free-read-only-caller']);
export function privateRehearsalNames(run,source){
 assert.match(run,id);assert.match(source,sha);
 const name='pino-team-os-rehearsal-'+run;
 return {name,callerName:name+'-caller',marker:'PINO_TEAM_WAVE_PRIVATE:'+source+':'+run+':1',callerMarker:'PINO_TEAM_WAVE_PRIVATE_CALLER:'+source+':'+run+':1'};
}
function exactBindings(candidate){
 const all=candidate.resources?.bindings;
 assert.ok(Array.isArray(all)&&all.length>0);
 assert.equal(new Set(all.map(b=>b.name)).size,all.length);
 const kept=all.filter(b=>!OMITTED_PRIVATE_BINDINGS.some(x=>x[0]===b.name));
 assert.deepEqual(sort(all.filter(b=>!kept.includes(b)).map(b=>[b.name,b.type])),sort(OMITTED_PRIVATE_BINDINGS));
 assert.ok(kept.every(b=>['assets','service','plain_text'].includes(b.type)),'unexpected private authority/effect binding');
 assert.deepEqual(kept.filter(b=>b.type==='assets').map(b=>b.name),['ASSETS']);
 return [...kept].sort((a,b)=>a.name.localeCompare(b.name,'en')).map(b=>{
  if(b.type==='plain_text'){assert.equal(typeof b.text,'string');return {name:b.name,type:b.type,text:b.text};}
  if(b.type==='service'){assert.equal(typeof b.service,'string');assert.equal(typeof b.entrypoint,'string');return {name:b.name,type:b.type,service:b.service,entrypoint:b.entrypoint};}
  return {name:b.name,type:b.type};
 });
}
export function preparePrivateRehearsalConfig({run,source,configBytes,candidateVersion,candidateReceipt}){
 const names=privateRehearsalNames(run,source);
 assert.equal(hash(configBytes),CONFIG_SHA,'sealed candidate config drift');
 assert.equal(candidateReceipt.source,source);assert.equal(candidateReceipt.configSha256,CONFIG_SHA);
 assertProviderPerimeter(candidateVersion,{version:candidateReceipt.version,tag:candidateReceipt.tag,message:candidateReceipt.message,bindingInventory:candidateReceipt.bindingInventory});
 const config=JSON.parse(Buffer.from(configBytes).toString('utf8'));
 assert.deepEqual(Object.keys(config).sort(),['$schema','name','main','compatibility_date','compatibility_flags','assets','observability','send_email','vars','services','keep_vars'].sort(),'unexpected canonical config surface');
 assert.equal(config.name,'pino-team-os');assert.deepEqual(config.send_email.map(x=>x.name),['PINO_STAFF_PASSWORD_EMAIL']);
 assert.equal(config.assets.binding,'ASSETS');assert.equal(config.assets.directory,'.open-next/assets');assert.deepEqual(config.assets.run_worker_first,['/*']);assert.equal(config.assets.not_found_handling,'none');
 const kept=exactBindings(candidateVersion);
 const vars=Object.fromEntries(kept.filter(b=>b.type==='plain_text').map(b=>[b.name,b.text]));
 const services=kept.filter(b=>b.type==='service').map(b=>({binding:b.name,service:b.service,entrypoint:b.entrypoint}));
 assert.deepEqual(sort(services),sort(config.services));assert.equal(services.length,9);
 for(const [k,v] of Object.entries(config.vars))assert.equal(vars[k],v,'canonical variable drift');
 // Explicit allowlist: no new inherited config keys, cron, queue, D1, R2,
 // preview, routes, secret values or email sending. Keep real read/auth services.
 const privateConfig={name:names.name,main:'script/worker.ho-production.mjs',compatibility_date:config.compatibility_date,compatibility_flags:config.compatibility_flags,assets:config.assets,observability:config.observability,workers_dev:false,preview_urls:false,keep_vars:false,vars,services};
 const body=JSON.stringify(privateConfig,null,2)+'\n';
 return {names,config:privateConfig,body,configDeltaSha256:hash(body),expectedBindings:kept,bindingInventory:kept.map(b=>[b.name,b.type])};
}
function single(d,version){assert.match(d?.id,uuid);assert.deepEqual(d.versions,[{version_id:version,percentage:100}]);}
function inventory(o){
 for(const k of ['scripts','domains','routes'])assert.ok(Array.isArray(o[k]),'complete provider inventory required');
 assert.ok(o.scripts.every(x=>typeof (x.id??x.name)==='string'));
 assert.ok(o.domains.every(x=>typeof x.service==='string'&&typeof x.hostname==='string'));
}
function noIngress(names,o){
 inventory(o);
 const both=[names.name,names.callerName];
 assert.ok(!o.domains.some(x=>both.includes(x.service)),'private custom domain');
 assert.ok(!o.routes.some(x=>both.includes(x.script)),'private zone route');
}
export function assertPrivateResourcesAbsent(names,o){
 noIngress(names,o);
 assert.ok(!o.scripts.some(x=>[names.name,names.callerName].includes(x.id??x.name)),'private resource remains');
 return true;
}
export function assertPrivateProviderObservation({prepared,candidateReceipt,observed}){
 const {names,expectedBindings,bindingInventory}=prepared;
 noIngress(names,observed);
 for(const n of [names.name,names.callerName])assert.equal(observed.scripts.filter(x=>(x.id??x.name)===n).length,1,'exact private script ownership');
 const {target,caller,targetDeployment,callerDeployment,targetPreview,callerPreview}=observed;
 assert.match(target.id,uuid);assert.match(caller.id,uuid);
 assert.notEqual(target.id,candidateReceipt.version);assert.notEqual(target.id,candidateReceipt.baseline.version);assert.notEqual(target.id,caller.id);
 single(targetDeployment,target.id);single(callerDeployment,caller.id);
 assert.equal(target.annotations?.['workers/message'],names.marker,'target run marker');
 assert.equal(caller.annotations?.['workers/message'],names.callerMarker,'caller run marker');
 assertNoPreview(targetPreview);assertNoPreview(callerPreview);
 const got=target.resources?.bindings;
 assert.ok(Array.isArray(got));
 const normalized=got.map(b=>{
  if(b.type==='plain_text')return {name:b.name,type:b.type,text:b.text};
  if(b.type==='service')return {name:b.name,type:b.type,service:b.service,entrypoint:b.entrypoint};
  assert.equal(b.type,'assets');return {name:b.name,type:b.type};
 });
 assert.deepEqual(sort(normalized),sort(expectedBindings),'private binding identity drift');
 // The caller has exactly one scoped service binding and no credential,
 // direct data, external effect or auxiliary service authority.
 const cb=caller.resources?.bindings;
 assert.ok(Array.isArray(cb));assert.equal(cb.length,1);
 assert.equal(cb[0].name,'TARGET');assert.equal(cb[0].type,'service');assert.equal(cb[0].service,names.name);
 assert.ok(cb[0].entrypoint===undefined||cb[0].entrypoint===null);
 return {name:names.name,version:target.id,deployment:targetDeployment.id,callerName:names.callerName,callerVersion:caller.id,callerDeployment:callerDeployment.id,bindingInventory,privateIngressAbsent:true,providerBindingsVerified:true};
}
export function assertPrivateCleanup({prepared,owned,observed}){
 // Re-use exact version/deployment and run ownership checks before deletion
 // in the trusted operator. This verifies final absence, never performs it.
 assert.equal(owned.name,prepared.names.name);assert.equal(owned.callerName,prepared.names.callerName);
 return assertPrivateResourcesAbsent(prepared.names,observed);
}
