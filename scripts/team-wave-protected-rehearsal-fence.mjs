/** PAP-2606. Offline policy guard, not deployment or firewall authority.
 * A 0% version is selectable through an override and is not private by itself.
 * Independently acquire provider/rule observations before invoking these checks.
 */
import assert from 'node:assert/strict';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const sha=/^[a-f0-9]{64}$/;
const hosts=['bo.pinohouse.art','join.pinohouse.art','tos.pinohouse.art'];
const marker=/^PINO_TEAM_WAVE_REHEARSAL:[a-f0-9]{40}:[1-9][0-9]*:1:[a-f0-9-]{36}$/;
function pin(p){assert.match(p.version,uuid);assert.match(p.deployment,uuid);}
function single(d,version){return d?.versions?.length===1&&d.versions[0].version_id===version&&d.versions[0].percentage===100;}
function mixed(d,old,candidate){
 return d?.versions?.length===2&&d.versions.some(v=>v.version_id===old&&v.percentage===100)&&d.versions.some(v=>v.version_id===candidate&&v.percentage===0);
}
function own(d,previous,a){return !!d&&d.id!==a.baseline.deployment&&previous?.id===a.baseline.deployment&&d.annotations?.['workers/message']===a.marker&&mixed(d,a.baseline.version,a.candidateVersion)&&single(previous,a.baseline.version);}
export function assertRehearsalPlan(a){
 pin(a.baseline);assert.match(a.candidateVersion,uuid);assert.notEqual(a.candidateVersion,a.baseline.version);
 assert.match(a.marker,marker);assert.ok(a.marker.endsWith(':'+a.candidateVersion));
 for(const k of ['candidateReceiptSha256','edgeRuleSha256','ingressInventorySha256','isolationProofSha256'])assert.match(a[k],sha,k);
 assert.equal(a.mode,'PROTECTED_ZERO_PERCENT_REHEARSAL_ONLY');
 assert.equal(a.ordinaryTrafficPercent,100);
 assert.equal(a.candidateTrafficPercent,0);
 assert.equal(a.releaseAuthorized,false);
}
export function assertIsolationSnapshot(a,o){
 assertRehearsalPlan(a);
 assert.equal(o.edgeRuleSha256,a.edgeRuleSha256);
 assert.equal(o.ingressInventorySha256,a.ingressInventorySha256);
 assert.equal(o.isolationProofSha256,a.isolationProofSha256);
 assert.deepEqual([...o.teamPublicHosts].sort(),hosts);
 assert.equal(o.workersDev,false);assert.equal(o.previewUrls,false);
 assert.equal(o.teamRoutes,0);assert.equal(o.unexpectedIngress,0);
 assert.equal(o.incomingServiceBindings,0);assert.equal(o.dispatchNamespaceBindings,0);
 for(const k of ['edgeRuleEnabled','allExternalOverrideHeadersGuarded','headerTruncationFailsClosed','duplicateHeadersDenied','authenticatedQaTransportVerified','normalTrafficUnchanged','negativeFromIndependentEgress','overridePhaseBeforeSelection','noVersionOverrideForwarding','noQaResponseCacheLeak'])assert.equal(o[k],true,k);
 assert.equal(o.productionBusinessWrites,false);
}
export function assertBeforeAdmission(a,o){
 assertIsolationSnapshot(a,o);
 assert.equal(o.current?.id,a.baseline.deployment);
 assert.ok(single(o.current,a.baseline.version),'baseline drift');
 assert.equal(o.unresolvedRecovery,false);
 assert.equal(o.exactIssueAuthority,true);
}
export function assertRehearsalDeployment(a,o){
 assertIsolationSnapshot(a,o);
 assert.ok(own(o.current,o.previous,a),'wrong 0% deployment or ancestry');
 assert.equal(o.exactIssueAuthority,true);
 assert.equal(o.candidateObservedVersion,a.candidateVersion,'actual request version not verified');
 assert.equal(o.normalObservedVersion,a.baseline.version);
}
export function decideRehearsalRestore(a,current,previous,expectedAdmissionId){
 try{assertRehearsalPlan(a);}catch{return 'REFUSE';}
 if(current?.id===a.baseline.deployment&&single(current,a.baseline.version))return 'NOOP';
 if(own(current,previous,a)&&(!expectedAdmissionId||current.id===expectedAdmissionId))return 'RESTORE';
 return 'REFUSE';
}
export function assertRestored(a,o,admissionId,restoreMarker){
 assertRehearsalPlan(a);assert.match(admissionId,uuid);
 assert.match(restoreMarker,/^PINO_TEAM_WAVE_REHEARSAL_RESTORE:[a-f0-9]{40}:[1-9][0-9]*:1:[a-f0-9-]{36}$/);
 assert.equal(restoreMarker,a.marker.replace('PINO_TEAM_WAVE_REHEARSAL:','PINO_TEAM_WAVE_REHEARSAL_RESTORE:'),'restore ownership drift');
 assert.notEqual(o.current.id,a.baseline.deployment);assert.notEqual(o.current.id,admissionId);
 assert.ok(single(o.current,a.baseline.version),'restored baseline not exclusive');
 assert.equal(o.current.annotations?.['workers/message'],restoreMarker);
 assert.equal(o.previous.id,admissionId);
 assert.ok(mixed(o.previous,a.baseline.version,a.candidateVersion));
 assert.equal(o.previous.annotations?.['workers/message'],a.marker);
 assert.equal(o.normalObservedVersion,a.baseline.version);
 assert.equal(o.candidateOverrideObservedVersion,a.baseline.version,'candidate still selectable');
 assert.equal(o.productionBusinessWrites,false);
 return {status:'REHEARSAL_BASELINE_RESTORED',baseline:{version:a.baseline.version,deployment:o.current.id},releaseAuthorized:false};
}