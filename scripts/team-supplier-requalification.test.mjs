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
const evidence={version:async id=>id===a?version(a,A,'1'):version(b,B,'2'),compare:async()=>({status:'ahead',merge_base_commit:{sha:A}}),tree:async s=>({...tree,tree:[...tree.tree,{path:'src/modules/pinoria/ads.ts',type:'blob',sha:s}]}),run:async()=>cd,receipt:async()=>receipt,ci:async()=>ci,jobs:async()=>jobs};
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
