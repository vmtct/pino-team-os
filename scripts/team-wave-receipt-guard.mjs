// PAP-2606: pure receipt binding guard; not a release operator.
// All provider/GitHub observations must be obtained by a trusted protected caller.
// This module alone cannot establish provenance, issue authority, or authenticated QA.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { CONFIG_SHA, ROUTES, SCOPE } from './team-wave-candidate-preflight.mjs';
import {GREENFIELD_RELEASE_MODE,GREENFIELD_RECEIPT_MODE,GREENFIELD_POLICY,isGreenfieldAuthority,assertGreenfieldLiveChecks,assertIsolatedRoleProof} from './team-wave-greenfield-evidence.mjs';
const sha40=/^[a-f0-9]{40}$/;
const sha64=/^[a-f0-9]{64}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const id=/^[1-9][0-9]*$/;
const coreBindings=[
 ['PINO_CORE','pino-core','FounderControlPlane'],
 ['PINO_WORKFORCE_CORE','pino-core','WorkforceControlPlane'],
 ['PINO_BO_CORE','pino-core','BoAccessControlPlane'],
 ['PINO_STAFF_REGISTRATION_CORE','pino-core','StaffRegistrationControlPlane'],
 ['PINO_TOS_LEARNING_CORE','pino-core','TosLearningControlPlane'],
 ['PINO_STAFF_PASSWORD_CORE','pino-core','StaffPasswordControlPlane'],
 ['PINO_PINORIA_TV_CORE','pino-core','PinoriaTvControlPlane'],
 ['PINO_TV_RUNTIME_CORE','pino-core','DisplayRuntimeControlPlane'],
 ['PINO_ACCESS_SYNC','pino-access-evaluator','AccessSyncControlPlane']
];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const sorted=a=>[...a].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'));
function exactShape(value, keys, name) {
 assert.ok(value && typeof value==='object' && !Array.isArray(value),name);
 assert.deepEqual(Object.keys(value).sort(),[...keys].sort(),name+' fields');
}
function match(value,pattern,name) { assert.equal(typeof value,'string',name); assert.match(value,pattern,name); }
export function assertLocalProof(receipt, manifest, source, tree) {
 match(source,sha40,'source'); match(tree,sha40,'tree');
 assert.equal(receipt.schemaVersion,1);
 assert.equal(receipt.kind,'TEAM_WAVE_LOCAL_DRY_RUN');
 assert.equal(receipt.status,'LOCAL_DRY_RUN_PASS');
 assert.equal(receipt.source,source);
 assert.equal(receipt.tree,tree);
 assert.equal(receipt.scope,SCOPE);
 assert.deepEqual(receipt.routes,ROUTES);
 assert.equal(receipt.configSha256,CONFIG_SHA);
 match(receipt.baselineConfigSha256,sha64,'baseline config');
 assert.equal(receipt.buildProvenance.schemaVersion,1);
 assert.equal(receipt.buildProvenance.kind,'NEXT_BUILD_MANIFEST_SHA256');
 match(receipt.buildProvenance.digest,sha64,'build manifest');
 assert.equal(receipt.bindings,9);
 assert.equal(receipt.ho,'disabled');
 assert.equal(receipt.d1,0);
 assert.equal(receipt.providerMutation,false);
 assert.equal(receipt.authenticatedRehearsal,'NOT_RUN');
 assert.equal(receipt.releaseAuthorized,false);
 assert.ok(Array.isArray(manifest)&&manifest.length>0,'bundle manifest');
 const paths=manifest.map(f=>{
  exactShape(f,['path','bytes','sha256'],'bundle entry');
  assert.ok(typeof f.path==='string'&&f.path.length>0&&!f.path.startsWith('/')&&!f.path.includes('\\')&&!f.path.split('/').some(x=>!x||x==='.'||x==='..')&&!f.path.includes(':'),'relative bundle path');
  assert.ok(Number.isSafeInteger(f.bytes)&&f.bytes>=0,'bundle size');
  match(f.sha256,sha64,'bundle file digest'); return f.path;
 });
 assert.equal(new Set(paths).size,paths.length,'duplicate bundle entries');
 assert.deepEqual([...paths].sort(),paths,'noncanonical manifest ordering');
 assert.ok(manifest.some(f=>/\.(?:m?js)$/.test(f.path)&&f.bytes>0),'missing Worker code');
 assert.equal(hash(JSON.stringify(manifest)),receipt.bundleManifestSha256,'manifest digest');
 return receipt.bundleManifestSha256;
}
export function assertProviderPerimeter(version, expected) {
 match(expected.version,uuid,'candidate version');
 assert.equal(version.id,expected.version);
 assert.equal(version.annotations?.['workers/tag'],expected.tag);
 assert.equal(version.annotations?.['workers/message'],expected.message);
 const bindings=version.resources?.bindings;
 assert.ok(Array.isArray(bindings),'provider bindings missing');
 assert.ok(bindings.every(b=>typeof b.name==='string'&&b.name.length),'invalid binding name');
 assert.equal(new Set(bindings.map(b=>b.name)).size,bindings.length,'duplicate bindings');
 const services=bindings.filter(b=>b.type==='service').map(b=>[b.name,b.service,b.entrypoint]);
 assert.deepEqual(sorted(services),sorted(coreBindings),'private authority targets');
 for(const b of bindings) {
  assert.ok(!['d1','d1_database'].includes(b.type),'unexpected D1 binding');
  assert.ok(!/FIXTURE|STAGE_REVIEW|STAGING_BYPASS|M1_REVIEW|STAGING_FIXTURE/i.test(b.name),'forbidden fixture/bypass binding');
 }
 for(const [name,text] of Object.entries({APP_ENV:'production',BO_PRODUCTION_NATIVE_READS:SCOPE,HO_PRODUCTION_ADMISSION:'disabled',HO_PRODUCTION_FOUNDER_USER_IDS:''})) {
  const b=bindings.find(x=>x.name===name);
  assert.equal(b?.type,'plain_text',name); assert.equal(b?.text,text,name);
 }
 assert.ok(!bindings.some(b=>b.name==='BO_UI_ONLY'),'unexpected BO_UI_ONLY');
 // keep_vars can inherit uncommitted provider state. Match the entire name/type
 // perimeter to a separately reviewed provider inventory, never just nine bindings.
 assert.ok(Array.isArray(expected.bindingInventory)&&expected.bindingInventory.length>0,'reviewed binding inventory required');
 assert.deepEqual(sorted(bindings.map(b=>[b.name,b.type])),sorted(expected.bindingInventory),'provider binding inventory drift');
}
function assertPin(p,keys,name) {
 exactShape(p,keys,name);
 for(const key of keys) match(p[key],key==='source'?sha40:uuid,name+'.'+key);
}
export function assertPromotionEvidence({authorization,candidate,candidateBytes,localProof,manifest,rehearsal,rehearsalBytes,observed}) {
 // Only a separately trusted live-issue reader supplies authorization.
 exactShape(authorization,['schemaVersion','mode','source','tree','configSha256','candidateVersion','candidateRun','candidateArtifact','candidateReceiptSha256','rehearsalRun','rehearsalArtifact','rehearsalReceiptSha256','core','evaluator','baseline','scope'],'authorization');
 assert.equal(authorization.schemaVersion,1);
 assert.ok(['RELEASE_TEAM_WAVE_WORKFORCE_READ_V1_PRIVATE_REHEARSAL',GREENFIELD_RELEASE_MODE].includes(authorization.mode),'unknown release mode');
 assert.equal(authorization.scope,SCOPE);
 assert.equal(authorization.configSha256,CONFIG_SHA);
 for(const k of ['source','tree']) match(authorization[k],sha40,k);
 for(const k of ['candidateRun','candidateArtifact','rehearsalRun','rehearsalArtifact']) match(authorization[k],id,k);
 for(const k of ['candidateReceiptSha256','rehearsalReceiptSha256']) match(authorization[k],sha64,k);
 match(authorization.candidateVersion,uuid,'candidate version');
 assertPin(authorization.core,['source','version','deployment'],'core');
 assertPin(authorization.evaluator,['source','version','deployment'],'evaluator');
 assertPin(authorization.baseline,['version','deployment'],'Team baseline');
 assert.notEqual(authorization.candidateVersion,authorization.baseline.version,'candidate already serving');
 assert.equal(observed.main,authorization.source,'main drift');
 assert.deepEqual(observed.core,authorization.core,'Core drift');
 assert.deepEqual(observed.evaluator,authorization.evaluator,'evaluator drift');
 assert.deepEqual(observed.team,authorization.baseline,'Team baseline drift');
 assert.equal(observed.unresolvedRecovery,false,'unresolved recovery');
 assert.equal(observed.authorizationLive,true,'live issue not verified');
 assert.equal(observed.oneShot,true,'not one-shot authorization');
 // These are actual checked digests from downloaded, trusted artifact archives/receipts,
 // not merely digest claims provided by the authorizing issue.
 assert.ok(typeof candidateBytes==='string'||Buffer.isBuffer(candidateBytes),'candidate receipt bytes required');
 assert.ok(typeof rehearsalBytes==='string'||Buffer.isBuffer(rehearsalBytes),'rehearsal receipt bytes required');
 assert.equal(hash(candidateBytes),authorization.candidateReceiptSha256,'candidate bytes digest');
 assert.equal(hash(rehearsalBytes),authorization.rehearsalReceiptSha256,'rehearsal bytes digest');
 assert.deepEqual(JSON.parse(candidateBytes.toString()),candidate,'candidate object mismatch');
 assert.deepEqual(JSON.parse(rehearsalBytes.toString()),rehearsal,'rehearsal object mismatch');
 assert.equal(observed.candidateReceiptSha256,authorization.candidateReceiptSha256);
 assert.equal(observed.rehearsalReceiptSha256,authorization.rehearsalReceiptSha256);
 assert.equal(observed.candidateRun,authorization.candidateRun);
 assert.equal(observed.candidateArtifact,authorization.candidateArtifact);
 assert.equal(observed.rehearsalRun,authorization.rehearsalRun);
 assert.equal(observed.rehearsalArtifact,authorization.rehearsalArtifact);
 assert.equal(observed.candidateTrusted,true,'candidate provenance not verified');
 assert.equal(observed.rehearsalTrusted,true,'rehearsal provenance not verified');
 assert.equal(candidate.schemaVersion,1);
 assert.equal(candidate.kind,'TEAM_WAVE_PROTECTED_NONPROMOTING_CANDIDATE');
 assert.equal(candidate.status,'NONPROMOTING_CANDIDATE_PASS');
 for(const k of ['source','tree','configSha256','scope','core','evaluator']) assert.deepEqual(candidate[k],authorization[k],k);
 assertPin(candidate.baseline,['version','deployment'],'candidate original baseline');
 assert.equal(candidate.version,authorization.candidateVersion);
 assert.equal(candidate.run,authorization.candidateRun);
 assert.equal(candidate.trafficChanged,false);
 assert.equal(candidate.publicPreviewEnabled,false);
 assert.equal(candidate.bundleManifestSha256,assertLocalProof(localProof,manifest,authorization.source,authorization.tree));
 assertProviderPerimeter(observed.version,{version:candidate.version,tag:candidate.tag,message:candidate.message,bindingInventory:candidate.bindingInventory});
 assert.equal(candidate.tag,'pino-team-wave-'+candidate.source+'-'+SCOPE);
 assert.equal(candidate.message,'PINO Team wave '+candidate.source+' '+SCOPE+' run '+candidate.run+'/1');
 assert.equal(rehearsal.schemaVersion,1);
 assert.equal(rehearsal.kind,'TEAM_WAVE_PRIVATE_QUALIFIED_REHEARSAL');
 assert.equal(rehearsal.status,'QUALIFIED_PRIVATE_REHEARSAL_PASS');
 assert.equal(rehearsal.run,authorization.rehearsalRun);
 assert.equal(rehearsal.candidateReceiptSha256,authorization.candidateReceiptSha256);
 for(const k of ['source','tree','configSha256','scope','core','evaluator']) assert.deepEqual(rehearsal[k],authorization[k],k);
 assert.deepEqual(rehearsal.baseline,candidate.baseline,'rehearsal original baseline');
 assertPrivateQualifiedRehearsal({authorization,candidate,rehearsal,observed});
 assert.equal(rehearsal.version,authorization.candidateVersion);
 assert.equal(rehearsal.bundleManifestSha256,candidate.bundleManifestSha256);
 assert.equal(rehearsal.trafficChanged,false);
 assert.equal(rehearsal.productionBusinessWrites,false);
 assert.equal(rehearsal.publicPreviewEnabled,false);
 assert.deepEqual(rehearsal.routes,ROUTES);
 if(isGreenfieldAuthority(authorization)){
  assertGreenfieldLiveChecks(rehearsal.checks);
  assert.deepEqual(rehearsal.isolatedRoleProof,observed.isolatedRoleProof,'isolated ACL proof differs from trusted candidate archive');
  assertIsolatedRoleProof(observed.isolatedRoleProof,candidate);
 }else for(const k of ['founderRead','managerSelectedCenterRead','anonymousDenied','foreignCenterDenied','staffDenied'])assert.equal(rehearsal.checks?.[k],'PASS',k);
 for(const k of ['writeDenied','otherHostDenied','hoDenied','tosBoundaryPreserved'])assert.equal(rehearsal.checks?.[k],'PASS',k);
 return { status:'EVIDENCE_BINDING_PASS',version:candidate.version,scope:SCOPE,qualifiedPrivateRehearsal:true,productionPostflightRequired:true,productionAcceptance:false };
}

/** Founder approved a separate, private script rehearsal as qualified evidence
 * on 2026-12-09. It is not the Production version and cannot certify release.
 * Inputs must be independently verified by the protected caller.
 */
export function assertPrivateRehearsalReceiptStructure({authorization,candidate,rehearsal}){
 const greenfield=isGreenfieldAuthority(authorization);
 assert.equal(rehearsal.mode,greenfield?GREENFIELD_RECEIPT_MODE:'ISOLATED_PRIVATE_WORKER_QUALIFIED_ONLY');
 if(greenfield){assert.equal(rehearsal.identityPolicy,GREENFIELD_POLICY);assertGreenfieldLiveChecks(rehearsal.checks);assertIsolatedRoleProof(rehearsal.isolatedRoleProof,candidate);}
 else {assert.ok(!Object.hasOwn(rehearsal,'identityPolicy'));assert.ok(!Object.hasOwn(rehearsal,'isolatedRoleProof'));}
 assert.equal(rehearsal.deploymentChanged,false);
 assert.equal(rehearsal.productionAcceptance,false);
 assert.equal(rehearsal.releaseAuthorized,false);
 assert.equal(rehearsal.productionPostflightRequired,true);
 assert.equal(rehearsal.recoveryRequired,true);
 assert.equal(candidate.releaseAuthorized,false);
 assert.deepEqual(candidate.baseline,authorization.baseline,'original Production baseline');
 assert.deepEqual(rehearsal.baseline,authorization.baseline);
 for(const k of ['packageManifestSha256','workerSha256','sealSha256']){
  match(candidate[k],sha64,k);
  assert.equal(rehearsal[k],candidate[k],k);
 }
 const q=rehearsal.privateWorker;
 exactShape(q,['name','version','deployment','callerName','callerVersion','configDeltaSha256','providerBindingProofSha256','assetProofSha256','accessProofSha256','cleanupProofSha256'],'private worker');
 assert.equal(q.name,'pino-team-os-rehearsal-'+authorization.rehearsalRun);
 assert.equal(q.callerName,q.name+'-caller');
 for(const k of ['version','deployment','callerVersion'])match(q[k],uuid,k);
 assert.notEqual(q.version,candidate.version,'private copy is not Production version');
 assert.notEqual(q.version,candidate.baseline.version);
 assert.notEqual(q.callerVersion,q.version);
 for(const k of ['configDeltaSha256','providerBindingProofSha256','assetProofSha256','accessProofSha256','cleanupProofSha256'])match(q[k],sha64,k);
 const checks=['privateIngressAbsent','callerIngressProtected','exactWorkerBytes','exactAssetBytes','providerBindingsVerified','authorizedReadOnlyTransport',...(greenfield?['realFounderInitialCenterChecks','isolatedRoleCenterChecks','productionInventoryVerifiedBeforeAfter']:['realRoleCenterChecks']),'productionPinsUnchanged','privateResourcesRemoved','noCredentialDisclosure'];
 exactShape(rehearsal.qualification,checks,'qualification');
 for(const k of checks)assert.equal(rehearsal.qualification[k],true,k);
 return q;
}
export function assertPrivateQualifiedRehearsal({authorization,candidate,rehearsal,observed}){
 const q=assertPrivateRehearsalReceiptStructure({authorization,candidate,rehearsal});
 assert.deepEqual(observed.team,authorization.baseline);
 assert.equal(observed.privateRehearsalProvenanceVerified,true);
 assert.equal(observed.privateResourcesAbsent,true);
 assert.deepEqual(observed.qualifiedPrivateWorker,q,'trusted private worker receipt drift');
 assert.equal(observed.recoveryArmedCapabilityVerified,true);
 assert.equal(observed.guardedPostflightCapabilityVerified,true);
 return {qualified:true,productionAcceptance:false};
}
/** Post-promotion checks are separate from qualified preflight. Failure must
 * invoke the protected CAS recovery operator, not report acceptance. */
export function assertGuardedProductionPostflight({authorization,releaseRun,observed}){
 match(releaseRun,id,'release run');
 const a=authorization,d=observed.current,p=observed.previous;
 assert.equal(p?.id,a.baseline.deployment,'promotion ancestry');
 assert.deepEqual(p.versions,[{version_id:a.baseline.version,percentage:100}]);
 match(d?.id,uuid,'live deployment');
 assert.notEqual(d.id,p.id);
 assert.deepEqual(d.versions,[{version_id:a.candidateVersion,percentage:100}]);
 assert.equal(d.annotations?.['workers/message'],'PINO_TEAM_WAVE_PRODUCTION:'+a.source+':'+releaseRun+':1:'+a.candidateVersion);
 assert.deepEqual(observed.core,a.core);assert.deepEqual(observed.evaluator,a.evaluator);
 assert.equal(observed.actualVersion,a.candidateVersion);
 assert.equal(observed.recoveryArmed,true);
 assert.equal(observed.liveAuthorityVerified,true);
 assert.equal(observed.providerPerimeterVerified,true);
 assert.equal(observed.productionBusinessWrites,false);
 assert.equal(observed.publicPreviewEnabled,false);
 assert.equal(observed.privateResourcesAbsent,true);
 if(isGreenfieldAuthority(a)){
  assert.equal(observed.identityPolicy,GREENFIELD_POLICY);assert.equal(observed.productionInventoryVerifiedBeforeAfter,true);
  assertGreenfieldLiveChecks(observed.checks);assert.equal(observed.founderEmptyStateBrowserAcceptance,true);
 }else for(const k of ['founderRead','managerSelectedCenterRead','anonymousDenied','foreignCenterDenied','staffDenied'])assert.equal(observed.checks?.[k],'PASS',k);
 for(const k of ['writeDenied','otherHostDenied','hoDenied','tosBoundaryPreserved','assetsVerified','browserAcceptance'])assert.equal(observed.checks?.[k],'PASS',k);
 return {status:'GUARDED_PRODUCTION_POSTFLIGHT_PASS',deployment:d.id,version:a.candidateVersion};
}