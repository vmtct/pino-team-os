/** PAP-2724: distinguish immutable runtime package from later Core delivery
 * control source. Local-only evidence intake; never authorizes hosted effects.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {verifyM12CoreStagingEvidence} from './team-m12-core-staging-evidence.mjs';
import {prepareM12NativeSmoke} from './team-m12-native-smoke.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const P=Object.freeze({
 main:'60e2ed1fb4f66fd1eabe5be6f405685e59a90d7c',
 localMerge:'5443a36e8202f29eca9635115e5054fe0a6d47d2',
 tree:'4789fb0e85d569f8c1ea0e1e921ac5850389a03f',
 previousMain:'c814c9a06ddf0fb8f7d8f178b9afdd94af3ba3d8',
 runtimeTree:'9eb5b89c434713fa41597ab34c3fa2c167b69e66',
 ci:48988070366,ciWorkflow:333442995,cd:48989194801,cdWorkflow:376009184,
 job:150679564881,artifact:16623495299,archive:'062d40d7c2f12bbf6fe26d866bde97c41ed9b4d19f240d72a462978915c6dd7d',
 release:'831f4937769ed5ede40688e782a285e000a087f3d9cf8354e790e8c9ad4c40aa',
 migration:'20a269b5531e8a3e719c601a4776f5ac48db507c6c58549dfbb035ecb1148800',
 before:'4354c158c695f2ec9b20f3331146821a991a4666f33152ef554b7a5879705ec9',
 after:'5fbbb78467463eb3734dff00ae1f1e89ab94ea08a5d80638a74d38dd166d3aeb',
 previousVersion:'e6144304-ea3d-4fb1-ba9a-b37e66b8e8d1',
 version:'1dc5c561-b48a-473c-95c1-e285c62d07d5',
 repo:'vmtct/pino-core',repoId:1332939115
});
const allowedPaths=[
 '.github/workflows/core-cdv2-m4c-rehearsal.yml','docs/core-cd-v2-operations.md','package.json',
 ...['integrated.node-test','m4b-operator-abi','m4b-operator-abi.node-test','m4c-claimed-operator','m4c-native-admission','m4c-native-inventory','m4c-protected-cloudflare','m4c-protected-runner','m4c-submission-claim','m4c-submission-claim.node-test','native-metadata','native-read','writers'].map(n=>'scripts/production-authority/core-cd-v2-'+n+'.mjs'),
 'scripts/run-ci-core-gates.node-test.mjs'
].sort();
const expectedJobs=['Core governance, migrations and typecheck','Fast feedback (lint, typecheck, reviewer boundary)','Core Vitest shard 1/4','Core Vitest shard 2/4','Core Vitest shard 3/4','Core Vitest shard 4/4','validate'].sort();
function bytes(value,digest,label){
 assert.ok(Buffer.isBuffer(value)&&value.length>0&&value.length<=1024*1024,label);assert.equal(sha(value),digest,label);return value;
}
function nativeRun(run,id,w,event,path){
 assert.equal(run.id,id);assert.equal(run.workflow_id,w);
 assert.equal(run.head_sha,P.main);assert.equal(run.head_branch,'main');
 assert.equal(run.status,'completed');assert.equal(run.conclusion,'success');
 assert.equal(run.event,event);assert.equal(run.path,path);assert.equal(run.run_attempt,1);
 for(const r of [run.repository,run.head_repository]){assert.equal(r.id,P.repoId);assert.equal(r.full_name,P.repo)}
 assert.equal(run.actor.login,'vmtct');assert.equal(run.triggering_actor.login,'vmtct');
}
function verifyControlDelta(coreRepo,commit,mainSha){
 assert.equal(mainSha,P.main);assert.equal(commit.sha,P.main);assert.equal(commit.tree.sha,P.tree);
 assert.deepEqual(commit.parents.map(x=>x.sha),[P.previousMain,P.localMerge]);
 const git=(...args)=>execFileSync('git',['-C',coreRepo,...args],{encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024}).trimEnd();
 assert.equal(git('rev-parse',P.previousMain+'^{tree}'),P.runtimeTree);
 assert.equal(git('rev-parse',P.localMerge+'^{tree}'),P.tree);
 assert.equal(git('merge-base',P.previousMain,P.localMerge),P.previousMain);
 const changed=git('diff','--name-only',P.previousMain,P.localMerge).split(/\r?\n/).sort();
 assert.deepEqual(changed,allowedPaths);
 const old=JSON.parse(git('show',P.previousMain+':package.json'));
 const updated=JSON.parse(git('show',P.localMerge+':package.json'));
 const expected=old.scripts.verify.replace('core-cd-v2-m4a-native-preflight.node-test.mjs && npm test','core-cd-v2-m4a-native-preflight.node-test.mjs scripts/production-authority/core-cd-v2-m4b-operator-abi.node-test.mjs scripts/production-authority/core-cd-v2-m4c-submission-claim.node-test.mjs && npm test');
 assert.notEqual(expected,old.scripts.verify);assert.equal(updated.scripts.verify,expected);
 old.scripts.verify=expected;assert.deepEqual(updated,old);
 return changed;
}
export function verifyM12CoreControlSuccessor({historical,successor,coreRepo,nativeCommit,currentMainSha}){
 const previous=verifyM12CoreStagingEvidence(historical);
 assert.equal(previous.coreMain,P.previousMain);assert.equal(previous.coreTree,P.runtimeTree);
 const changed=verifyControlDelta(coreRepo,nativeCommit,currentMainSha);
 const {mainCi,ciJobs,stagingRun,jobs,artifact,archiveBytes,releaseBytes,migrationBytes,beforeBytes,afterBytes}=successor;
 nativeRun(mainCi,P.ci,P.ciWorkflow,'push','.github/workflows/ci.yml');
 nativeRun(stagingRun,P.cd,P.cdWorkflow,'workflow_run','.github/workflows/candidate-staging-deploy.yml');
 assert.deepEqual(ciJobs.map(j=>j.name).sort(),expectedJobs);
 assert.ok(ciJobs.every(j=>j.status==='completed'&&j.conclusion==='success'));
 assert.equal(jobs.length,1);assert.equal(jobs[0].id,P.job);assert.equal(jobs[0].name,'release');
 assert.equal(jobs[0].status,'completed');assert.equal(jobs[0].conclusion,'success');
 assert.equal(artifact.id,P.artifact);assert.equal(artifact.name,'core-staging-cd-receipts');
 assert.equal(artifact.expired,false);assert.equal(artifact.size_in_bytes,2789);assert.equal(artifact.digest,'sha256:'+P.archive);
 assert.deepEqual(artifact.workflow_run,{id:P.cd,repository_id:P.repoId,head_repository_id:P.repoId,head_branch:'main',head_sha:P.main});
 assert.equal(bytes(archiveBytes,P.archive,'successor archive').length,artifact.size_in_bytes);
 const r=JSON.parse(bytes(releaseBytes,P.release,'successor release receipt'));
 assert.equal(r.kind,'CORE_STAGING_CD_PASS');assert.equal(r.sourceSha,P.main);assert.equal(r.runId,String(P.cd));
 assert.equal(r.previousVersionId,previous.historicalStagingVersion);assert.equal(r.previousVersionId,P.previousVersion);
 assert.equal(r.activeVersionId,P.version);assert.equal(r.trafficPercent,100);assert.equal(r.productionMutation,false);
 const m=JSON.parse(bytes(migrationBytes,P.migration,'successor migration receipt'));
 assert.equal(m.kind,'CORE_STAGING_MIGRATION_PASS');assert.equal(m.sourceSha,P.main);assert.equal(m.runId,String(P.cd));
 assert.equal(m.startingHead,'0221_workforce_staff_current_bank_profile.sql');assert.equal(m.terminalHead,m.startingHead);assert.equal(m.productionMutation,false);
 assert.deepEqual(bytes(beforeBytes,P.before,'migration before'),historical.beforeBytes);
 assert.deepEqual(bytes(afterBytes,P.after,'migration after'),historical.afterBytes);
 return {kind:'M12_CORE_CONTROL_SUCCESSOR_STAGING_EVIDENCE',schemaVersion:1,scope:previous.scope,
  successorInputSha256:previous.successorInputSha256,teamSource:previous.teamSource,
  coreRuntimeTree:P.runtimeTree,corePreviousMain:P.previousMain,coreControlSource:P.main,coreControlTree:P.tree,
  controlChangedPaths:changed,mainCiRun:P.ci,stagingRun:P.cd,artifact:P.artifact,archiveSha256:P.archive,
  historicalStagingVersion:P.version,migrationCount:previous.migrationCount,migrationManifestSha256:previous.migrationManifestSha256,
  qualification:'CONTROL_SUCCESSOR_STAGING_RECEIPT_PASS',currentProviderServingVerified:false,
  coreProductionCompatibilityVerified:false,providerQualification:false,protectedSmoke:'NOT_RUN',
  hostedAuthorized:false,productionAcceptance:false,releaseAuthorized:false,sendable:false};
}
export function prepareM12StagingQualifiedSmoke({evidence,identities,centerId,foreignCenterId}){
 const qualification=verifyM12CoreControlSuccessor(evidence);
 const plan=prepareM12NativeSmoke({inputBytes:evidence.historical.inputBytes,identities,centerId,foreignCenterId});
 assert.equal(plan.scope,qualification.scope);assert.equal(plan.sourceOnly,true);
 assert.equal(plan.hostedAuthorized,false);assert.equal(plan.releaseAuthorized,false);
 return {kind:'M12_STAGING_QUALIFIED_OFFLINE_SMOKE_PLAN',schemaVersion:1,qualification,plan,
  providerQualification:false,protectedSmoke:'NOT_RUN',hostedAuthorized:false,productionAcceptance:false,releaseAuthorized:false,sendable:false};
}
