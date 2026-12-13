/** PAP-2606: independent recovery of the exact run-owned wave. No promotion
 * path exists here. Live GitHub/provider adapters are supplied by trusted CI. */
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {createWaveReleaseJournal,assertWaveRunIdentity,makeWaveRestoreIntent} from './team-wave-production-journal.mjs';
import {classifyWaveRecovery,recoverWave} from './team-wave-production-recovery.mjs';
export async function reconcileWaveWatchdog({run,issue,readComments,writeComment,provider,recoveryPreflight,attempts=15,wait=()=>delay(1000)}){
 assertWaveRunIdentity({run,issue});assert.equal(run.status,'completed');
 assert.ok(Number.isInteger(attempts)&&attempts>0&&attempts<=60);
 for(const f of [provider?.read,provider?.restore,recoveryPreflight,wait])assert.equal(typeof f,'function');
 const journal=createWaveReleaseJournal({run,issue,readComments,writeComment,recovery:true});
 const {arm,intent,terminal}=await journal.readState();
 if(!arm)return {status:run.conclusion==='success'?'HOLD':'NO_ARM',productionAcceptance:false};
 const hold=reason=>({status:'HOLD',reason,productionAcceptance:false});
 const classify=async()=>classifyWaveRecovery(arm,await provider.read());
 let current;
 try{current=await classify();}catch{return hold('PROVIDER_READ_UNRESOLVED');}
 if(terminal){
  if(terminal.status==='GUARDED_PRODUCTION_POSTFLIGHT_PASS'){
   if(current.action==='RESTORE'&&current.ownedDeployment===terminal.deployment)return {status:'TERMINAL_PASS_CONFIRMED',productionAcceptance:true};
  }else if(current.action==='ALREADY_RESTORED'&&current.deployment===terminal.deployment){
   const history=await provider.read();
   if(intent&&history[1]?.id===intent.ownedDeployment&&classifyWaveRecovery(arm,history).deployment===terminal.deployment)return {status:'TERMINAL_RECOVERY_CONFIRMED',productionAcceptance:false};
  }
  return hold('TERMINAL_PROVIDER_DRIFT');
 }
 // Baseline observed after an armed write is not proof that an uncertain request
 // can never complete; do not issue another write or certify a clean terminal.
 if(!['RESTORE','ALREADY_RESTORED'].includes(current.action))return hold('ARMED_EFFECT_UNRESOLVED');
 try{
  assert.deepEqual(await journal.readArm(),arm,'arm drift');
  assert.equal(await journal.readTerminal(),null,'concurrent terminal receipt');
  let restoreIntent=intent;
  if(current.action==='RESTORE'){
   if(restoreIntent)return hold('RESTORE_EFFECT_UNRESOLVED');
   assert.equal(await recoveryPreflight({arm:structuredClone(arm),ownedDeployment:current.ownedDeployment}),true,'recovery admission missing');
   assert.deepEqual(await classify(),current,'provider ownership drift');
   restoreIntent=makeWaveRestoreIntent(arm,current.ownedDeployment);
   assert.equal(await journal.readRestoreIntent(),null,'restore concurrently armed');
   await journal.armRestore(restoreIntent);
   assert.deepEqual(await journal.readRestoreIntent(),restoreIntent,'restore intent not durable');
   assert.deepEqual(await classify(),current,'provider drift after restore intent');
   const result=await recoverWave(arm,{read:()=>provider.read(),restore:body=>provider.restore(body)},{attempts,wait});
   assert.ok(['RESTORED','ALREADY_RESTORED'].includes(result.action));
   current=await classify();
   assert.equal(current.action,'ALREADY_RESTORED');assert.equal(current.deployment,result.deployment);
  }else{
   assert.deepEqual(await classify(),current,'restored state drift');
  }
  assert.ok(restoreIntent,'restored provider state without durable restore intent');
  const history=await provider.read();
  assert.deepEqual(classifyWaveRecovery(arm,history),current);
  assert.equal(history[1].id,restoreIntent.ownedDeployment,'restore predecessor drift');
  const record={status:'RECOVERED',runId:arm.runId,marker:arm.marker,deployment:current.deployment,productionAcceptance:false};
  try{await journal.recordTerminal(record);}catch{/* uncertain response; never replay */}
  assert.deepEqual(await journal.readTerminal(),record,'terminal receipt unresolved');
  return record;
 }catch{return hold('RECOVERY_OR_RECEIPT_UNRESOLVED');}
}
