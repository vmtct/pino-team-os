/** PAP-2606. Run-owned Team wave recovery, using the canonical protected caller.
 * A lost response is reconciled by exact ancestry; never blindly replay a write.
 */
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const markerPattern=/^PINO_TEAM_WAVE_PRODUCTION:([0-9a-f]{40}):([1-9][0-9]*):1:([0-9a-f-]{36})$/;
const account='952c3c8a236f8e4cbcf6ee10b86ad70c',worker='pino-team-os';
function valid(a){
 for(const k of ['oldDeployment','oldVersion','candidateVersion'])assert.match(a[k],uuid,k);
 assert.notEqual(a.oldVersion,a.candidateVersion);
 const m=markerPattern.exec(a.marker);
 assert.ok(m&&m[3]===a.candidateVersion,'invalid run-owned promotion marker');
 return 'PINO_TEAM_WAVE_RECOVERY:'+m[1]+':'+m[2]+':1:'+a.candidateVersion;
}
const is100=(d,v)=>!!d&&Array.isArray(d.versions)&&d.versions.length===1&&d.versions[0].version_id===v&&d.versions[0].percentage===100;
const msg=d=>d?.annotations?.['workers/message'];
const old=(d,a)=>d?.id===a.oldDeployment&&is100(d,a.oldVersion);
const candidate=(d,p,a)=>uuid.test(d?.id??'')&&d.id!==a.oldDeployment&&is100(d,a.candidateVersion)&&msg(d)===a.marker&&old(p,a);
export function classifyWaveRecovery(a,deployments){
 const restoreMarker=valid(a);
 assert.ok(Array.isArray(deployments),'provider deployment history');
 const [d,p,pp]=deployments;
 if(old(d,a))return {action:'NOOP_BASELINE'};
 if(candidate(d,p,a))return {action:'RESTORE',ownedDeployment:d.id,restoreMarker};
 if(uuid.test(d?.id??'')&&d.id!==p?.id&&d.id!==a.oldDeployment&&is100(d,a.oldVersion)&&msg(d)===restoreMarker&&candidate(p,pp,a))return {action:'ALREADY_RESTORED',deployment:d.id};
 return {action:'REFUSE_OWNERSHIP'};
}
export async function recoverWave(a,provider,{attempts=15,wait=()=>delay(1000)}={}){
 const first=classifyWaveRecovery(a,await provider.read());
 if(first.action==='NOOP_BASELINE'||first.action==='ALREADY_RESTORED')return first;
 assert.equal(first.action,'RESTORE','foreign or ambiguous current deployment');
 // Canonical caller holds the shared recovery lease; re-read immediately before writing.
 assert.deepEqual(classifyWaveRecovery(a,await provider.read()),first,'deployment drift before restoration');
 let receipt;
 try{receipt=await provider.restore({strategy:'percentage',versions:[{version_id:a.oldVersion,percentage:100}],annotations:{'workers/message':first.restoreMarker}});}
 catch{/* The response may have been lost after acceptance. Do not replay. */}
 for(let i=0;i<attempts;i++){
  let history;
  try{history=await provider.read();}catch{if(i+1<attempts)await wait();continue;}
  const now=classifyWaveRecovery(a,history);
  if(now.action==='ALREADY_RESTORED'){
   assert.equal(history[1].id,first.ownedDeployment,'restored predecessor drift');
   if(receipt?.id)assert.equal(now.deployment,receipt.id,'restoration response identity drift');
   return {action:'RESTORED',deployment:now.deployment,previous:first.ownedDeployment};
  }
  assert.equal(now.action,'RESTORE','foreign deployment after recovery request');
  assert.equal(now.ownedDeployment,first.ownedDeployment,'recovery ownership drift');
  if(i+1<attempts)await wait();
 }
 throw Error('Recovery response unresolved; do not retry automatically');
}
export function createWaveRecoveryProvider({accountId,token,fetchImpl=fetch}){
 assert.equal(accountId,account);
 assert.ok(typeof token==='string'&&token.length>0,'provider credential unavailable');
 const url='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/'+worker+'/deployments';
 async function request(method,body){
  const res=await fetchImpl(url,{method,redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
  assert.ok(res.ok,'Cloudflare recovery request failed');
  const j=await res.json();assert.equal(j.success,true);return j.result;
 }
 return {read:async()=>{const r=await request('GET');assert.ok(Array.isArray(r.deployments));return r.deployments;},restore:body=>request('POST',body)};
}
async function main(){
 assert.equal(process.env.GITHUB_REPOSITORY,'vmtct/pino-team-os');
 assert.ok(['issues','workflow_run'].includes(process.env.GITHUB_EVENT_NAME));
 assert.equal(process.env.CF_ACCOUNT_ID,account);
 assert.ok(process.env.CF_API_TOKEN);
 const [name,oldDeployment,oldVersion,candidateVersion,marker]=process.argv.slice(2);
 assert.equal(name,worker);
 const a={oldDeployment,oldVersion,candidateVersion,marker};valid(a);
 const result=await recoverWave(a,createWaveRecoveryProvider({accountId:process.env.CF_ACCOUNT_ID,token:process.env.CF_API_TOKEN}));
 console.log(result.action);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{await main();}catch{console.error('REFUSE_UNRESOLVED_WAVE_RECOVERY: exact recovery could not be proven; inspect provider and durable marker');process.exitCode=2;}
}
