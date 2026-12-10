/** PAP-2606 — Founder-only Greenfield evidence policy.
 * The full-role policy remains unchanged. Isolated synthetic ACL proof is
 * exact-bundle evidence, never a live role/Center, provider or browser PASS. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
export const GREENFIELD_POLICY='GREENFIELD_FOUNDER_ONLY';
export const GREENFIELD_REHEARSAL_MODE='REHEARSE_TEAM_WAVE_WORKFORCE_READ_V1_GREENFIELD_FOUNDER_ONLY_PRIVATE_ONLY';
export const GREENFIELD_RELEASE_MODE='RELEASE_TEAM_WAVE_WORKFORCE_READ_V1_GREENFIELD_FOUNDER_ONLY_PRIVATE_REHEARSAL';
export const GREENFIELD_RECEIPT_MODE='ISOLATED_PRIVATE_WORKER_GREENFIELD_FOUNDER_ONLY_QUALIFIED_ONLY';
export const isGreenfieldAuthority=a=>[GREENFIELD_REHEARSAL_MODE,GREENFIELD_RELEASE_MODE].includes(a?.mode);
export const GREENFIELD_LIVE_CHECKS=Object.freeze(['founderRead','anonymousDenied','founderInitialCenterRead','founderEmptyTermWeeks','sessionLogoutAndOldTokenRejection']);
export const GREENFIELD_DEFERRED=Object.freeze({managerSelectedCenterRead:'DEFERRED_NO_ACTIVE_IDENTITY',foreignCenterDenied:'DEFERRED_NO_ACTIVE_IDENTITY_OR_FOREIGN_CENTER',staffDenied:'DEFERRED_NO_ACTIVE_IDENTITY',weeklyRead:'NOT_APPLICABLE_NO_TERM_WEEK'});
export const ISOLATED_CHECKS=Object.freeze(['edgeHostBridge','founderContext','managerSelectedCenter','managerForeignCenterDenied','anonymousDenied','staffContextDenied','staffWeeklyDenied','founderWeekly','managerWeekly','managerForeignWeeklyDenied','managerBootstrapScoped','managerGlobalWeeks','managerForeignGlobalWeeksDenied','hoDenied','tosCrossHostDenied','asset405Preserved','managerWriteDenied','noAssignmentWrite','founderAvailabilitySSR','managerAvailabilitySSR','anonymousAvailabilityRedirect','hoAvailabilityDenied','founderAssignmentsSSR','managerAssignmentsSSR','anonymousAssignmentsRedirect','hoAssignmentsDenied','packageAsset']);
const digest=/^[0-9a-f]{64}$/,sha=/^[0-9a-f]{40}$/,id=/^[1-9][0-9]*$/;
const hash=b=>createHash('sha256').update(b).digest('hex');
const shape=(o,keys)=>{assert.ok(o&&typeof o==='object'&&!Array.isArray(o));assert.deepEqual(Object.keys(o).sort(),[...keys].sort());};
export function assertGreenfieldLiveChecks(checks){
 for(const k of GREENFIELD_LIVE_CHECKS)assert.equal(checks?.[k],'PASS',k);
 for(const [k,v] of Object.entries(GREENFIELD_DEFERRED))assert.equal(checks?.[k],v,k+' must not be represented as live PASS');
}
export function makeIsolatedRoleProof({candidateAuthority:ca,receiptBytes}){
 assert.ok(Buffer.isBuffer(receiptBytes)&&receiptBytes.length>0&&receiptBytes.length<=1024*1024);
 const r=JSON.parse(receiptBytes.toString('utf8'));
 assert.equal(r.kind,'TEAM_WAVE_LOCAL_EXACT_BUNDLE_REHEARSAL');assert.equal(r.status,'LOCAL_EXACT_BUNDLE_PASS');
 assert.equal(r.actualCandidateBundle,true);assert.equal(r.syntheticD1,true);
 for(const k of ['providerMutation','releaseAuthorized','providerBindingProof','browserVisualAcceptance','assetProviderSemanticsVerified'])assert.equal(r[k],false,k);
 const proof={kind:'EXACT_BUNDLE_ISOLATED_ACL_PROOF',run:ca.proof.run,artifact:ca.proof.receiptArtifact.id,archiveSha256:ca.proof.receiptArtifact.sha256,receiptSha256:hash(receiptBytes),source:r.source,tree:r.tree,configSha256:r.configSha256,coreSource:r.coreSource,coreTree:r.coreTree,workerSha256:r.workerSha256,packageManifestSha256:r.packageManifestSha256,sealSha256:ca.proof.sealSha256,syntheticD1:true,actualCandidateBundle:true,liveProductionRoleChecks:false,providerProof:false,checks:r.checks};
 assertIsolatedRoleProof(proof,{source:ca.source,tree:ca.tree,configSha256:ca.configSha256,core:ca.core,...ca.proof});
 assert.equal(proof.coreTree,ca.proof.coreTree);
 return proof;
}
export function assertIsolatedRoleProof(p,candidate){
 shape(p,['kind','run','artifact','archiveSha256','receiptSha256','source','tree','configSha256','coreSource','coreTree','workerSha256','packageManifestSha256','sealSha256','syntheticD1','actualCandidateBundle','liveProductionRoleChecks','providerProof','checks']);
 assert.equal(p.kind,'EXACT_BUNDLE_ISOLATED_ACL_PROOF');assert.match(p.run,id);assert.match(p.artifact,id);
 for(const k of ['archiveSha256','receiptSha256','configSha256','workerSha256','packageManifestSha256','sealSha256'])assert.match(p[k],digest,k);
 for(const k of ['source','tree','coreSource','coreTree'])assert.match(p[k],sha,k);
 for(const k of ['source','tree','configSha256','workerSha256','packageManifestSha256','sealSha256'])assert.equal(p[k],candidate[k],k);
 assert.equal(p.coreSource,candidate.core.source);assert.equal(p.syntheticD1,true);assert.equal(p.actualCandidateBundle,true);
 assert.equal(p.liveProductionRoleChecks,false);assert.equal(p.providerProof,false);
 shape(p.checks,ISOLATED_CHECKS);for(const k of ISOLATED_CHECKS)assert.equal(p.checks[k],'PASS',k);
 return true;
}
