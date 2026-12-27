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
