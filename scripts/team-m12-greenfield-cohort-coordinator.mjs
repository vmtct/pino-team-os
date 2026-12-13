
/** PAP-2724: sequence the admitted private cohort only. The protected native
 * runner supplies real provider observations, seed import and private caller.
 * No CLI, credential issuance, provider bypass or serving mutation.
 * Native smoke alone is deliberately not complete MVP/release acceptance. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {exactResources} from './team-m12-greenfield-lifecycle-simulation.mjs';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const storageOrder=['d1','media','staffDocs','memberMedia'],workerOrder=['core','team','caller'];
const sha=/^[a-f0-9]{64}$/;
export async function coordinateGreenfieldPrivateCohort({plan,storage,createWorkerProvider,assertFence,readServingBaseline,importExactSeed,runPrivateChecks,record}){
 exactResources(plan);const planHash=digest(plan);
 for(const fn of [storage?.readAuthority,storage?.preflight,storage?.createOne,storage?.observe,storage?.removeOne,createWorkerProvider,assertFence,readServingBaseline,importExactSeed,runPrivateChecks,record])assert.equal(typeof fn,'function');
 const receipts={},states=Object.fromEntries([...storageOrder,...workerOrder].map(k=>[k,'UNARMED']));
 const events=[];let worker=null,baseline=null,armed=false,failed=null,checks=null,sequence=0,finalAbsence=false,perimeterUnchanged=false;
 const mark=async(stage,extra={})=>{const row={kind:'M12_PRIVATE_COHORT_COORDINATOR_JOURNAL',sequence:++sequence,stage,runId:plan.runId,planHash,...extra,releaseAuthorized:false};await record(row);events.push(stage);};
 const checkFence=purpose=>assertFence({purpose,runId:plan.runId,planHash});
 const readBaseline=async()=>{const b=await readServingBaseline();assert.equal(b.kind,'M12_INDEPENDENT_SERVING_BASELINE');assert.match(b.perimeterSha256,sha);assert.equal(b.coreVersion,plan.pins.coreVersion);assert.equal(b.productionMutation,false);return b.perimeterSha256;};
 const fresh=async()=>{assert.ok(baseline);assert.equal(await readBaseline(),baseline,'serving perimeter drift');};
 const cleanupFailures=[];
 try{
  await storage.readAuthority('CREATE');await storage.readAuthority('CLEANUP');await checkFence('COHORT_PREFLIGHT');
  baseline=await readBaseline();
  const pre=await storage.preflight();assert.equal(pre.kind,'M12_STORAGE_PREFLIGHT_OBSERVATION');assert.equal(pre.runId,plan.runId);assert.equal(pre.rows.length,4);assert.ok(pre.rows.every(r=>r.kind==='ABSENT'));
  // The protected native fence must establish absence of all seven resource
  // names before arming any mutation, including before storage provisioning.
  await checkFence('COHORT_ALL_SEVEN_ABSENT');await fresh();
  await mark('COHORT_ARMED',{perimeterSha256:baseline});armed=true;
  for(const key of storageOrder){
   await checkFence('STORAGE_CREATE');await fresh();states[key]='ARMED';
   receipts[key]=await storage.createOne(key);assert.equal(receipts[key].kind,'OWNED');assert.equal(receipts[key].name,plan.resourceNames[key]);states[key]='OWNED';
  }
  await checkFence('DISPOSABLE_D1_SEED');await fresh();
  const seed=await importExactSeed({database:receipts.d1,planHash,runId:plan.runId});
  assert.equal(seed.kind,'M12_EXACT_SYNTHETIC_SEED_READBACK');assert.equal(seed.databaseId,receipts.d1.providerKey);
  assert.equal(seed.syntheticOnly,true);assert.equal(seed.migrations,219);assert.equal(seed.identities,3);assert.equal(seed.centers,2);
  assert.equal(seed.exactReadback,true);assert.equal(seed.liveData,false);assert.match(seed.seedSha256,sha);
  await mark('SYNTHETIC_SEED_VERIFIED',{seedSha256:seed.seedSha256,migrations:219});
  worker=await createWorkerProvider({storageReceipts:structuredClone(receipts),seed});
  for(const fn of [worker?.preflight,worker?.deployOne,worker?.removeOne,worker?.finalAbsence,worker?.observe,worker?.ownedKeys])assert.equal(typeof fn,'function');
  await fresh();await worker.preflight();
  for(const key of workerOrder){
   await checkFence('WORKER_CREATE');await fresh();states[key]='ARMED';
   const w=await worker.deployOne(key);assert.equal(w.name,plan.resourceNames[key]);states[key]='OWNED';
  }
  await checkFence('PRIVATE_NATIVE_CHECKS');await fresh();
  checks=await runPrivateChecks({worker,seed,storageReceipts:structuredClone(receipts)});
  assert.equal(checks.kind,'M12_PRIVATE_NATIVE_AND_ASSET_CHECKS');assert.equal(checks.nativeRoles,3);
  assert.equal(checks.nativeChecks,35);assert.equal(checks.assets,297);assert.ok(['PASS','NOT_RUN'].includes(checks.eligibleActionSafety));
  assert.equal(checks.syntheticOnly,true);assert.equal(checks.productionMutation,false);assert.equal(checks.releaseAuthorized,false);
  await fresh();await mark('PRIVATE_CHECKS_OBSERVED',{nativeChecks:35,assets:297,eligibleActionSafety:checks.eligibleActionSafety});if(checks.eligibleActionSafety!=='PASS')failed='ELIGIBLE_ACTION_SAFETY_NOT_QUALIFIED';
 }catch{failed='COHORT_STAGE_FAILED';}
 // Even after a failed create or native check, use only exact observed
 // ownership. No name-only cleanup, no retry and no storage deletion while
 // any private Worker is present or its outcome is unknown.
 if(armed){
  if(worker){
   for(const k of [...workerOrder].reverse()){
    try{
     const w=await worker.observe(k);
     if(w===null){states[k]='ABSENT';continue;}
     if(!worker.ownedKeys().includes(k)){states[k]='UNPROVEN';cleanupFailures.push(k);continue;}
     await checkFence('WORKER_CLEANUP');const r=await worker.removeOne(k);assert.equal(r.kind,'ABSENT');states[k]='REMOVED';
    }catch{states[k]='UNKNOWN';cleanupFailures.push(k);}
   }
  }else if(workerOrder.some(k=>states[k]!=='UNARMED'))cleanupFailures.push('WORKER_FACTORY');
  const workersAbsent=workerOrder.every(k=>['UNARMED','ABSENT','REMOVED'].includes(states[k]));
  if(workersAbsent){
   try{await checkFence('COHORT_WORKERS_ABSENT');}catch{cleanupFailures.push('WORKER_ABSENCE_FENCE');}
   if(!cleanupFailures.length)for(const k of [...storageOrder].reverse()){
    try{
     const r=await storage.observe(k);
     if(r.kind==='ABSENT'){states[k]='ABSENT';continue;}
     if(!receipts[k]||r.kind!=='OWNED'||r.creationFingerprint!==receipts[k].creationFingerprint){states[k]='UNPROVEN';cleanupFailures.push(k);continue;}
     await checkFence('STORAGE_CLEANUP');const out=await storage.removeOne(k,receipts[k]);assert.equal(out.kind,'ABSENT');states[k]='REMOVED';
    }catch{states[k]='UNKNOWN';cleanupFailures.push(k);}
   }
  }else cleanupFailures.push('STORAGE_DEPENDENCY_UNRESOLVED');
  try{
   await storage.readAuthority('READ');await checkFence('COHORT_FINAL_ABSENCE');
   if(worker)assert.equal((await worker.finalAbsence()).privateWorkersAbsent,true);
   for(const k of storageOrder)assert.equal((await storage.observe(k)).kind,'ABSENT');
   assert.equal(cleanupFailures.length,0);finalAbsence=true;
  }catch{finalAbsence=false;}
  try{await fresh();perimeterUnchanged=true;}catch{perimeterUnchanged=false;}
 }
 const observedComplete=!failed&&armed&&finalAbsence&&perimeterUnchanged&&checks!==null;
 const result={kind:'M12_PRIVATE_COHORT_COORDINATOR_RESULT',runId:plan.runId,outcome:observedComplete?'NATIVE_OBSERVATIONS_COMPLETE':'HOLD',failed,states,cleanupFailures,finalAbsence,perimeterUnchanged,providerAcceptance:false,productionAcceptance:false,releaseAuthorized:false};
 // This coordinator does not attest the injected provider evidence; only
 // the separately admitted native workflow may qualify the hosted receipt.
 try{await mark('COHORT_TERMINAL',{outcome:result.outcome,finalAbsence,perimeterUnchanged});}
 catch{result.outcome='HOLD';result.failed='TERMINAL_JOURNAL_FAILED';}
 return result;
}
