/** PAP-2606. Assemble the qualified receipt only after independently admitted
 * protected adapters obtain actual evidence and clean up their exact resources.
 * The live adapter (including custody, authorized transport and non-mutating
 * negative proof) is NOT provided here. Never enable a workflow until admitted.
 * This module does not read credentials, copy session cookies, or call providers.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {ROUTES} from './team-wave-contract.mjs';
import {REHEARSAL_MODE,parseWaveRehearsalAuthority} from './team-wave-rehearsal-authority.mjs';
import {assertPrivateRehearsalReceiptStructure} from './team-wave-receipt-guard.mjs';
import {GREENFIELD_POLICY,GREENFIELD_RECEIPT_MODE,GREENFIELD_LIVE_CHECKS,GREENFIELD_DEFERRED,isGreenfieldAuthority,assertGreenfieldLiveChecks,assertIsolatedRoleProof} from './team-wave-greenfield-evidence.mjs';
import {assertPrivateProviderObservation,assertPrivateCleanup,OMITTED_PRIVATE_BINDINGS,PRIVATE_CONFIG_DELTA} from './team-wave-private-provider-contract.mjs';
const sha=/^[0-9a-f]{64}$/,id=/^[1-9][0-9]*$/;
const hash=x=>createHash('sha256').update(x).digest('hex');
const json=o=>Buffer.from(JSON.stringify(o,null,2)+'\n');
const roleChecks=['founderRead','managerSelectedCenterRead','anonymousDenied','foreignCenterDenied','staffDenied'];
const boundaryChecks=['writeDenied','otherHostDenied','hoDenied','tosBoundaryPreserved'];
const pins=a=>({team:a.baseline,core:a.core,evaluator:a.evaluator});
function exactKeys(o,keys){assert.ok(o&&typeof o==='object'&&!Array.isArray(o));assert.deepEqual(Object.keys(o).sort(),[...keys].sort());}
function matchTuple(o,a,run){assert.equal(o.run,run);assert.equal(o.source,a.source);assert.equal(o.candidateVersion,a.candidateVersion);}
function bindingSnapshot(o,owned){assert.equal(o.privateVersion,owned.version);assert.equal(o.callerVersion,owned.callerVersion);}
export function buildQualifiedRehearsalArtifact({authorization,run,admissionSha256,candidate,candidateBytes,packageProof,prepared,providerObserved,after,roleObservation,assetObservation,workerObservation,boundaryObservation,transportObservation,cleanupObservation,isolatedRoleProof}){
 const a=parseWaveRehearsalAuthority(JSON.stringify(authorization,null,2)).authorization;
 const greenfield=isGreenfieldAuthority(a);assert.ok(a.mode===REHEARSAL_MODE||greenfield);assert.match(run,id);assert.notEqual(run,a.candidateRun);
 assert.equal(admissionSha256,hash(JSON.stringify(a,null,2)),'rehearsal admission digest');
 assert.equal(hash(candidateBytes),a.candidateReceiptSha256);
 assert.deepEqual(JSON.parse(candidateBytes.toString()),candidate);
 assert.equal(candidate.status,'NONPROMOTING_CANDIDATE_PASS');assert.equal(candidate.releaseAuthorized,false);
 for(const k of ['source','tree','configSha256','scope','core','evaluator','baseline'])assert.deepEqual(candidate[k],a[k]);
 assert.equal(candidate.run,a.candidateRun);assert.equal(candidate.version,a.candidateVersion);
 assert.equal(prepared.names.name,'pino-team-os-rehearsal-'+run);
 assert.equal(prepared.configDeltaSha256,hash(prepared.body));assert.match(prepared.configDeltaSha256,sha);
 const owned=assertPrivateProviderObservation({prepared,candidateReceipt:candidate,observed:providerObserved});
 // Each observation must be bound to this run's private target and its actual
 // provider deployment, not a fixture, a prior candidate or staging.
 for(const o of [roleObservation,assetObservation,workerObservation,boundaryObservation,transportObservation,cleanupObservation]){
  matchTuple(o,a,run);bindingSnapshot(o,owned);
 }
 assert.equal(transportObservation.kind,'ADMITTED_PRIVATE_READ_ONLY_TRANSPORT');
 assert.equal(transportObservation.authorityBodySha256,admissionSha256);
 assert.equal(transportObservation.privateIngressVerified,true);
 assert.equal(transportObservation.callerIngressProtected,true);
 assert.equal(transportObservation.noCredentialDisclosure,true);
 assert.equal(transportObservation.productionBusinessWrites,false);
 assert.equal(transportObservation.synthetic,false);
 assert.equal(roleObservation.productionBusinessWrites,false);
 assert.equal(roleObservation.checks.sessionLogoutAndOldTokenRejection,'PASS');
 if(greenfield){
  assert.equal(roleObservation.kind,'TEAM_WAVE_GREENFIELD_FOUNDER_READ_OBSERVATION');assert.equal(roleObservation.status,'FOUNDER_READS_PASS');assert.equal(roleObservation.identityPolicy,GREENFIELD_POLICY);
  assert.equal(roleObservation.productionInventoryVerifiedBeforeAfter,true);assertGreenfieldLiveChecks(roleObservation.checks);
  assertIsolatedRoleProof(isolatedRoleProof,candidate);
 }else{
  assert.equal(roleObservation.kind,'TEAM_WAVE_AUTHENTICATED_ROLE_READ_OBSERVATION');assert.equal(roleObservation.status,'ROLE_READS_PASS');assert.equal(roleObservation.realExistingForeignCenterVerified,true);
  for(const k of roleChecks)assert.equal(roleObservation.checks[k],'PASS',k);
 }
 assert.equal(boundaryObservation.kind,'ACTUAL_PRIVATE_BOUNDARY_NEGATIVE_OBSERVATION');
 assert.equal(boundaryObservation.productionBusinessWrites,false);
 assert.equal(boundaryObservation.synthetic,false);
 assert.equal(boundaryObservation.writeDenialNoEffectVerified,true,'no unsafe business mutation to test denial');
 exactKeys(boundaryObservation.checks,boundaryChecks);
 for(const k of boundaryChecks)assert.equal(boundaryObservation.checks[k],'PASS',k);
 assert.equal(assetObservation.kind,'TEAM_WAVE_EXACT_ASSET_BYTE_OBSERVATION');
 assert.equal(assetObservation.exactAssetBytes,true);
 assert.equal(packageProof.packageManifestSha256,candidate.packageManifestSha256);assert.equal(packageProof.workerSha256,candidate.workerSha256);
 assert.equal(hash(JSON.stringify(packageProof.files)),candidate.packageManifestSha256);
 const assets=packageProof.files.filter(f=>f.path.startsWith('assets/'));assert.ok(assets.length>0);
 assert.equal(assets.length,packageProof.assetsCount);assert.equal(assetObservation.expectedAssets,assets.length);assert.equal(assetObservation.checkedAssets,assets.length);
 assert.equal(assetObservation.observedAssetManifestSha256,hash(JSON.stringify(assets)));
 assert.equal(workerObservation.kind,'EXACT_PRIVATE_WORKER_UPLOAD_OBSERVATION');
 assert.equal(workerObservation.exactWorkerBytes,true);assert.equal(workerObservation.workerSha256,candidate.workerSha256);
 assert.equal(workerObservation.packageManifestSha256,candidate.packageManifestSha256);
 assert.equal(workerObservation.sealSha256,candidate.sealSha256);
 assert.equal(cleanupObservation.kind,'EXACT_PRIVATE_CLEANUP_OBSERVATION');
 assert.equal(cleanupObservation.privateScript,owned.name);assert.equal(cleanupObservation.callerScript,owned.callerName);
 assert.equal(cleanupObservation.privateDeployment,owned.deployment);assert.equal(cleanupObservation.callerDeployment,owned.callerDeployment);
 assert.equal(cleanupObservation.privateResourcesRemoved,true);
 assert.deepEqual(cleanupObservation.before,pins(a));assert.deepEqual(cleanupObservation.after,pins(a));
 assert.deepEqual(after.pins,pins(a));assert.equal(after.perimeterSha256,cleanupObservation.beforePerimeterSha256);assert.match(after.perimeterSha256,sha);
 assert.equal(assertPrivateCleanup({prepared,owned,observed:after}),true);
 const checks=Object.fromEntries([...(greenfield?[...GREENFIELD_LIVE_CHECKS,...Object.keys(GREENFIELD_DEFERRED)]:roleChecks),...boundaryChecks].map(k=>[k,roleObservation.checks[k]??boundaryObservation.checks[k]]));
 const accessQualification=greenfield?{realFounderInitialCenterChecks:true,isolatedRoleCenterChecks:true,productionInventoryVerifiedBeforeAfter:true}:{realRoleCenterChecks:roleChecks.every(k=>checks[k]==='PASS')};
 // Role runner deliberately leaves boundary checks NOT_RUN; only independently
 // observed boundary values can close them.
 for(const k of boundaryChecks)checks[k]=boundaryObservation.checks[k];
 const shared={schemaVersion:1,run,source:a.source,candidateVersion:a.candidateVersion,privateVersion:owned.version};
 const files={
  'config-delta.json':json({...shared,kind:'PRIVATE_REHEARSAL_CONFIG_DELTA',configSha256:a.configSha256,workerSha256:candidate.workerSha256,packageManifestSha256:candidate.packageManifestSha256,allowedDelta:PRIVATE_CONFIG_DELTA,omittedBindings:OMITTED_PRIVATE_BINDINGS,productionConfigChanged:false}),
  'provider-binding-proof.json':json({...shared,kind:'PRIVATE_REHEARSAL_PROVIDER_BINDING_PROOF',script:owned.name,deployment:owned.deployment,callerScript:owned.callerName,callerVersion:owned.callerVersion,bindingInventory:owned.bindingInventory,providerBindingsVerified:owned.providerBindingsVerified,privateIngressAbsent:owned.privateIngressAbsent,callerIngressProtected:transportObservation.callerIngressProtected}),
  'asset-proof.json':json({...shared,kind:'PRIVATE_REHEARSAL_ASSET_PROOF',packageManifestSha256:candidate.packageManifestSha256,workerSha256:candidate.workerSha256,exactWorkerBytes:workerObservation.exactWorkerBytes,exactAssetBytes:assetObservation.exactAssetBytes,checkedAssets:assetObservation.checkedAssets,expectedAssets:assetObservation.expectedAssets,observedAssetManifestSha256:assetObservation.observedAssetManifestSha256}),
  'access-proof.json':json({...shared,kind:'PRIVATE_REHEARSAL_ACCESS_PROOF',authorizedReadOnlyTransport:transportObservation.kind==='ADMITTED_PRIVATE_READ_ONLY_TRANSPORT',...(greenfield?{identityPolicy:GREENFIELD_POLICY,isolatedRoleProof:structuredClone(isolatedRoleProof)}:{realExistingForeignCenterVerified:roleObservation.realExistingForeignCenterVerified}),...accessQualification,productionBusinessWrites:false,noCredentialDisclosure:transportObservation.noCredentialDisclosure,checks}),
  'cleanup-proof.json':json({...shared,kind:'PRIVATE_REHEARSAL_CLEANUP_PROOF',privateScript:owned.name,callerScript:owned.callerName,privateResourcesRemoved:cleanupObservation.privateResourcesRemoved,productionPinsUnchanged:true,before:cleanupObservation.before,after:cleanupObservation.after})
 };
 const q={name:owned.name,version:owned.version,deployment:owned.deployment,callerName:owned.callerName,callerVersion:owned.callerVersion,configDeltaSha256:hash(files['config-delta.json']),providerBindingProofSha256:hash(files['provider-binding-proof.json']),assetProofSha256:hash(files['asset-proof.json']),accessProofSha256:hash(files['access-proof.json']),cleanupProofSha256:hash(files['cleanup-proof.json'])};
 const qualification={privateIngressAbsent:owned.privateIngressAbsent,callerIngressProtected:transportObservation.callerIngressProtected,exactWorkerBytes:workerObservation.exactWorkerBytes,exactAssetBytes:assetObservation.exactAssetBytes,providerBindingsVerified:owned.providerBindingsVerified,authorizedReadOnlyTransport:transportObservation.kind==='ADMITTED_PRIVATE_READ_ONLY_TRANSPORT',...accessQualification,productionPinsUnchanged:true,privateResourcesRemoved:cleanupObservation.privateResourcesRemoved,noCredentialDisclosure:transportObservation.noCredentialDisclosure};
 const receipt={schemaVersion:1,kind:'TEAM_WAVE_PRIVATE_QUALIFIED_REHEARSAL',status:'QUALIFIED_PRIVATE_REHEARSAL_PASS',mode:greenfield?GREENFIELD_RECEIPT_MODE:'ISOLATED_PRIVATE_WORKER_QUALIFIED_ONLY',...(greenfield?{identityPolicy:GREENFIELD_POLICY,isolatedRoleProof:structuredClone(isolatedRoleProof)}:{}),run,source:a.source,tree:a.tree,scope:a.scope,configSha256:a.configSha256,core:a.core,evaluator:a.evaluator,baseline:a.baseline,candidateReceiptSha256:a.candidateReceiptSha256,version:a.candidateVersion,bundleManifestSha256:candidate.bundleManifestSha256,packageManifestSha256:candidate.packageManifestSha256,workerSha256:candidate.workerSha256,sealSha256:candidate.sealSha256,trafficChanged:false,deploymentChanged:false,productionBusinessWrites:false,publicPreviewEnabled:false,productionAcceptance:false,releaseAuthorized:false,productionPostflightRequired:true,recoveryRequired:true,routes:ROUTES,checks,privateWorker:q,qualification};
 assertPrivateRehearsalReceiptStructure({authorization:{...a,rehearsalRun:run},candidate,rehearsal:receipt});
 files['qualified-rehearsal.json']=json(receipt);
 return {files,receiptSha256:hash(files['qualified-rehearsal.json']),productionAcceptance:false,releaseAuthorized:false};
}
