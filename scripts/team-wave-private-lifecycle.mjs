/** PAP-2606 — compose the exact protected private rehearsal; never promotes.
 * The main workflow is deliberately not enabled until protected credential
 * custody and exact run admission are verified. Local injection is test-only. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {readProtectedRehearsalBaseline,refreshProtectedRehearsalAdmission} from './team-wave-release-baseline.mjs';
import {withTrustedRehearsalPackage} from './team-wave-private-package-reopen.mjs';
import {preparePrivateReadTransport,withPrivateReadTransport} from './team-wave-private-read-transport.mjs';
import {SafeBoundaryReadError} from './team-wave-rehearsal-diagnostics.mjs';
import {assertPrivateProviderObservation,assertPrivateResourcesAbsent} from './team-wave-private-provider-contract.mjs';
import {createPrivateProviderIO} from './team-wave-private-provider-io.mjs';
import {runProtectedFounderOnlyReads} from './team-wave-protected-role-reads.mjs';
import {readFounderOnlyInventory,createFounderOnlyInventoryIO} from './team-wave-founder-only-inventory.mjs';
import {observeExactAssetManifest} from './team-wave-protected-asset-observation.mjs';
import {buildQualifiedRehearsalArtifact} from './team-wave-private-rehearsal-receipt.mjs';
import {GREENFIELD_REHEARSAL_MODE,assertIsolatedRoleProof} from './team-wave-greenfield-evidence.mjs';
const account='952c3c8a236f8e4cbcf6ee10b86ad70c';
const hash=b=>createHash('sha256').update(b).digest('hex');
const pins=a=>({team:a.baseline,core:a.core,evaluator:a.evaluator});
const cleanError=stage=>Error('PRIVATE_REHEARSAL_HOLD: '+stage);
/** Lifecycle is testable without deploying. All IO must originate in the
 * admitted protected operator, not supplied PASS claims. On a lost response,
 * reconcile exact run-owned provider state; never repeat a create/delete. */
export async function executePrivateLifecycle({run,initial,pkg,provider,plan,secretFor,observeInventory,refreshAuthority,record,withTransport=withPrivateReadTransport,onStage=()=>{}}){
 onStage('LIFECYCLE_INPUT');
 const a=initial.authorization,e=initial.evidence,candidate=e.candidate,prepared=initial.observed.prepared;
 assert.equal(a.mode,GREENFIELD_REHEARSAL_MODE);
 assert.equal(initial.status,'EXACT_REHEARSAL_BASELINE_VERIFIED');assert.equal(initial.releaseAuthorized,false);
 assert.deepEqual(pkg.evidence,e);assert.deepEqual(pkg.isolatedRoleProof,e.isolatedRoleProof);assertIsolatedRoleProof(pkg.isolatedRoleProof,candidate);
 assert.deepEqual(pkg.packageProof,e.packageProof);
 const spec=preparePrivateReadTransport({run,prepared,candidate,packageProof:pkg.packageProof,accountId:account});
 const names=[prepared.names.name,prepared.names.callerName],expected=new Map(),attempted=new Set();
 const clientConfigPath=join(pkg.temp,'private-client.json');
 writeFileSync(clientConfigPath,JSON.stringify(spec.clientConfig,null,2)+'\n',{flag:'wx',mode:0o600});
 const snapshot=async()=>{
  const x=await provider.perimeter();assert.deepEqual(x.pins,pins(a));assert.equal(x.perimeterSha256,initial.observed.perimeterSha256,'serving perimeter changed');return x;
 };
 const note=(stage,extra={})=>record({schemaVersion:1,run,source:a.source,candidateVersion:a.candidateVersion,stage,privateScript:names[0],callerScript:names[1],...extra,releaseAuthorized:false});
 const admission=async()=>{const live=await refreshAuthority();assert.equal(live.bodySha256,initial.bodySha256);assert.deepEqual(live.authorization,a);};
 // Fail before create if credentials/identity/inventory are not available.
 assert.equal(typeof secretFor,'function');assert.equal(typeof observeInventory,'function');assert.equal(typeof record,'function');
 onStage('LIFECYCLE_INVENTORY');const i=await observeInventory();assert.equal(i.kind,'GREENFIELD_FOUNDER_ONLY_INVENTORY');assert.equal(i.readOnly,true);assert.equal(i.founderUserId,plan.identity.userId);assert.deepEqual(i.activeCenterIds,[plan.centerId]);assert.equal(i.termWeekCount,0);
 assert.equal(i.activeUsers,1);assert.equal(i.activeGlobalFounders,1);assert.equal(i.activePasswordCredentials,1);assert.deepEqual(i.core,a.core);assert.equal(i.databaseId,plan.databaseId);
 // The caller supplies an already admitted protected secret reference; no
 // credential values are retained in journal/receipt or CLI environment.
 onStage('LIFECYCLE_CUSTODY');const password=await secretFor('founder');assert.ok(typeof password==='string'&&password.length>0,'protected Founder credential missing');
 onStage('LIFECYCLE_PREARM_PERIMETER');const initialSnapshot=await snapshot();assertPrivateResourcesAbsent(prepared.names,initialSnapshot);onStage('LIFECYCLE_PREARM_ADMISSION');await admission();
 // Preserve the first failing allowlisted substage across mandatory cleanup.
 // Never retain or emit an exception message, operands, response or stack.
 let collected,owned,observed,stage='ARM',failed=false,diagnosticStage,failedStage,boundaryFailure;
 const mark=s=>{diagnosticStage=s;onStage(s);};
 mark('LIFECYCLE_ARM');
 try{
  await note('PRIVATE_LIFECYCLE_ARMED');
  for(const n of names){
   stage=n===names[0]?'TARGET_CREATE':'CALLER_CREATE';mark(n===names[0]?'LIFECYCLE_TARGET_CREATE':'LIFECYCLE_CALLER_CREATE');await admission();await snapshot();assert.equal(await provider.readOwned(n),null);
   await note(stage+'_ARMED');attempted.add(n);
   const o=await provider.deploy(n);assert.equal(o.name,n);assert.deepEqual(await provider.readOwned(n),o);expected.set(n,o);
   await note(stage+'_OBSERVED',{version:o.version.id,deployment:o.deployment.id});
  }
  stage='PROVIDER_READBACK';mark('LIFECYCLE_PROVIDER_READBACK');await admission();
  observed=await provider.observeProvider();owned=assertPrivateProviderObservation({prepared,candidateReceipt:candidate,observed});await snapshot();
  mark('LIFECYCLE_WORKER_SOURCE');const worker=await provider.observeWorkerSource(owned.version);assert.equal(worker.version,owned.version);assert.equal(hash(worker.sourceBytes),candidate.workerSha256);
  stage='ACTUAL_PRIVATE_OBSERVATION';mark('LIFECYCLE_TRANSPORT_SETUP');
  const shared={run,source:a.source,candidateVersion:a.candidateVersion,privateVersion:owned.version,callerVersion:owned.callerVersion};
  const result=await withTransport({run,prepared,candidate,packageProof:pkg.packageProof,accountId:account,clientConfigPath,observeProvider:provider.observeProvider,observeCallerSource:provider.observeCallerSource,execute:async(transport,observeBoundary)=>{
   mark('LIFECYCLE_PRIVATE_ADMISSION');await admission();await snapshot();
   mark('LIFECYCLE_BOUNDARY');const boundary=await observeBoundary();
   mark('LIFECYCLE_ASSETS');const assets=await observeExactAssetManifest({packageProof:pkg.packageProof,expectedPackageManifestSha256:candidate.packageManifestSha256,transport});
   mark('LIFECYCLE_FOUNDER_READS');const role=await runProtectedFounderOnlyReads({plan,transport,secretFor:async r=>{assert.equal(r,'founder');return password;},observeInventory});
   mark('LIFECYCLE_TRANSPORT_FINALIZE');return {boundary,assets,role};
  }});
  mark('LIFECYCLE_POST_WORKER');const afterWorker=await provider.observeWorkerSource(owned.version);assert.equal(hash(afterWorker.sourceBytes),candidate.workerSha256);
  mark('LIFECYCLE_POST_PROVIDER');assert.deepEqual(assertPrivateProviderObservation({prepared,candidateReceipt:candidate,observed:await provider.observeProvider()}),owned);
  mark('LIFECYCLE_POST_PERIMETER');await admission();await snapshot();
  collected={shared,roleObservation:{...result.role,...shared},assetObservation:{...result.assets,...shared},boundaryObservation:{...result.boundary,...shared},
   workerObservation:{...shared,kind:'EXACT_PRIVATE_WORKER_UPLOAD_OBSERVATION',exactWorkerBytes:true,workerSha256:candidate.workerSha256,packageManifestSha256:candidate.packageManifestSha256,sealSha256:candidate.sealSha256},
   transportObservation:{...shared,kind:'ADMITTED_PRIVATE_READ_ONLY_TRANSPORT',authorityBodySha256:initial.bodySha256,privateIngressVerified:true,callerIngressProtected:true,noCredentialDisclosure:true,productionBusinessWrites:false,synthetic:false}};
 }catch(error){failed=true;failedStage=diagnosticStage;if(failedStage==="LIFECYCLE_BOUNDARY"&&error instanceof SafeBoundaryReadError)boundaryFailure=error;}
 finally{
  // Cleanup is authorized by the immutable run's exact names/markers, even if
  // the live issue is closed after creation. Never delete an unrelated script.
  try{
   mark('LIFECYCLE_CLEANUP_RESOURCE');
   for(const n of [...names].reverse()){
    if(!attempted.has(n))continue;
    const live=await provider.readOwned(n);
    if(live===null)continue;
    const pinned=expected.get(n)??live;assert.deepEqual(live,pinned);
    await note('PRIVATE_CLEANUP_ARMED',{script:n,version:pinned.version.id,deployment:pinned.deployment.id});
    try{await provider.remove(n,pinned);}catch{if(await provider.readOwned(n)!==null)throw cleanError('CLEANUP_UNRESOLVED');}
    assert.equal(await provider.readOwned(n),null);
    await note('PRIVATE_CLEANUP_OBSERVED',{script:n});
   }
   mark('LIFECYCLE_CLEANUP_PERIMETER');const after=await snapshot();assertPrivateResourcesAbsent(prepared.names,after);
   mark('LIFECYCLE_CLEANUP_JOURNAL');await note('PRIVATE_CLEANUP_VERIFIED');
   if(!failed&&collected){
    mark('LIFECYCLE_FINAL_EVIDENCE');await admission();
    const {shared,...proofs}=collected;
    const cleanupObservation={...shared,kind:'EXACT_PRIVATE_CLEANUP_OBSERVATION',privateScript:owned.name,callerScript:owned.callerName,privateDeployment:owned.deployment,callerDeployment:owned.callerDeployment,privateResourcesRemoved:true,before:initialSnapshot.pins,after:after.pins,beforePerimeterSha256:initialSnapshot.perimeterSha256};
    collected=buildQualifiedRehearsalArtifact({authorization:a,run,admissionSha256:initial.bodySha256,candidate,candidateBytes:e.candidateBytes,packageProof:pkg.packageProof,prepared,providerObserved:observed,after,...proofs,cleanupObservation,isolatedRoleProof:pkg.isolatedRoleProof});
   }
  }catch{throw cleanError('CLEANUP_OR_FINAL_EVIDENCE_UNRESOLVED');}
 }
 if(failed||!collected){onStage(failedStage??diagnosticStage);throw boundaryFailure??cleanError(stage);}
 return collected;
}
/** Actual protected runner wiring. No direct CLI entrypoint until approved
 * custody and workflow admission. Secrets remain in this process only. */
export async function runProtectedPrivateRehearsal({event,run,baselineIO,evidenceIO,workRoot,output,token,d1ReadToken,founderIdentity,databaseId,secretFor,persistLifecycle,onStage=()=>{}}){
 assert.ok(typeof token==='string'&&token.length>0&&process.env.CLOUDFLARE_API_TOKEN===token&&process.env.CLOUDFLARE_ACCOUNT_ID===account,'protected provider transport custody not admitted');
 assert.equal(typeof secretFor,'function','protected Founder custody missing');
 assert.equal(typeof persistLifecycle,'function','durable private lifecycle journal missing');
 const initial=await readProtectedRehearsalBaseline({event,runId:run,io:baselineIO,evidenceIO,onStage});
 assert.equal(initial.authorization.mode,GREENFIELD_REHEARSAL_MODE);
 const a=initial.authorization;
 const refreshAuthority=()=>refreshProtectedRehearsalAdmission({event,runId:run,io:baselineIO});
 const inventoryIO=createFounderOnlyInventoryIO({core:a.core,databaseId,token,d1ReadToken});
 const observeInventory=()=>readFounderOnlyInventory({core:a.core,databaseId,io:inventoryIO});
 onStage('INVENTORY_INITIAL');const i=await observeInventory();
 assert.equal(i.founderUserId,founderIdentity.userId);
 const plan={identity:founderIdentity,centerId:i.activeCenterIds[0],core:a.core,databaseId};
 mkdirSync(output);let sequence=0;
 const record=async o=>{
  writeFileSync(join(output,'lifecycle-'+String(++sequence).padStart(3,'0')+'.json'),JSON.stringify(o,null,2)+'\n',{flag:'wx',mode:0o600});
  // A durable arm must exist before any provider write. If terminal journal
  // persistence fails, cleanup is already done, but no qualification is emitted.
  if(['PRIVATE_LIFECYCLE_ARMED','PRIVATE_CLEANUP_VERIFIED'].includes(o.stage))await persistLifecycle(o);
 };
 onStage('PACKAGE_REOPEN');const result=await withTrustedRehearsalPackage({authorization:a,io:evidenceIO,workRoot,execute:async pkg=>{
  onStage('PROVIDER_ADAPTER_PREPARE');const prepared=initial.observed.prepared,spec=preparePrivateReadTransport({run,prepared,candidate:initial.evidence.candidate,packageProof:pkg.packageProof,accountId:account});
  const provider=createPrivateProviderIO({authorization:a,run,prepared,packageProof:pkg.packageProof,layout:pkg.layout,temp:pkg.temp,spec,token,refreshAuthority:async()=>{const p=await refreshAuthority();assert.deepEqual(p.authorization,a);assert.equal(p.bodySha256,initial.bodySha256);}});
  return executePrivateLifecycle({run,initial,pkg,provider,plan,secretFor,observeInventory,refreshAuthority,record,onStage});
 }});
 onStage('QUALIFIED_RECEIPT_WRITE');const qualified=join(output,'qualified');mkdirSync(qualified);
 for(const [name,body] of Object.entries(result.files))writeFileSync(join(qualified,name),body,{flag:'wx',mode:0o600});
 return {status:'QUALIFIED_PRIVATE_REHEARSAL_PASS',receiptSha256:result.receiptSha256,releaseAuthorized:false,productionAcceptance:false};
}
