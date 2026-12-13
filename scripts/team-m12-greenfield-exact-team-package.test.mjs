
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {reopenM12ExactTeamPackage,decodeExactM12TeamZip} from './team-m12-greenfield-exact-team-package.mjs';
const inputBytes=readFileSync(new URL('./fixtures/pap2724-greenfield-input-draft.json',import.meta.url));
test('unknown archive or source metadata fails before zip decode',()=>{
 let calls=0;assert.throws(()=>reopenM12ExactTeamPackage({inputBytes,run:{},artifact:{},commit:{},archive:Buffer.from('not the sealed package'),decode:()=>{calls++;throw Error('not reached')}}));assert.equal(calls,0);
});
test('zip decoder rejects nonexact inventory before subprocess',()=>{let calls=0;assert.throws(()=>decodeExactM12TeamZip(Buffer.from('bad'),['manifest.json'],{spawn:()=>{calls++;throw Error('not reached')}}));assert.equal(calls,0);});
