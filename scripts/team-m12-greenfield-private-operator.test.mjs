
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {classifyM12FencePurpose,prepareM12PrivateOperator} from './team-m12-greenfield-private-operator.mjs';
test('every known storage, seed, Worker and caller fence purpose is classified without a generic default',()=>{
 for(const p of ['CREATE','PREFLIGHT','COHORT_PREFLIGHT','COHORT_ALL_SEVEN_ABSENT','STORAGE_CREATE','DISPOSABLE_D1_SEED','WORKER_PREFLIGHT','WORKER_CREATE','PRIVATE_NATIVE_CHECKS','SEED_TRANSPORT_CREATE','D1_SEED_CREATE','FIXTURE_REVOCATION_CREATE','CALLER_PROXY_OPEN'])assert.equal(classifyM12FencePurpose(p),'CREATE');
 for(const p of ['CLEANUP','DELETE','WORKER_CLEANUP','WORKER_DELETE','COHORT_WORKERS_ABSENT','STORAGE_CLEANUP','SEED_TRANSPORT_CLEANUP','D1_SEED_CLEANUP','FIXTURE_REVOCATION_CLEANUP'])assert.equal(classifyM12FencePurpose(p),'CLEANUP');
 for(const p of ['READ','CREATE_READBACK','COHORT_FINAL_ABSENCE','WORKER_QUALIFIED_READBACK','WORKER_CLIENT_PERIMETER','SEED_TRANSPORT_READ','D1_SEED_READ','FIXTURE_REVOCATION_READ','CALLER_PROXY_TERMINAL'])assert.equal(classifyM12FencePurpose(p),'READ');
 for(const p of ['UNKNOWN','PRODUCTION_PROMOTION','TOKEN_ISSUANCE',''])assert.throws(()=>classifyM12FencePurpose(p));
});
test('source-only or invalid seed input cannot prepare a native operator',()=>{
 assert.throws(()=>prepareM12PrivateOperator({runId:'999999999999991',inputBytes:Buffer.from('{}'),seedPackage:{seedBytes:Buffer.from('{}'),seedReceipt:{},migrations:[]}}));
});
