import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decision, admit} from './team-supplier-preflight.mjs';

const a='12345678-1234-1234-1234-123456789abc', b='b'+a.slice(1);
const live=(version_id,percentage=100)=>({success:true,result:{deployments:[{versions:[{version_id,percentage}]}]}});
const checklist={CHECKLIST_M3_RUNTIME:'enabled',CHECKLIST_M3_CORE_VERSION_ID:a};
const camera={CAMERA_RUNTIME_ADDITIONAL_CENTER_ID:'center',TOS_SHIFT_RUNTIME_ADMISSION:'enabled',
  BO_TIMEKEEPING_EVIDENCE_RUNTIME:'enabled',TOS_SHIFT_RUNTIME_CORE_VERSION_ID:a};
const config={vars:Object.freeze({...checklist,...camera})};
test('disabled and both approved',()=>{
  for(const vars of [{},checklist,camera,config.vars]) assert.equal(decision({vars},live(a))[0],'READY');
});
test('pin drift identifies each consumer',()=>{
  assert.deepEqual(decision({vars:checklist},live(b)),['WAITING_CORE','CHECKLIST']);
  assert.deepEqual(decision({vars:camera},live(b)),['WAITING_CORE','DUAL_CAMERA']);
  assert.equal(decision({...config,vars:{...config.vars,TOS_SHIFT_RUNTIME_CORE_VERSION_ID:b}},live(a))[0],'BLOCKED');
});
test('invalid evidence never resumes',async()=>{
  const split=live(a); split.result.deployments[0].versions.push({version_id:b,percentage:0});
  for(const r of [null,{},live(''),live(a,99),split,{...live(a),success:false}])
    assert.equal(await admit(config,async()=>r,()=>{},assert.fail),'BLOCKED');
  for(const vars of [{...camera,BO_TIMEKEEPING_EVIDENCE_RUNTIME:''},{CHECKLIST_M3_RUNTIME:'enabled'}])
    assert.equal(decision({vars},live(a))[0],'BLOCKED');
  await assert.rejects(admit(config,async()=>{throw Error('offline')},assert.fail),/offline/);
});
test('bounded resume with unchanged approval only',async()=>{
  for(const [seq,want] of [[[b,a], 'READY'],[[b,b,b],'WAITING_CORE']]){
    const reports=[];
    assert.equal(await admit(config,async()=>live(seq.shift()),s=>reports.push(s),async()=>{}),want);
    assert.equal(seq.length,0);
    assert.equal(reports[0],'WAITING_CORE');
    assert.equal(reports.at(-1),want);
  }
});
test('preflight before npm, independent supplier assertions still before deploy',()=>{
  const y=readFileSync('.github/workflows/candidate-staging-deploy.yml','utf8');
  let i=-1;
  for(const token of ['id: admission','id: bindings','node scripts/team-supplier-preflight.mjs','commits/main','npm ci','CAS release','assertChecklistSupplierVersion','assertDualCameraSupplierVersion','assertGuestSupplierVersion','SERVING_BOUNDARY_PASS','Report guarded']){
    const j=y.indexOf(token,i+1);
    assert.ok(j>i,token); i=j;
  }
});

import {verify,resume} from './team-linear-release.mjs';
const selection={sha:'a'.repeat(40),ciId:'1',coreId:'2',previous:'3',lease:'selected'};
const ok={head_branch:'main',status:'completed',conclusion:'success'};
const snapshot={current:'selected',main:selection.sha,ci:{...ok,id:1,head_sha:selection.sha,event:'push',path:'.github/workflows/pr-validation.yml'},
  prior:{id:3,status:'completed'},release:{...ok,id:2,path:'.github/workflows/candidate-staging-deploy.yml',head_sha:'core',updated_at:'2026-01-01T00:00:00Z'},
  receipt:{kind:'CORE_STAGING_CD_PASS',runId:'2',sourceSha:'core',productionMutation:false,trafficPercent:100,activeVersionId:a},
  secrets:['CHECKLIST_M3_CORE_VERSION_ID','TOS_SHIFT_RUNTIME_CORE_VERSION_ID'].map(name=>({name,updatedAt:'2026-01-01T00:00:01Z'}))};
test('controller waits for both approvals then dispatches once',async()=>{
  let calls=0, probes=0;
  await resume(()=>verify(selection,probes++ ? snapshot : {...snapshot,secrets:snapshot.secrets.slice(1)}),()=>calls++,async()=>{});
  assert.equal(calls,1);assert.equal(probes,2);
  assert.deepEqual(decision(config,live(a),b),['BLOCKED','CORE_CHANGED']);
});
test('stale approval, failed CI, new main, lease loss, changed release or ambiguous traffic stop resume',async()=>{
  assert.equal(verify(selection,{...snapshot,secrets:snapshot.secrets.map(s=>({...s,updatedAt:'2025-01-01'}))}),false);
  for(const patch of [{main:'changed'},{current:'lost'},{prior:{id:4,status:'completed'}},{ci:{...snapshot.ci,conclusion:'failure'}},{release:{...snapshot.release,id:4}},{receipt:{...snapshot.receipt,trafficPercent:99}}])
    assert.throws(()=>verify(selection,{...snapshot,...patch}));
  await assert.rejects(resume(()=>false,assert.fail,async()=>{}),/WAITING_CORE/);
});
test('dispatch errors never trigger a second release',async()=>{
  let n=0;
  await assert.rejects(resume(()=>true,()=>{n++;throw Error('timeout')}),/timeout/);
  assert.equal(n,1);
});
