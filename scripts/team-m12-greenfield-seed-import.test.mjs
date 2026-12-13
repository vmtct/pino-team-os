import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {verifyGreenfieldSeedPackage,createGreenfieldSeedImporter} from './team-m12-greenfield-seed-import.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const receipt=b=>({seedSha256:sha(b),status:'NATIVE_DISPOSABLE_SEED_REOPEN_PASS',sourceMigrations:219,syntheticUsers:3,centers:2,nativeLoginReopen:true,roleAndCenterNegatives:true,providerMutation:false,productionAcceptance:false});
test('reject unverified native seed bytes and non-synthetic payload before migration application',()=>{
 const bytes=Buffer.from('{}');
 for(const r of [{...receipt(bytes),seedSha256:'0'.repeat(64)},{...receipt(bytes),nativeLoginReopen:false},{...receipt(bytes),providerMutation:true},receipt(bytes)])assert.throws(()=>verifyGreenfieldSeedPackage({seedBytes:bytes,seedReceipt:r,migrations:[]}),{name:'AssertionError'});
});
test('invalid seed or non-independent transports cannot instantiate a disposable importer',()=>{
 const plan=JSON.parse(readFileSync(new URL('./fixtures/pap2724-greenfield-topology-draft.json',import.meta.url)));
 const f=async()=>{throw Error('not invoked')};
 const bytes=Buffer.from('{}');
 for(const write of [f,async()=>{}])assert.throws(()=>createGreenfieldSeedImporter({plan,storage:{observe:f,readAuthority:f},seedBytes:bytes,seedReceipt:receipt(bytes),migrations:[],applyExactMigrations:f,queryRead:f,queryWrite:write,assertFence:f,record:f}),{name:'AssertionError'});
});
