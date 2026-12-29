import test from 'node:test';
import assert from 'node:assert/strict';
import { assertReviewedProtectedTree as verify } from './team-reviewed-protected-drift.mjs';

const before = {
  'package.json':'ddd30be63194e52c76fd838ad8d3864adcac990f',
  'scripts/staging-cd-guard.mjs':'3ead26c4c66974fe5923970cc4c3ab45a7ddf8d4',
  'scripts/staging-cd-guard.node-test.mjs':'f513b2ce934c0aeee85bbb914358911b9760b8c0',
  'src/shift-runtime/core.ts':'a'.repeat(40),
};
const after = {...before,
  'package.json':'8e2c7e861ed771c65ddfff4499684faa6e6bebdd',
  'scripts/staging-cd-guard.mjs':'3f997a3e023505bb0029d45a6f92fceaaa59e383',
  'scripts/staging-cd-guard.node-test.mjs':'e2fe6d174f19303d484b907f093a08c02c21a5a6',
};
test('unchanged protected tree stays eligible',()=>verify(before,{...before}));
test('exact reviewed blob transition remains eligible',()=>verify(before,after));
test('unknown protected change fails',()=>assert.throws(()=>verify(before,{...after,'src/shift-runtime/core.ts':'b'.repeat(40)})));
test('changed old or new reviewed blob fails',()=>{
  assert.throws(()=>verify({...before,'package.json':'b'.repeat(40)},after));
  assert.throws(()=>verify(before,{...after,'package.json':'b'.repeat(40)}));
});
test('partial transition, extra file, deletion, reverse transition fail',()=>{
  assert.throws(()=>verify(before,{...before,'package.json':after['package.json']}));
  assert.throws(()=>verify(before,{...after,'src/checklist/new.ts':'a'.repeat(40)}));
  const { 'src/shift-runtime/core.ts':removed,...deleted }=after;
  assert.throws(()=>verify(before,deleted));
  assert.throws(()=>verify(after,before));
});
