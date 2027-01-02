import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {qualify} from './team-supplier-requalification.mjs';
const a='12345678-1234-1234-1234-123456789abc', b='b'+a.slice(1), A='a'.repeat(40), B='b'.repeat(40);
const config={name:'pino-team-os-staging',vars:{APP_ENV:'staging',CHECKLIST_M3_RUNTIME:'enabled',CHECKLIST_M3_CORE_VERSION_ID:a,CAMERA_RUNTIME_ADDITIONAL_CENTER_ID:'center',TOS_SHIFT_RUNTIME_ADMISSION:'enabled',BO_TIMEKEEPING_EVIDENCE_RUNTIME:'enabled',TOS_SHIFT_RUNTIME_CORE_VERSION_ID:a}};
const live=(id=b,percentage=100)=>({success:true,result:{deployments:[{versions:[{version_id:id,percentage}]}]}});
const version=(id,s,run)=>({success:true,result:{id,annotations:{'workers/message':'staging sha='+s+' run='+run,'workers/tag':'staging-'+s.slice(0,12)},resources:{bindings:[{name:'APP_ENV',type:'plain_text',text:'staging'},{name:'DB',type:'d1',id:'staging-db'}]}}});
const tree={truncated:false,tree:['.github/workflows/ci.yml','scripts/pap2484-checklist-cd-guard.node-test.mjs','ops/pap2473-camera-staging-identity.node-test.mjs','src/modules/checklist/a.ts'].map(path=>({path,type:'blob',sha:A}))};
const common={head_sha:B,head_branch:'main',status:'completed',conclusion:'success'};
const cd={...common,id:2,event:'workflow_run',path:'.github/workflows/candidate-staging-deploy.yml',updated_at:'2026-01-01T02:00:00Z'};
const ci={...common,id:1,event:'push',path:'.github/workflows/ci.yml',updated_at:'2026-01-01T01:00:00Z'};
const jobs=['Core governance, migrations and typecheck','Fast feedback (lint, typecheck, reviewer boundary)',...Array.from({length:4},(_,i)=>'Core Vitest shard '+(i+1)+'/4'),'validate'].map(name=>({name,conclusion:'success'}));
const receipt={kind:'CORE_STAGING_CD_PASS',sourceSha:B,runId:'2',activeVersionId:b,trafficPercent:100,productionMutation:false};
const evidence={version:async id=>id===a?version(a,A,'1'):version(b,B,'2'),compare:async()=>({status:'ahead',merge_base_commit:{sha:A}}),tree:async s=>({...tree,tree:[...tree.tree,{path:'src/modules/pinoria/application/house-ad-store.ts',type:'blob',sha:s}]}),run:async()=>cd,receipt:async()=>receipt,ci:async()=>ci,jobs:async()=>jobs};
test('unrelated Core change requalifies both generated pins without mutating input or flags',async()=>{
 const result=await qualify(config,live(),'',evidence);
 assert.deepEqual(result,{...config,vars:{...config.vars,CHECKLIST_M3_CORE_VERSION_ID:b,TOS_SHIFT_RUNTIME_CORE_VERSION_ID:b}});
 assert.equal(config.vars.CHECKLIST_M3_CORE_VERSION_ID,a);
});
test('already admitted or dormant requires no new proof',async()=>{
 assert.equal(await qualify(config,live(a),'',{}),config);
 const dormant={name:config.name,vars:{APP_ENV:'staging'}};
 assert.equal(await qualify(dormant,live(),'',{}),dormant);
});
test('conflicting pins, wrong env, unexpected serving version and partial traffic fail closed',async()=>{
 const conflicting={...config,vars:{...config.vars,TOS_SHIFT_RUNTIME_CORE_VERSION_ID:b}};
 for(const [c,d,e] of [[conflicting,live(),''],[config,live(b,99),''],[config,live(),a],[{...config,name:'production'},live(),'']])
   await assert.rejects(qualify(c,d,e,evidence));
});
test('missing or changed proof fails closed',async()=>{
 const cases=[
 {version:async()=>({success:false})},
 {version:async id=>id===a?version(a,A,'1'):{...version(b,B,'2'),result:{...version(b,B,'2').result,resources:{bindings:[{name:'APP_ENV',type:'plain_text',text:'staging'}]}}}},
 {compare:async()=>({status:'diverged'})},
 {tree:async()=>({...tree,truncated:true})},
 {tree:async s=>s===A?tree:{...tree,tree:tree.tree.map(x=>({...x,sha:B}))}},
 {run:async()=>({...cd,conclusion:'failure'})},
 {receipt:async()=>({...receipt,activeVersionId:a})},
 {receipt:async()=>({...receipt,productionMutation:true})},
 {receipt:async()=>({...receipt,trafficPercent:99})},
 {receipt:async()=>{throw Error('artifact expired')}},
 {ci:async()=>({...ci,head_sha:A})},
 {ci:async()=>({...ci,updated_at:'2026-01-02T00:00:00Z'})},
 {jobs:async()=>jobs.slice(0,-1)},
 {jobs:async()=>jobs.map((x,i)=>i?x:{...x,conclusion:'failure'})},
 ];
 for(const delta of cases) await assert.rejects(qualify(config,live(),'',{...evidence,...delta}));
});
test('qualification runs before original supplier preflight, build and exact CAS guards',()=>{
 const y=readFileSync('.github/workflows/candidate-staging-deploy.yml','utf8');
 const order=['node scripts/team-supplier-requalification.mjs','node scripts/team-supplier-preflight.mjs','npm ci','CAS release','assertChecklistSupplierVersion','assertDualCameraSupplierVersion','npx wrangler deploy -c'];
 let i=-1;
 for(const token of order){const j=y.indexOf(token,i+1);assert(j>i,token);i=j;}
 assert(y.includes('CORE_RELEASE_GH_TOKEN: \${{ secrets.PINO_CORE_RELEASE_READ_TOKEN }}'.replace('\\$','$')));
});

test('reviewed 0254 transition still requires all Core receipt, CI and binding evidence',async()=>{
 const old={'package.json':'ddd30be63194e52c76fd838ad8d3864adcac990f','scripts/staging-cd-guard.mjs':'3ead26c4c66974fe5923970cc4c3ab45a7ddf8d4','scripts/staging-cd-guard.node-test.mjs':'f513b2ce934c0aeee85bbb914358911b9760b8c0'};
 const next={'package.json':'8e2c7e861ed771c65ddfff4499684faa6e6bebdd','scripts/staging-cd-guard.mjs':'6769d2e17e72814832baa5bafe2fb2cfc7536a21','scripts/staging-cd-guard.node-test.mjs':'2423a03ef38250e72c06f552e56ca3264ca3bd7d'};
 const withReview={...evidence,tree:async s=>({...tree,tree:[...tree.tree,...Object.entries(s===A?old:next).map(([path,sha])=>({path,type:'blob',sha}))]})};
 assert.equal((await qualify(config,live(),'',withReview)).vars.CHECKLIST_M3_CORE_VERSION_ID,b);
 await assert.rejects(qualify(config,live(),'',{...withReview,receipt:async()=>({...receipt,productionMutation:true})}));
 await assert.rejects(qualify(config,live(),'',{...withReview,jobs:async()=>jobs.slice(0,-1)}));
 await assert.rejects(qualify(config,live(),'',{...withReview,tree:async s=>({...tree,tree:[...tree.tree,...Object.entries(s===A?old:{...next,'package.json':A}).map(([path,sha])=>({path,type:'blob',sha}))]})}));
 assert.equal(config.vars.CHECKLIST_M3_CORE_VERSION_ID,a);
});
test('nightly Core receipt is admissible only with unchanged protected tree',async()=>{
 const nightly={...evidence,run:async()=>({...cd,event:'schedule'})};
 assert.equal((await qualify(config,live(),'',nightly)).vars.CHECKLIST_M3_CORE_VERSION_ID,b);
 await assert.rejects(qualify(config,live(),'',{...nightly,tree:async s=>s===A?tree:{...tree,tree:tree.tree.map(x=>({...x,sha:B}))}}));
});

test('PAP-3172 exact recovery pair qualifies only with exact binding addition, protected blobs, and full independent evidence',async t=>{
 const anchor='43bb1ab4-1401-4589-948b-fbefeb8d73cc',current='dec38a02-ed0d-42cf-8509-85bbd8d1e7af';
 const oldSha='f1f243ceb163347fadf2bafb7663d1ff010f2281',newSha='95d2964293e9e6c52b261a0ae3318bb4523f7cd4';
 const oldRun='52316742657',newRun='52637014210';
 // Exact non-secret provider metadata fixture; no Center-based product authorization.
 const addition={"name":"TV_ADS_PILOT_CENTERS","type":"plain_text","text":"01a208c1-8909-7aee-891b-109558e986f9"};
 const pairs={
  '.github/workflows/candidate-staging-deploy.yml':['8706e5a9590851b05a7735225569de5d07dc0fa1','86068a8251362aec4dd7631cf723dd2290378373'],
  'package.json':['8e2c7e861ed771c65ddfff4499684faa6e6bebdd','f344297101acd961e3619de8b41411586942bdf2'],
  'scripts/staging-cd-guard.mjs':['3f997a3e023505bb0029d45a6f92fceaaa59e383','6769d2e17e72814832baa5bafe2fb2cfc7536a21'],
  'scripts/staging-cd-guard.node-test.mjs':['e2fe6d174f19303d484b907f093a08c02c21a5a6','2423a03ef38250e72c06f552e56ca3264ca3bd7d'],
  'src/modules/delivery/application/opening-checklist-configuration-store.ts':['edb52e7b4175f3e9ea6ddffd5bf6307b99654a5d','f14d075a68c9e02ea202a5a5e80b634c1aa2bd18'],
  'src/transport/bo/checklist-configuration-transport.ts':['08aeaf4b0ce799bebfa4b1358934216d01691589','16a869962469554ee79c1b93dd364014da8b3de1'],
 };
 const ready={...config,vars:{...config.vars,CHECKLIST_M3_CORE_VERSION_ID:anchor,TOS_SHIFT_RUNTIME_CORE_VERSION_ID:anchor}};
 const nextTree=s=>({...tree,tree:[...tree.tree,...Object.entries(pairs).map(([path,blobs])=>({path,type:'blob',sha:blobs[s===oldSha?0:1]}))]});
 const versionEvidence=id=>{
  const v=id===anchor?version(anchor,oldSha,oldRun):version(id,newSha,newRun);
  if(id!==anchor)v.result.resources.bindings.push({...addition});
  return v;
 };
 const receiptEvidence={...receipt,sourceSha:newSha,runId:newRun,activeVersionId:current};
 const exact={...evidence,version:async id=>versionEvidence(id),tree:async s=>nextTree(s),
  compare:async()=>({status:'ahead',merge_base_commit:{sha:oldSha}}),
  run:async()=>({...cd,id:Number(newRun),head_sha:newSha}),
  ci:async()=>({...ci,head_sha:newSha}),receipt:async()=>receiptEvidence};
 assert.deepEqual(await qualify(ready,live(current),current,exact),{...ready,vars:{...ready.vars,CHECKLIST_M3_CORE_VERSION_ID:current,TOS_SHIFT_RUNTIME_CORE_VERSION_ID:current}});
 assert.equal(ready.vars.CHECKLIST_M3_CORE_VERSION_ID,anchor);
 // The new Shift Lead pin is already independently pinned to the serving Core;
 // qualify the two legacy inputs without changing this new pin or activation flag.
 const lead={...ready,main:'worker.team-staging.mjs',keep_vars:false,preview_urls:false,
  services:[{binding:'PINO_WORKFORCE_CORE',service:'pino-core-staging',entrypoint:'WorkforceControlPlane'}],
  vars:{...ready.vars,BO_UI_ONLY:'enabled',TOS_SHIFT_LEAD_WORKSPACE_ADMISSION:'enabled',TOS_SHIFT_LEAD_CORE_VERSION_ID:current}};
 const qualifiedLead=await qualify(lead,live(current),current,exact);
 assert.equal(qualifiedLead.vars.CHECKLIST_M3_CORE_VERSION_ID,current);
 assert.equal(qualifiedLead.vars.TOS_SHIFT_RUNTIME_CORE_VERSION_ID,current);
 assert.equal(qualifiedLead.vars.TOS_SHIFT_LEAD_CORE_VERSION_ID,current);
 assert.equal(qualifiedLead.vars.TOS_SHIFT_LEAD_WORKSPACE_ADMISSION,'enabled');
 // The prior reviewed PAP-3151 input anchors can remain in protected
 // variables after successful generated-only requalification. Verify the
 // entire cumulative delta against the immutable source, not the live Team pin.
 const historicalBefore={'package.json':'ddd30be63194e52c76fd838ad8d3864adcac990f',
  'scripts/staging-cd-guard.mjs':'3ead26c4c66974fe5923970cc4c3ab45a7ddf8d4',
  'scripts/staging-cd-guard.node-test.mjs':'f513b2ce934c0aeee85bbb914358911b9760b8c0'};
 const historicals=[
  ['9e7ad060-e909-444f-9850-e70b72dfc534','0c567215e9532920ccc450dc8aff732406217776','52265475000'],
  ['62426e19-4788-4a37-991c-7c166f596481','ba6d4f003828c744827e8939dbda16b5fc825be0','52284902277'],
 ];
 for(const [priorId,priorSha,priorRun] of historicals){
  const c={...ready,vars:{...ready.vars,CHECKLIST_M3_CORE_VERSION_ID:priorId,TOS_SHIFT_RUNTIME_CORE_VERSION_ID:priorId}};
  const historicalTree=s=>{const t=nextTree(s===priorSha?oldSha:s);if(s===priorSha) for(const x of t.tree) if(Object.hasOwn(historicalBefore,x.path))x.sha=historicalBefore[x.path];return t;};
  const h={...exact,version:async id=>id===priorId?version(id,priorSha,priorRun):versionEvidence(id),
   tree:async s=>historicalTree(s),compare:async()=>({status:'ahead',merge_base_commit:{sha:priorSha}})};
  assert.deepEqual(await qualify(c,live(current),current,h),{...c,vars:{...c.vars,CHECKLIST_M3_CORE_VERSION_ID:current,TOS_SHIFT_RUNTIME_CORE_VERSION_ID:current}});
  assert.equal(c.vars.CHECKLIST_M3_CORE_VERSION_ID,priorId);
  const historicLead={...lead,vars:{...lead.vars,CHECKLIST_M3_CORE_VERSION_ID:priorId,TOS_SHIFT_RUNTIME_CORE_VERSION_ID:priorId}};
  const qualifiedHistoricLead=await qualify(historicLead,live(current),current,h);
  for(const key of ['CHECKLIST_M3_CORE_VERSION_ID','TOS_SHIFT_RUNTIME_CORE_VERSION_ID','TOS_SHIFT_LEAD_CORE_VERSION_ID'])assert.equal(qualifiedHistoricLead.vars[key],current);
  assert.equal(qualifiedHistoricLead.vars.TOS_SHIFT_LEAD_WORKSPACE_ADMISSION,'enabled');
  assert.equal(historicLead.vars.CHECKLIST_M3_CORE_VERSION_ID,priorId);
  await assert.rejects(qualify({...historicLead,vars:{...historicLead.vars,TOS_SHIFT_LEAD_CORE_VERSION_ID:priorId}},live(current),current,h));
  await assert.rejects(qualify(c,live(current),current,{...h,version:async id=>id===priorId?version(id,priorSha,'999'):versionEvidence(id)}));
  await assert.rejects(qualify(c,live(current),current,{...h,tree:async s=>{const t=historicalTree(s);if(s===priorSha)t.tree.find(x=>x.path==='package.json').sha=A;return t;}}));
  await assert.rejects(qualify(c,live(current),current,{...h,version:async id=>{const v=id===priorId?version(id,priorSha,priorRun):versionEvidence(id);if(id===priorId)v.result.resources.bindings.push({name:'UNREVIEWED',type:'plain_text',text:'drift'});return v;}}));
  await assert.rejects(qualify(c,live(current),current,{...h,receipt:async()=>({...receiptEvidence,trafficPercent:99})}));
 }
 // Prove a later live Core against the reviewed immutable source, not a
 // mutable Team pin. BO News changes are outside the protected tree.
 await t.test('reviewed descendants qualify all three exact input anchors and reject missing or changed proof',async()=>{
  const descendantId='6804c5a3-d18a-4451-aa42-65d093f01a43';
  const descendantSha='b57eec267e52b13a8113c6fd69b1d999a317fe43';
  const descendantRun='52660317466';
  for(const [priorId,priorSha,priorRun] of [[anchor,oldSha,oldRun],...historicals]){
   const c={...lead,vars:{...lead.vars,CHECKLIST_M3_CORE_VERSION_ID:priorId,TOS_SHIFT_RUNTIME_CORE_VERSION_ID:priorId,TOS_SHIFT_LEAD_CORE_VERSION_ID:descendantId}};
   const descendantVersion=id=>{
    if(id===priorId)return version(id,priorSha,priorRun);
    if(id!==descendantId)throw Error('Unexpected version request');
    const v=version(id,descendantSha,descendantRun);
    v.result.resources.bindings.push({...addition});
    return v;
   };
   const descendantTree=s=>{
    assert([priorSha,newSha,descendantSha].includes(s),'Unexpected tree source');
    const v=nextTree(s===priorSha?oldSha:newSha);
    if(s===priorSha && priorId!==anchor)for(const x of v.tree)if(Object.hasOwn(historicalBefore,x.path))x.sha=historicalBefore[x.path];
    if(s===descendantSha)v.tree.push({path:'src/transport/bo/bo-news-transport.ts',type:'blob',sha:B});
    return v;
   };
   const descendantReceipt={...receipt,sourceSha:descendantSha,runId:descendantRun,activeVersionId:descendantId};
   const compare=async(s,end)=>{
    assert([priorSha,newSha].includes(s) && end===descendantSha,'Unexpected ancestry query');
    return {status:'ahead',merge_base_commit:{sha:s}};
   };
   const proof={...evidence,version:async id=>descendantVersion(id),tree:async s=>descendantTree(s),
    compare,run:async id=>{assert.equal(id,descendantRun);return {...cd,id:Number(descendantRun),head_sha:descendantSha};},
    ci:async s=>{assert.equal(s,descendantSha);return {...ci,head_sha:descendantSha};},
    receipt:async id=>{assert.equal(id,descendantRun);return descendantReceipt;}};
   const qualified=await qualify(c,live(descendantId),descendantId,proof);
   for(const key of ['CHECKLIST_M3_CORE_VERSION_ID','TOS_SHIFT_RUNTIME_CORE_VERSION_ID','TOS_SHIFT_LEAD_CORE_VERSION_ID'])assert.equal(qualified.vars[key],descendantId);
   assert.equal(c.vars.CHECKLIST_M3_CORE_VERSION_ID,priorId);
   assert.equal(c.vars.TOS_SHIFT_RUNTIME_CORE_VERSION_ID,priorId);
   assert.equal(qualified.vars.TOS_SHIFT_LEAD_WORKSPACE_ADMISSION,'enabled');
   const withoutLead={...ready,vars:{...ready.vars,CHECKLIST_M3_CORE_VERSION_ID:priorId,TOS_SHIFT_RUNTIME_CORE_VERSION_ID:priorId}};
   assert.equal((await qualify(withoutLead,live(descendantId),descendantId,proof)).vars.CHECKLIST_M3_CORE_VERSION_ID,descendantId);
   const bad=[
    {compare:async(s,end)=>s===newSha?{status:'diverged'}:compare(s,end)},
    {compare:async(s,end)=>s===newSha?{status:'ahead',merge_base_commit:{sha:priorSha}}:compare(s,end)},
    {compare:async(s,end)=>s===priorSha?{status:'diverged'}:compare(s,end)},
    {tree:async s=>s===newSha?{truncated:true}:descendantTree(s)},
    {tree:async s=>{const v=descendantTree(s);if(s===newSha)v.tree.find(x=>x.path==='package.json').sha=A;return v;}},
    {tree:async s=>{const v=descendantTree(s);if(s===descendantSha)v.tree.find(x=>x.path==='package.json').sha=A;return v;}},
    {tree:async s=>{const v=descendantTree(s);if(s===descendantSha)v.tree.push({path:'src/modules/checklist/changed.ts',type:'blob',sha:B});return v;}},
    {version:async id=>{const v=descendantVersion(id);if(id===descendantId)v.result.resources.bindings.push({name:'UNREVIEWED',type:'plain_text',text:'drift'});return v;}},
    {version:async id=>{const v=descendantVersion(id);if(id===descendantId)v.result.resources.bindings.find(x=>x.name==='DB').id='other';return v;}},
    {version:async id=>id===priorId?version(priorId,priorSha,'999'):descendantVersion(id)},
    {run:async()=>({...cd,id:Number(descendantRun),head_sha:descendantSha,conclusion:'failure'})},
    {receipt:async()=>({...descendantReceipt,activeVersionId:current})},
    {receipt:async()=>({...descendantReceipt,productionMutation:true})},
    {receipt:async()=>{throw Error('receipt unavailable');}},
    {ci:async()=>({...ci,head_sha:newSha})},
    {jobs:async()=>jobs.slice(0,-1)},
   ];
   for(const mutation of bad)await assert.rejects(qualify(c,live(descendantId),descendantId,{...proof,...mutation}));
   await assert.rejects(qualify({...c,vars:{...c.vars,TOS_SHIFT_LEAD_CORE_VERSION_ID:current}},live(descendantId),descendantId,proof));
   await assert.rejects(qualify(c,live(descendantId,99),descendantId,proof));
   await assert.rejects(qualify(c,live(descendantId),current,proof));
  }
 });
 // A different version of the SAME source must never inherit this review.
 await assert.rejects(qualify(ready,live(b),b,exact));
 const mutations=[
  {version:async id=>{const v=versionEvidence(id);if(id===current)v.result.resources.bindings.pop();return v;}},
  {version:async id=>{const v=versionEvidence(id);if(id===current)v.result.resources.bindings.at(-1).text+='-drift';return v;}},
  {version:async id=>{const v=versionEvidence(id);if(id===current)v.result.resources.bindings.push({name:'OTHER',type:'plain_text',text:'unreviewed'});return v;}},
  {version:async id=>{const v=versionEvidence(id);if(id===current)v.result.resources.bindings.find(x=>x.name==='DB').id='other-db';return v;}},
  {tree:async s=>{const t=nextTree(s);if(s===newSha)t.tree.find(x=>x.path==='package.json').sha=B;return t;}},
  {tree:async s=>{const t=nextTree(s);if(s===newSha)t.tree.push({path:'src/modules/checklist/new.ts',type:'blob',sha:B});return t;}},
  {compare:async()=>({status:'diverged'})},
  {receipt:async()=>({...receiptEvidence,productionMutation:true})},
  {receipt:async()=>({...receiptEvidence,activeVersionId:anchor})},
  {run:async()=>({...cd,id:Number(newRun),head_sha:newSha,conclusion:'failure'})},
  {jobs:async()=>jobs.slice(0,-1)}
 ];
 for(const mutation of mutations)await assert.rejects(qualify(ready,live(current),current,{...exact,...mutation}));
});

test('PAP-944 admits a current Shift Lead pin only after independent legacy supplier proof',async()=>{
 const c={...config,main:'worker.team-staging.mjs',preview_urls:false,keep_vars:false,
  services:[{binding:'PINO_WORKFORCE_CORE',service:'pino-core-staging',entrypoint:'WorkforceControlPlane'}],
  vars:{...config.vars,BO_UI_ONLY:'enabled',TOS_SHIFT_LEAD_WORKSPACE_ADMISSION:'enabled',TOS_SHIFT_LEAD_CORE_VERSION_ID:b}};
 const out=await qualify(c,live(),b,evidence);
 assert.equal(out.vars.CHECKLIST_M3_CORE_VERSION_ID,b);
 assert.equal(out.vars.TOS_SHIFT_RUNTIME_CORE_VERSION_ID,b);
 assert.equal(out.vars.TOS_SHIFT_LEAD_CORE_VERSION_ID,b);
 assert.equal(c.vars.CHECKLIST_M3_CORE_VERSION_ID,a);
 const stale={...c,vars:{...c.vars,TOS_SHIFT_LEAD_CORE_VERSION_ID:a}};
 const rotated=await qualify(stale,live(),b,evidence);
 assert.equal(rotated.vars.TOS_SHIFT_LEAD_CORE_VERSION_ID,b);
 assert.equal(stale.vars.TOS_SHIFT_LEAD_CORE_VERSION_ID,a);
 const only={...stale,vars:{...rotated.vars,TOS_SHIFT_LEAD_CORE_VERSION_ID:a}};
 assert.deepEqual(await qualify(only,live(),b,evidence),rotated);
 for(const change of [
   {tree:async s=>({...tree,tree:[...tree.tree,{path:'src/workforce.ts',type:'blob',sha:s}]})},
   {jobs:async()=>jobs.slice(1)}, {compare:async()=>({status:'behind'})},
   {receipt:async()=>({...receipt,trafficPercent:99})}
 ])await assert.rejects(qualify(only,live(),b,{...evidence,...change}));
 for(const invalid of [
  {...c,vars:{...c.vars,TOS_SHIFT_RUNTIME_CORE_VERSION_ID:'c'+a.slice(1)}},
  {...c,vars:{...c.vars,TOS_SHIFT_LEAD_CORE_VERSION_ID:'c'+a.slice(1)}},
  {...c,keep_vars:true},
  {...c,vars:{...c.vars,APP_ENV:'production'}},
 ])await assert.rejects(qualify(invalid,live(),b,evidence));
 await assert.rejects(qualify(c,live(a),b,evidence));
 await assert.rejects(qualify(c,live(),b,{...evidence,receipt:async()=>({ ...receipt,productionMutation:true})}));
});
import {reviewedProjection} from './team-supplier-requalification.mjs';
test('reviewed self history and migration accept exact blobs only',()=>{
 const pairs={"src/modules/workforce/application/timekeeping-service.ts":["4bfc2852e6b11564d6da691658ce39759f95307b","4241dbd74dcde3ca0fd42fe07dd85f9d84d1a2d0"],"scripts/staging-cd-guard.node-test.mjs":["2423a03ef38250e72c06f552e56ca3264ca3bd7d","ab0f32660c20141ef1c1e68d3d3b5310470cf4ed"],"scripts/staging-cd-guard.mjs":["6769d2e17e72814832baa5bafe2fb2cfc7536a21","26e9e8bfd2a4ecdd65b549320d9cc68fc4778da8"],"package.json":["f344297101acd961e3619de8b41411586942bdf2","8c4ee069716ba873669d49fe736a91380647e79b"]};
 const source='a873aedd2e708551063373b2f0bb6ca9e4d305ec';
 for(const lead of [true,false]){
  const map=i=>Object.fromEntries(Object.entries(pairs).filter(([k])=>!lead||k.includes('timekeeping')).map(([k,v])=>[k,lead?['blob','100644',v[i]]:v[i]]));
  const x=map(0),y=map(1);
  assert(reviewedProjection(x,y,source,lead));
  assert(!reviewedProjection(x,y,A,lead));
  assert(!reviewedProjection(x,{...y,extra:B},source,lead));
  for(const k of Object.keys(x)){
   assert(!reviewedProjection({...x,[k]:A},y,source,lead));
   assert(!reviewedProjection(x,{...y,[k]:A},source,lead));
  }
 }
});
import {verifyContracts} from './team-supplier-requalification.mjs';
import {contractEvidence} from './supplier-contracts.mjs';
test('Core contract receipt cannot excuse shared changes or a different emitter',()=>{
 const base={truncated:false,tree:[...tree.tree,{path:'src/modules/workforce/timekeeping.ts',type:'blob',sha:A}]};
 const files={
  '.github/workflows/candidate-staging-deploy.yml':'a9f203365a4b9ffeca4c4767eb6ca6ed14bc9078',
  'scripts/production-authority/core-cd-v2-integrated.node-test.mjs':'6c825b65070a57037c964b7736117e25e51af907',
  'scripts/emit-supplier-contracts.mjs':'733a291484428b7a7259081c2e417353164d5dc6',
  'scripts/supplier-contracts.mjs':'0f77bde8ffcf7e238d6327666648acf3a1199c60',
  'scripts/supplier-contracts.node-test.mjs':'61396eb1a9d9cd300e5034b1785f146c8a40823e'
};
 const next={truncated:false,tree:[...base.tree,...Object.entries(files).map(([path,sha])=>({path,sha,type:'blob',mode:'100644'}))]};
 const proof=contractEvidence(B,next.tree);
 verifyContracts(B,proof,base,next);
 // Only the reviewed TV test transition is eligible, even with a fresh receipt.
 const path='test/pinoria-tv-spatial-config.test.ts';
 const prior={path,mode:'100644',type:'blob',sha:'017a7c2b3a7f7bcdde62fab5748e27c4d172a283'};
 const reviewedTV={...prior,sha:'b5563bb93616df80038816bb237abeb7ba8e7979'};
 const checkTV=(old,now,...extra)=>{
  const snapshot={...next,tree:[...next.tree,now,...extra]};
  verifyContracts(B,contractEvidence(B,snapshot.tree),{...base,tree:[...base.tree,old]},snapshot);
 };
 checkTV(prior,reviewedTV);
 assert.throws(()=>checkTV({...prior,sha:A},reviewedTV));
 assert.throws(()=>checkTV(prior,{...reviewedTV,sha:B}));
 assert.throws(()=>checkTV(prior,{...reviewedTV,mode:'100755'}));
 assert.throws(()=>checkTV(prior,reviewedTV,{...reviewedTV,path:'test/unreviewed.test.ts'}));
 assert.throws(()=>verifyContracts(A,proof,base,next));
 assert.throws(()=>verifyContracts(B,undefined,base,next));
 for(const path of ['src/shared.ts','scripts/staging-cd-guard.mjs','src/modules/workforce/acl.ts','migrations/new.sql']){
  const t={...next,tree:[...next.tree,{path,type:'blob',sha:B}]};
  assert.throws(()=>verifyContracts(B,contractEvidence(B,t.tree),base,t));
 }
 next.tree.at(-1).sha=A;
 assert.throws(()=>verifyContracts(B,proof,base,next));
});

import {avatarSource,avatarTransition,projectReviewedAvatarTransition} from './team-reviewed-avatar-transition.mjs';
test('PAP-3181 Avatar delta requires the complete exact before/after transition and original receipt',()=>{
 const row=(path,sha)=>({path,sha,mode:'100644',type:'blob'});
 const before=Object.entries(avatarTransition).filter(([,pair])=>pair[0]).map(([path,pair])=>row(path,pair[0]));
 const after=Object.entries(avatarTransition).map(([path,pair])=>row(path,pair[1]));
 const stable=tree.tree.filter(x=>!Object.hasOwn(avatarTransition,x.path));
 const emitterFiles={
  '.github/workflows/candidate-staging-deploy.yml':'a9f203365a4b9ffeca4c4767eb6ca6ed14bc9078',
  'scripts/production-authority/core-cd-v2-integrated.node-test.mjs':'6c825b65070a57037c964b7736117e25e51af907',
  'scripts/emit-supplier-contracts.mjs':'733a291484428b7a7259081c2e417353164d5dc6',
  'scripts/supplier-contracts.mjs':'0f77bde8ffcf7e238d6327666648acf3a1199c60',
  'scripts/supplier-contracts.node-test.mjs':'61396eb1a9d9cd300e5034b1785f146c8a40823e'
 };
 const emitted=Object.entries(emitterFiles).map(([path,sha])=>row(path,sha));
 const base={truncated:false,tree:[...stable,...before]};
 const current={truncated:false,tree:[...stable,...after,...emitted]};
 const proof=contractEvidence(avatarSource,current.tree);
 assert.notDeepEqual(proof.contracts,contractEvidence(avatarSource,base.tree).contracts);
 verifyContracts(avatarSource,proof,base,current);
 verifyContracts(B,contractEvidence(B,current.tree),base,current);
 assert.deepEqual(projectReviewedAvatarTransition(avatarSource,base.tree,current.tree).filter(x=>Object.hasOwn(avatarTransition,x.path)),before);
 assert.deepEqual(current.tree.filter(x=>Object.hasOwn(avatarTransition,x.path)),after);
 const attempt=(t,b=base,p=contractEvidence(avatarSource,t.tree))=>verifyContracts(avatarSource,p,b,t);
 for(const x of after){
   for(const replacement of [{...x,sha:B},{...x,mode:'100755'},undefined]){
     const modified={...current,tree:current.tree.flatMap(y=>y.path===x.path?(replacement?[replacement]:[]):[y])};
     assert.throws(()=>attempt(modified),x.path);
   }
 }
 for(const x of before){
   assert.throws(()=>attempt(current,{...base,tree:base.tree.map(y=>y.path===x.path?{...y,sha:B}:y)}));
 }
 assert.throws(()=>attempt({...current,tree:[...current.tree,row('src/modules/workforce/acl.ts',B)]}));
 assert.throws(()=>attempt({...current,tree:[...current.tree,row('migrations/new.sql',B)]}));
 assert.throws(()=>attempt({...current,tree:[...current.tree,row('test/unreviewed.test.ts',B)]}));
 assert.throws(()=>attempt({...current,tree:[...current.tree,after[0]]}));
 assert.throws(()=>attempt(current,base,contractEvidence(avatarSource,base.tree)));
 assert.throws(()=>attempt(current,base,{...proof,source:B}));
});

import {extraTimeSource,extraTimeTransition,projectReviewedExtraTimeTransition} from './team-reviewed-extra-time-transition.mjs';
test('PAP-3182 Extra-Time delta requires the complete exact before/after transition and original receipt',()=>{
 const row=(path,sha)=>({path,sha,mode:'100644',type:'blob'});
 const avatarBefore=Object.entries(avatarTransition).filter(([,pair])=>pair[0]).map(([path,pair])=>row(path,pair[0]));
 const avatarAfter=Object.entries(avatarTransition).map(([path,pair])=>row(path,pair[1]));
 const extraBefore=Object.entries(extraTimeTransition).map(([path,pair])=>row(path,pair[0]));
 const extraAfter=Object.entries(extraTimeTransition).map(([path,pair])=>row(path,pair[1]));
 const stable=tree.tree.filter(x=>!Object.hasOwn(avatarTransition,x.path)&&!Object.hasOwn(extraTimeTransition,x.path));
 const emitterFiles={
  '.github/workflows/candidate-staging-deploy.yml':'a9f203365a4b9ffeca4c4767eb6ca6ed14bc9078',
  'scripts/production-authority/core-cd-v2-integrated.node-test.mjs':'6c825b65070a57037c964b7736117e25e51af907',
  'scripts/emit-supplier-contracts.mjs':'733a291484428b7a7259081c2e417353164d5dc6',
  'scripts/supplier-contracts.mjs':'0f77bde8ffcf7e238d6327666648acf3a1199c60',
  'scripts/supplier-contracts.node-test.mjs':'61396eb1a9d9cd300e5034b1785f146c8a40823e'
 };
 const emitted=Object.entries(emitterFiles).map(([path,sha])=>row(path,sha));
 const base={truncated:false,tree:[...stable,...avatarBefore,...extraBefore]};
 const current={truncated:false,tree:[...stable,...avatarAfter,...extraAfter,...emitted]};
 const proof=contractEvidence(extraTimeSource,current.tree);
 verifyContracts(extraTimeSource,proof,base,current);
 verifyContracts(B,contractEvidence(B,current.tree),base,current);
 assert.deepEqual(projectReviewedExtraTimeTransition(extraTimeSource,base.tree,current.tree).filter(x=>Object.hasOwn(extraTimeTransition,x.path)),extraBefore);
 const attempt=(t,b=base,p=contractEvidence(extraTimeSource,t.tree))=>verifyContracts(extraTimeSource,p,b,t);
 for(const x of extraAfter){
   for(const replacement of [{...x,sha:B},{...x,mode:'100755'},undefined]){
     const modified={...current,tree:current.tree.flatMap(y=>y.path===x.path?(replacement?[replacement]:[]):[y])};
     assert.throws(()=>attempt(modified),x.path);
   }
 }
 for(const x of extraBefore){
   assert.throws(()=>attempt(current,{...base,tree:base.tree.map(y=>y.path===x.path?{...y,sha:B}:y)}));
 }
 assert.throws(()=>attempt({...current,tree:[...current.tree,extraAfter[0]]}));
 assert.throws(()=>attempt(current,base,contractEvidence(extraTimeSource,base.tree)));
 assert.throws(()=>attempt(current,base,{...proof,source:B}));
});
