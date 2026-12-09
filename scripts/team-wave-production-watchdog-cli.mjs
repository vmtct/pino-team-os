/** PAP-2606. Protected runner entrypoint; recovery only, never promotion. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createRunnerGithubIO} from './team-wave-production-trusted-io.mjs';
import {createWaveRecoveryProvider} from './team-wave-production-recovery.mjs';
import {reconcileWaveWatchdog} from './team-wave-production-watchdog.mjs';
try{
 const mode=process.argv[2],io=createRunnerGithubIO();
 if(mode==='audit'){
  console.log((await io.audit()).status);
 }else{
  assert.equal(mode,'watchdog');
  assert.equal(process.env.GITHUB_EVENT_NAME,'workflow_run');
  assert.ok(process.env.GITHUB_EVENT_PATH);
  const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
  const runId=String(event.workflow_run?.id);
  const loaded=await io.load(runId,{event});
  const provider=createWaveRecoveryProvider({accountId:process.env.CF_ACCOUNT_ID,token:process.env.CF_API_TOKEN});
  const result=await reconcileWaveWatchdog({...loaded,provider,recoveryPreflight:async()=>{
   const core=spawnSync('bash',['scripts/assert-no-core-verification-in-flight.sh'],{encoding:'utf8',timeout:180000});
   if(core.status!==0)return false;
   const latest=await io.load(runId,{event});
   return latest.run.head_sha===loaded.run.head_sha&&latest.run.run_attempt===1;
  }});
  console.log(result.status);
  if(result.status==='HOLD')process.exitCode=2;
 }
}catch{console.error('TEAM_WAVE_RECOVERY_HOLD: trusted journal, run, or provider state unresolved');process.exitCode=2;}
