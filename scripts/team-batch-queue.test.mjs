import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan } from './team-batch-queue.mjs';
const row = { sha:'head', date:new Date(0).toISOString() };
const green = { id:11, head_sha:'head', head_branch:'main', event:'push',
  path:'.github/workflows/pr-validation.yml', status:'completed', conclusion:'success' };
const state = (n,minutes=0,change={}) => plan(Array.from({length:n},(_,i)=>({...row,
  sha:i===n-1?'head':String(i)})),{...green,...change},minutes*60000).state;
test('empty queue and count/time boundaries',()=>{
  assert.equal(state(0),'EMPTY');
  assert.equal(state(2,59),'COLLECTING');
  assert.equal(state(1,60),'REVIEW_DUE');
  assert.equal(state(3),'REVIEW_DUE');
  assert.equal(state(5,0,{event:'workflow_dispatch'}),'REVIEW_DUE');
  assert.equal(state(6),'HOLD');
});
test('stale, incomplete or unrelated validation cannot qualify a batch',()=>{
  for (const change of [{head_sha:'old'},{event:'pull_request'},{head_branch:'topic'},
    {status:'queued'},{conclusion:'failure'},{path:'wrong'},{id:null}])
    assert.equal(state(3,61,change),'HOLD');
  assert.equal(state(1,-1),'HOLD');
});
