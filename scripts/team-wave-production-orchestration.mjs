/** PAP-2606: local orchestration for the qualified private rehearsal release.
 * This is not a provider CLI. Only a separately admitted protected caller may
 * supply the live authority, journal, provider and authenticated QA adapters.
 * Never construct evidence from input claims; retain the durable recovery arm.
 */
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {assertPromotionEvidence,assertGuardedProductionPostflight} from './team-wave-receipt-guard.mjs';
import {classifyWaveRecovery,recoverWave} from './team-wave-production-recovery.mjs';
import {makeWaveRestoreIntent} from './team-wave-production-journal.mjs';

export async function executeGuardedTeamWaveRelease({runId,preflight,journal,provider,postflight,recoveryPreflight,attempts=15,wait=()=>delay(1000)}){
 assert.match(runId,/^[1-9][0-9]*$/,'exact protected run ID');
 assert.ok(Number.isInteger(attempts)&&attempts>0&&attempts<=60,'bounded reconciliation');
 for(const f of [preflight,journal?.arm,journal?.readArm,journal?.recordTerminal,journal?.readTerminal,journal?.armRestore,journal?.readRestoreIntent,provider?.read,provider?.promote,provider?.restore,postflight,recoveryPreflight,wait])assert.equal(typeof f,'function','trusted adapter required');
 const initial=await preflight();
 assertPromotionEvidence(initial);
 const a=structuredClone(initial.authorization);
 const marker='PINO_TEAM_WAVE_PRODUCTION:'+a.source+':'+runId+':1:'+a.candidateVersion;
 const recovery={oldDeployment:a.baseline.deployment,oldVersion:a.baseline.version,candidateVersion:a.candidateVersion,marker};
 const arm={schemaVersion:1,runId,attempt:1,authorization:a,...recovery};
 const hold=reason=>({status:'HOLD',reason,runId,marker,productionAcceptance:false});
 const verifyArm=async()=>assert.deepEqual(await journal.readArm(),arm,'durable arm mismatch');
 const classify=async()=>classifyWaveRecovery(recovery,await provider.read());
 // A fresh arm must be created successfully and read back before any traffic write.
 // A failed/ambiguous arm is never a license to replay this run.
 assert.equal((await classify()).action,'NOOP_BASELINE');
 await journal.arm(structuredClone(arm));
 await verifyArm();
 const latest=await preflight();
 assertPromotionEvidence(latest);
 assert.deepEqual(latest.authorization,a,'authorization drift after arm');
 assert.equal((await classify()).action,'NOOP_BASELINE','baseline drift before promotion');
 const terminal=async record=>{
  // A lost journal response can be reconciled by readback, never by replay.
  try{await journal.recordTerminal(structuredClone(record));}catch{}
  try{assert.deepEqual(await journal.readTerminal(),record);return record;}
  catch{return hold('TERMINAL_RECEIPT_UNRESOLVED');}
 };
 let returned;
 try{
  returned=await provider.promote({strategy:'percentage',versions:[{version_id:a.candidateVersion,percentage:100}],annotations:{'workers/message':marker}});
 }catch{/* Response may be lost after the provider accepted the one request. */}
 let owned;
 for(let i=0;i<attempts;i++){
  let state;
  try{state=await classify();}catch{if(i+1<attempts)await wait();continue;}
  if(state.action==='RESTORE'){owned=state.ownedDeployment;break;}
  if(state.action!=='NOOP_BASELINE')return hold('PROMOTION_OWNERSHIP_UNRESOLVED');
  if(i+1<attempts)await wait();
 }
 if(!owned)return hold('PROMOTION_EFFECT_UNRESOLVED');
 if(returned?.id&&returned.id!==owned)return hold('PROMOTION_RESPONSE_DRIFT');
 const recover=async()=>{
  try{
   await verifyArm();
   assert.equal(await recoveryPreflight({authorization:structuredClone(a),arm:structuredClone(arm),ownedDeployment:owned}),true,'recovery admission missing');
   const intent=makeWaveRestoreIntent(arm,owned);
   const before=await classify();
   assert.equal(before.action,'RESTORE');assert.equal(before.ownedDeployment,owned);
   assert.equal(await journal.readRestoreIntent(),null,'restore already armed');
   await journal.armRestore(structuredClone(intent));
   assert.deepEqual(await journal.readRestoreIntent(),intent,'restore intent not durable');
   assert.deepEqual(await classify(),before,'provider drift after restore intent');
   const result=await recoverWave(recovery,{read:()=>provider.read(),restore:body=>provider.restore(body)},{attempts,wait});
   assert.ok(['RESTORED','ALREADY_RESTORED'].includes(result.action),'restoration not proven');
   const live=await classify();
   assert.equal(live.action,'ALREADY_RESTORED','recovery readback not terminal');
   assert.equal(live.deployment,result.deployment,'recovery deployment drift');
   const history=await provider.read();
   assert.deepEqual(classifyWaveRecovery(recovery,history),live);
   assert.equal(history[1].id,intent.ownedDeployment,'restore predecessor drift');
   return terminal({status:'RECOVERED',runId,marker,deployment:live.deployment,productionAcceptance:false});
  }catch{return hold('RECOVERY_UNRESOLVED');}
 };
 let proof;
 try{
  await verifyArm();
  const observed=await postflight({authorization:structuredClone(a),runId,ownedDeployment:owned});
  proof=assertGuardedProductionPostflight({authorization:a,releaseRun:runId,observed});
  assert.equal(proof.deployment,owned,'postflight deployment differs from observed promotion');
  await verifyArm();
  const live=await classify();
  assert.equal(live.action,'RESTORE','postflight provider ancestry drift');
  assert.equal(live.ownedDeployment,owned,'postflight live deployment drift');
 }catch{return recover();}
 return terminal({status:'GUARDED_PRODUCTION_POSTFLIGHT_PASS',runId,marker,deployment:proof.deployment,version:proof.version,productionAcceptance:true});
}

/** Bind the existing release state machine to live issue admission and the
 * durable protected journal. All provider/proof/QA adapters must still be
 * independently admitted; this module does not establish credential custody. */
export async function executeProtectedJournaledTeamWaveRelease({runId,event,githubIO,preflight,provider,postflight,recoveryPreflight,attempts,wait}){
 for(const f of [githubIO?.loadActive,preflight,postflight,recoveryPreflight])assert.equal(typeof f,'function','protected operator adapter required');
 const active=await githubIO.loadActive(runId,{event});
 const admitted=structuredClone(active.admission);
 const refresh=async()=>{const live=await active.refresh();assert.deepEqual(live,admitted,'live exact release authority drift');return structuredClone(live.authorization);};
 return executeGuardedTeamWaveRelease({runId,journal:active.journal,provider,attempts,wait,
  preflight:async()=>{
   const a=await refresh();
   const evidence=await preflight({authorization:a,runId});
   assert.deepEqual(evidence.authorization,admitted.authorization,'preflight authority is not the admitted issue');
   await refresh();
   return evidence;
  },
  postflight:async args=>{
   assert.deepEqual(args.authorization,admitted.authorization);
   await refresh();
   const observed=await postflight(args);
   await refresh();
   return observed;
  },
  recoveryPreflight:async args=>{
   // The immutable arm and provider ancestry, not the mutable issue, govern
   // recovery. Do not require a still-open release issue to restore safely.
   assert.deepEqual(args.authorization,admitted.authorization);
   return recoveryPreflight(args);
  }
 });
}
