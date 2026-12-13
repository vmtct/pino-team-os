import assert from 'node:assert/strict';
import test from 'node:test';
import {classifyWaveRecovery,recoverWave} from './team-wave-production-recovery.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const a={oldDeployment:id(1),oldVersion:id(2),candidateVersion:id(3),marker:'PINO_TEAM_WAVE_PRODUCTION:'+'a'.repeat(40)+':17:1:'+id(3)};
const d=(n,v,m)=>({id:id(n),versions:[{version_id:v,percentage:100}],annotations:{'workers/message':m}});
const base=d(1,a.oldVersion,'baseline'),owned=d(4,a.candidateVersion,a.marker);
const restored=d(5,a.oldVersion,a.marker.replace('PRODUCTION','RECOVERY'));
test('exact baseline is no-op',()=>assert.equal(classifyWaveRecovery(a,[base]).action,'NOOP_BASELINE'));
test('own marked promotion is restorable',()=>assert.equal(classifyWaveRecovery(a,[owned,base]).action,'RESTORE'));
test('already restored with exact ancestry is idempotent',()=>assert.equal(classifyWaveRecovery(a,[restored,owned,base]).action,'ALREADY_RESTORED'));
for(const [name,history] of [
 ['foreign marker',[d(4,a.candidateVersion,'foreign'),base]],
 ['wrong predecessor',[owned,d(6,a.oldVersion,'other')]],
 ['same old version but unrelated deployment',[d(6,a.oldVersion,'other'),owned,base]],
 ['restore marker without ancestry',[restored,base]],
 ['non-singleton traffic',[{...owned,versions:[...owned.versions,{version_id:a.oldVersion,percentage:0}]},base]]
])test('refuse '+name,()=>assert.equal(classifyWaveRecovery(a,history).action,'REFUSE_OWNERSHIP'));
test('one write and exact readback',async()=>{
 let writes=0,history=[owned,base];
 const r=await recoverWave(a,{read:async()=>history,restore:async body=>{writes++;assert.deepEqual(body,{strategy:'percentage',versions:restored.versions,annotations:restored.annotations});history=[restored,owned,base];return {id:restored.id};}});
 assert.equal(writes,1);assert.equal(r.action,'RESTORED');assert.equal(r.deployment,restored.id);
});
test('lost response reconciles without second write',async()=>{
 let writes=0,history=[owned,base];
 const r=await recoverWave(a,{read:async()=>history,restore:async()=>{writes++;history=[restored,owned,base];throw Error('lost response');}});
 assert.equal(r.action,'RESTORED');assert.equal(writes,1);
});
test('unknown response never repeats mutation',async()=>{
 let writes=0;
 await assert.rejects(recoverWave(a,{read:async()=>[owned,base],restore:async()=>{writes++;throw Error('unknown');}},{attempts:3,wait:async()=>{}}),/unresolved/);
 assert.equal(writes,1);
});
test('concurrent drift before write refuses',async()=>{
 let reads=0,writes=0;
 await assert.rejects(recoverWave(a,{read:async()=>++reads===1?[owned,base]:[d(9,id(10),'foreign'),owned,base],restore:async()=>{writes++;}}),/drift/);
 assert.equal(writes,0);
});
test('unrelated deployment after write refuses',async()=>{
 let history=[owned,base],writes=0;
 await assert.rejects(recoverWave(a,{read:async()=>history,restore:async()=>{writes++;history=[d(9,id(10),'foreign'),owned,base];}},{attempts:3,wait:async()=>{}}),/foreign/);
 assert.equal(writes,1);
});
test('mismatched returned restoration identity refuses',async()=>{
 let history=[owned,base];
 await assert.rejects(recoverWave(a,{read:async()=>history,restore:async()=>{history=[restored,owned,base];return {id:id(8)};}}),/identity drift/);
});