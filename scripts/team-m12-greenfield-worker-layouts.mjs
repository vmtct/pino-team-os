
/** PAP-2724: prepare private worker layouts from verified historical Core and
 * sealed Team bytes. This function does not write files, deploy or authorize. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {exactResources} from './team-m12-greenfield-lifecycle-simulation.mjs';
import {CORE_OPEN_PACKAGE_PINS as corePins} from './team-m12-greenfield-core-open-package.mjs';
import {prepareM12NativeSmoke} from './team-m12-greenfield-native-smoke.mjs';
const h=b=>createHash('sha256').update(b).digest('hex');
const hash=x=>h(JSON.stringify(x));
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const hex=/^[a-f0-9]{32}$/i;
const sha=/^[a-f0-9]{64}$/;
export function prepareGreenfieldWorkerLayouts({plan,inputBytes,coreWorker,coreSourceMap,teamWorker,teamConfigBytes,assetInventory,storageReceipts,identities,centerId,foreignCenterId}){
 const specs=exactResources(plan);const storage=specs.filter(s=>s.type!=='worker');
 assert.equal(h(inputBytes),'b2c573ed14a2405b228381bd02ca5e17b4c02f19949ca83e25f2b6887e7237fa');
 const input=JSON.parse(inputBytes);assert.equal(input.scope,plan.scope);
 assert.equal(h(coreWorker),corePins.bundleSha256);assert.equal(h(coreSourceMap),corePins.sourceMapSha256);
 assert.equal(h(teamWorker),input.candidate.worker);assert.equal(h(teamConfigBytes),input.candidate.config);
 const cfg=JSON.parse(teamConfigBytes);assert.deepEqual(cfg.services,input.bindingPlan.serviceBindings);
 assert.equal(hash(input.packageInventory),input.candidate.inventory);
 const assets=input.packageInventory.filter(x=>x.path.startsWith('assets/'));
 assert.equal(assets.length,297);assert.deepEqual(assetInventory,assets);
 assert.deepEqual(Object.keys(storageReceipts).sort(),storage.map(x=>x.key).sort());
 const providerIds=[];
 for(const s of storage){
  const r=storageReceipts[s.key];assert.equal(r.kind,'OWNED');assert.equal(r.name,s.name);assert.equal(r.type,s.type);
  assert.match(r.providerKey,s.type==='d1'?uuid:hex);assert.ok(Number.isFinite(Date.parse(r.createdAt)));
  assert.equal(r.creationFingerprint,hash({name:s.name,type:s.type,providerKey:r.providerKey,createdAt:r.createdAt}));
  assert.match(r.readbackSha256,sha);providerIds.push(r.providerKey);
 }
 assert.equal(new Set(providerIds).size,4);
 const expectedTeamServices=cfg.services.filter(x=>x.service==='pino-core').map(x=>({binding:x.binding,service:plan.resourceNames.core,entrypoint:x.entrypoint}));
 const expectedFlags={...input.desiredFlags,FOUNDER_EMAIL:'qa-pap2724-founder@example.invalid',HO_PRODUCTION_FOUNDER_USER_IDS:identities.founder.userId};
 assert.deepEqual(plan.configs.team.services,expectedTeamServices);
 assert.deepEqual(plan.configs.team.vars,expectedFlags);
 assert.deepEqual(plan.configs.team.assets,{...cfg.assets,directory:'assets'});
 assert.equal(plan.configs.team.compatibility_date,cfg.compatibility_date);
 assert.deepEqual(plan.configs.team.compatibility_flags,cfg.compatibility_flags);
 assert.deepEqual(plan.configs.core.vars,{APP_ENV:'production',PINO_GREENFIELD_INGRESS_MODE:'OPEN',MEMBER_MEDIA_BUCKET_IDENTITY:'pino-member-media-cutover-pap1017'});
 assert.equal(plan.configs.core.compatibility_date,'2026-08-13');assert.deepEqual(plan.configs.core.compatibility_flags,['nodejs_compat']);
 const smoke=prepareM12NativeSmoke({inputBytes,identities,centerId,foreignCenterId});
 const common={workers_dev:false,preview_urls:false,keep_vars:false};
 const core={...common,name:plan.resourceNames.core,main:'index.js',compatibility_date:'2026-08-13',compatibility_flags:['nodejs_compat'],vars:{...plan.configs.core.vars},d1_databases:[{binding:'DB',database_name:plan.resourceNames.d1,database_id:storageReceipts.d1.providerKey}],r2_buckets:[{binding:'MEDIA',bucket_name:plan.resourceNames.media},{binding:'STAFF_DOCUMENTS',bucket_name:plan.resourceNames.staffDocs},{binding:'MEMBER_MEDIA',bucket_name:plan.resourceNames.memberMedia}]};
 const team={...common,name:plan.resourceNames.team,main:'script/worker.ho-production.mjs',compatibility_date:cfg.compatibility_date,compatibility_flags:cfg.compatibility_flags,vars:expectedFlags,services:expectedTeamServices,assets:{...cfg.assets,directory:'.open-next/assets'}};
 const caller={...common,name:plan.resourceNames.caller,main:'private-caller.mjs',compatibility_date:'2026-08-13',services:[{binding:'TARGET',service:plan.resourceNames.team}]};
 const configs={core,team,caller};for(const c of Object.values(configs)){
  assert.equal(c.workers_dev,false);assert.equal(c.preview_urls,false);assert.equal(c.keep_vars,false);
  for(const k of ['routes','route','triggers','env','send_email','queues','kv_namespaces','durable_objects'])assert.ok(!Object.hasOwn(c,k));
  for(const b of c.services??[])assert.ok([plan.resourceNames.core,plan.resourceNames.team].includes(b.service));
 }
 const marker=k=>'PAP2724-M12-'+plan.runId+'-'+k+'-'+h(inputBytes).slice(0,12);
 return {kind:'PAP2724_GREENFIELD_PRIVATE_WORKER_LAYOUTS',scope:plan.scope,runId:plan.runId,configs,markers:Object.fromEntries(['core','team','caller'].map(k=>[k,marker(k)])),files:{core:{'index.js':coreWorker,'index.js.map':coreSourceMap},team:{'script/worker.ho-production.mjs':teamWorker},caller:{'private-caller.mjs':Buffer.from(smoke.source)}},assets,smoke,proof:{coreWorkerSha256:h(coreWorker),teamWorkerSha256:h(teamWorker),callerSourceSha256:smoke.sourceSha256,configSha256s:Object.fromEntries(Object.entries(configs).map(([k,c])=>[k,hash(c)])),storageIdentitySha256:hash(storageReceipts),excludedLiveEvaluator:true,assets:assets.length},requiredEphemeralSecretNames:['STAFF_PASSWORD_PEPPER','PINO_BOOTSTRAP_FOUNDER_PASSWORD','STAFF_REGISTRATION_PII_KEY'],sourceOnly:true,hostedAuthorized:false,sendable:false,releaseAuthorized:false};
}
