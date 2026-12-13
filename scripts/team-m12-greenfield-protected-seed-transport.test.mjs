import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createProtectedGreenfieldSeedTransport} from './team-m12-greenfield-protected-seed-transport.mjs';
test('non-exact seed and missing native protected inputs reject before any transport',()=>{
 const plan=JSON.parse(readFileSync(new URL('./fixtures/pap2724-greenfield-topology-draft.json',import.meta.url)));
 const bytes=Buffer.from('{}');let calls=0;
 const f=()=>{calls++;throw Error('unexpected transport');};
 assert.throws(()=>createProtectedGreenfieldSeedTransport({plan,seedBytes:bytes,seedReceipt:{seedSha256:createHash('sha256').update(bytes).digest('hex')},migrations:[],fetchImpl:f,spawn:f}),{name:'AssertionError'});
 assert.equal(calls,0);
});
