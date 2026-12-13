
/** PAP-2724 composition of the Greenfield private cohort operator.
 * Source-only until a native workflow supplies separately admitted inputs
 * and exclusivity. No CLI entrypoint, credential issuance or production
 * promotion. This slice can observe native smoke, not certify domain parity.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,lstatSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {credentialPolicyDraft,credentialPolicySha256} from './team-m12-greenfield-credential-admission.mjs';
import {verifyCoreOpenPackage} from './team-m12-greenfield-core-open-package.mjs';
import {reopenM12ExactTeamPackage} from './team-m12-greenfield-exact-team-package.mjs';
import {verifyGreenfieldSeedPackage} from './team-m12-greenfield-seed-import.mjs';
import {materializeM12RunTopology} from './team-m12-greenfield-run-topology.mjs';
import {createM12NativeAdmissionReader} from './team-m12-greenfield-native-admission.mjs';
import {createM12NativeDurableJournal} from './team-m12-greenfield-durable-journal.mjs';
import {createM12ProviderReadFence,createM12AccountPolicyReader} from './team-m12-greenfield-provider-read-fence.mjs';
import {createProtectedGreenfieldStorageWiring} from './team-m12-greenfield-protected-storage-wiring.mjs';
import {createProtectedGreenfieldSeedTransport} from './team-m12-greenfield-protected-seed-transport.mjs';
import {createProtectedGreenfieldWorkerProvider} from './team-m12-greenfield-protected-worker-provider.mjs';
import {createM12FixtureRevoker,runProtectedGreenfieldCaller} from './team-m12-greenfield-protected-caller.mjs';
import {coordinateGreenfieldPrivateCohort} from './team-m12-greenfield-cohort-coordinator.mjs';
const h=x=>createHash('sha256').update(x).digest('hex'),hash=x=>h(JSON.stringify(x));
const draft=credentialPolicyDraft();
const creates=new Set(['CREATE','PREFLIGHT','COHORT_PREFLIGHT','COHORT_ALL_SEVEN_ABSENT','STORAGE_CREATE','DISPOSABLE_D1_SEED','WORKER_PREFLIGHT','WORKER_CREATE','PRIVATE_NATIVE_CHECKS','SEED_TRANSPORT_CREATE','D1_SEED_CREATE','FIXTURE_REVOCATION_CREATE','CALLER_PROXY_OPEN']);
const cleanup=new Set(['CLEANUP','DELETE','WORKER_CLEANUP','WORKER_DELETE','COHORT_WORKERS_ABSENT','STORAGE_CLEANUP','SEED_TRANSPORT_CLEANUP','D1_SEED_CLEANUP','FIXTURE_REVOCATION_CLEANUP']);
const reads=new Set(['READ','CREATE_READBACK','COHORT_FINAL_ABSENCE','WORKER_QUALIFIED_READBACK','WORKER_CLIENT_PERIMETER','SEED_TRANSPORT_READ','D1_SEED_READ','FIXTURE_REVOCATION_READ','CALLER_PROXY_TERMINAL']);
export function classifyM12FencePurpose(purpose){
 if(creates.has(purpose))return 'CREATE';
 if(cleanup.has(purpose))return 'CLEANUP';
 if(reads.has(purpose))return 'READ';
 throw Error('M12_UNKNOWN_NATIVE_FENCE_PURPOSE');
}
export function prepareM12PrivateOperator({runId,inputBytes,teamPackage,coreArchives,coreLockBytes,seedPackage,decodeTeam,decodeCore}){
 const bytes=Buffer.from(inputBytes);
 const seedBytes=Buffer.from(seedPackage.seedBytes),seedReceipt=structuredClone(seedPackage.seedReceipt),migrations=seedPackage.migrations.map(x=>({name:x.name,bytes:Buffer.from(x.bytes)}));
 const verifiedSeed=verifyGreenfieldSeedPackage({seedBytes,seedReceipt,migrations});
 const core=verifyCoreOpenPackage({archives:coreArchives,migrations,lockBytes:coreLockBytes,...(decodeCore?{decode:decodeCore}:{})});
 const team=reopenM12ExactTeamPackage({...teamPackage,inputBytes:bytes,...(decodeTeam?{decode:decodeTeam}:{})});
 const prepared=materializeM12RunTopology({runId,seedBytes,seedReceipt,migrations});
 const plan=prepared.plan,planHash=prepared.planSha256;
 const publicProof={kind:'M12_PREPARED_PRIVATE_OPERATOR_SOURCE',runId,planSha256:planHash,seedSha256:verifiedSeed.seedSha256,teamArchiveSha256:team.proof.archiveSha256,coreModuleSha256:core.proof.bundleSha256,exactAssets:297,exactMigrations:219,nativePlanAdmission:'REQUIRED',eligibleActionSafety:'NOT_RUN',hostedAuthorized:false,releaseAuthorized:false};
 let attempted=false;
 const execute=async({env,event,issue,run,planApprovalId,checkout,assertExclusiveNativeExecution,workRoot,fetchImpl=fetch,spawn,platformProxy})=>{
  assert.equal(attempted,false,'one protected operator attempt only');
  for(const f of [checkout,assertExclusiveNativeExecution,fetchImpl,seedPackage.secretFor])assert.equal(typeof f,'function');
  const secret=seedPackage.coreSecrets;assert.ok(secret&&Object.keys(secret).sort().join(',')==='PINO_BOOTSTRAP_FOUNDER_PASSWORD,STAFF_PASSWORD_PEPPER,STAFF_REGISTRATION_PII_KEY');
  const policyToken=env.PINO_M12_ACCOUNT_POLICY_READER_TOKEN;assert.ok(typeof policyToken==='string'&&policyToken.length>=24&&!/\s/.test(policyToken));
  const tokens=Object.values(draft.lanes).map(x=>env[x.secret]);assert.ok(tokens.every(x=>typeof x==='string'&&x.length>=24&&!/\s/.test(x)));assert.equal(new Set([...tokens,policyToken]).size,4);
  assert.equal(issue.number,event.issue.number);assert.equal(issue.body,event.issue.body);assert.equal(String(run.id),runId);assert.equal(run.head_sha,env.GITHUB_SHA);
  assert.equal(hash(plan),planHash);assert.equal(h(seedBytes),verifiedSeed.seedSha256);
  const readAdmission=createM12NativeAdmissionReader({env,event,plan,seedSha256:verifiedSeed.seedSha256,planApprovalId,checkout,fetchImpl});
  const first=await readAdmission('CREATE');assert.equal(first.planHash,planHash);
  const provider=createM12ProviderReadFence({plan,inputBytes:bytes,env,fetchImpl});
  const policyReader=createM12AccountPolicyReader({token:policyToken,fetchImpl});
  // A supplied native execution fence must prove the specific current
  // run and shared native concurrency, not just return a Boolean or a
  // local simulation. The workflow binding is intentionally not part of
  // this source slice and must be qualified separately before dispatch.
  const assertFence=async({purpose,runId:id,planHash:ph,policySha256,key})=>{
   assert.equal(id,runId);assert.equal(ph,planHash);if(policySha256!==undefined)assert.equal(policySha256,credentialPolicySha256);
   if(key!==undefined)assert.ok(Object.hasOwn(plan.resourceNames,key));
   const lane=classifyM12FencePurpose(purpose),a=await readAdmission(lane);assert.equal(a.approvalReceiptSha256,first.approvalReceiptSha256);
   const f=await assertExclusiveNativeExecution({runId,planHash,purpose,lane});
   assert.equal(f.kind,'M12_NATIVE_EXCLUSIVE_EXECUTION_READBACK');assert.equal(f.runId,runId);assert.equal(f.planHash,planHash);assert.equal(f.workflowHead,env.GITHUB_SHA);assert.equal(f.nativeConcurrencyGroup,'pino-team-production');assert.equal(f.competingWriters,0);assert.equal(f.unresolvedPriorLifecycle,false);assert.equal(f.synthetic,false);assert.equal(f.releaseAuthorized,false);
   if(purpose==='COHORT_ALL_SEVEN_ABSENT')await provider.assertWorkersAbsent({allPrivate:true});
   if(['COHORT_WORKERS_ABSENT','COHORT_FINAL_ABSENCE'].includes(purpose))await provider.assertWorkersAbsent();
  };
  const bodySha256=h(event.issue.body),journal=createM12NativeDurableJournal({plan,issue,run,bodySha256,env,readAdmission,fetchImpl});
  assert.equal((await journal.readState()).count,0,'prior lifecycle journal must be reconciled, not replayed');
  const record=journal.record;
  const storage=createProtectedGreenfieldStorageWiring({plan,env,readNativeAdmission:readAdmission,readAccountPolicyDetails:policyReader,assertNativeFence:assertFence,assertNoReferences:provider.assertNoReferences,record,fetchImpl});
  const root=resolve(workRoot),st=lstatSync(root);assert.ok(st.isDirectory()&&!st.isSymbolicLink());
  const dir=join(root,'pap2724-m12-'+runId);mkdirSync(dir);const seedRoot=join(dir,'seed'),workerRoot=join(dir,'workers'),clientRoot=join(dir,'client');for(const x of [seedRoot,workerRoot,clientRoot])mkdirSync(x);
  attempted=true;
  const importExactSeed=createProtectedGreenfieldSeedTransport({plan,storage,seedBytes,seedReceipt,migrations,env,workRoot:seedRoot,assertFence,record,fetchImpl,...(spawn?{spawn}:{})});
  const createWorkerProvider=async({storageReceipts,seed})=>{
   const c=seed.cohort;
   return createProtectedGreenfieldWorkerProvider({layoutInputs:{plan,inputBytes:bytes,coreWorker:core.worker,coreSourceMap:core.sourceMap,teamWorker:team.teamWorker,teamConfigBytes:team.teamConfigBytes,assetInventory:team.assetInventory,storageReceipts,identities:c.identities,centerId:c.centerId,foreignCenterId:c.foreignCenterId},storage,env,workRoot:workerRoot,assertFence,assertNoReferences:provider.assertNoReferences,record,coreSecrets:secret,readAsset:team.readAsset,fetchImpl,...(spawn?{spawn}:{})});
  };
  const runPrivateChecks=async({worker,seed,storageReceipts})=>{
   const database=storageReceipts.d1;
   const revokeFixtureRole=createM12FixtureRevoker({plan,seed,database,inputBytes:bytes,storage,env,assertFence,record,fetchImpl});
   return runProtectedGreenfieldCaller({plan,seed,database,inputBytes:bytes,worker,storage,env,workRoot:clientRoot,assertFence,record,secretFor:seedPackage.secretFor,revokeFixtureRole,...(platformProxy?{platformProxy}:{})});
  };
  // Current caller intentionally returns eligibleActionSafety NOT_RUN.
  // The coordinator cleans exact owned resources, retains a HOLD, and
  // cannot emit production/release acceptance.
  const result=await coordinateGreenfieldPrivateCohort({plan,storage,createWorkerProvider,assertFence,readServingBaseline:provider.readServingBaseline,importExactSeed,runPrivateChecks,record});
  assert.equal(result.releaseAuthorized,false);assert.equal(result.productionAcceptance,false);assert.equal(result.providerAcceptance,false);
  return {...result,sourcePreparation:publicProof,eligibleActionSafety:'NOT_RUN',releaseAuthorized:false};
 };
 return {proof:structuredClone(publicProof),execute};
}
