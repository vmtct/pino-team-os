
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifyCoreOpenPackage,CORE_OPEN_PACKAGE_PINS as p} from './team-m12-greenfield-core-open-package.mjs';
test('historical Core package pins distinguish source producer, consumer and OPEN execution',()=>{
 assert.equal(p.source,'63eaab0c0c613908047c197d00ff9e6414d5ce5b');
 assert.equal(p.version,'f38cb133-8201-47a3-8de1-3812314a762f');
 assert.equal(new Set([p.producerArchive,p.reviewArchive,p.openArchive]).size,3);
 assert.notEqual(p.producerRun,p.openRun);
});
test('reject forged or substituted archives before decoder or migration processing',()=>{
 let calls=0;
 assert.throws(()=>verifyCoreOpenPackage({archives:{producer:Buffer.from('{}'),review:Buffer.from('{}'),open:Buffer.from('{}')},migrations:[],lockBytes:Buffer.alloc(0),decode(){calls++;throw Error('must not decode');}}),{name:'AssertionError'});
 assert.equal(calls,0);
});
test('require complete exact archive inventory',()=>{assert.throws(()=>verifyCoreOpenPackage({archives:{producer:Buffer.from('{}')},decode(){throw Error('must not decode');}}),{name:'AssertionError'});});
