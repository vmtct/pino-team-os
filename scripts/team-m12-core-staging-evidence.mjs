/** PAP-2724: bind the successor package to exact, historical Core Staging CD
 * evidence. This is not a current provider serving check or release authority.
 * The caller supplies native GitHub metadata and bytes from a trusted archive
 * reader. Never substitute the old pilot receipt or mutate the sealed inputs.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const sha=b=>createHash('sha256').update(b).digest('hex');
const P=Object.freeze({
 input:'e08f129d7f89ce5adc43c0270715c57de9c2792e7bedcc74ea3eeafa94250094',
 team:'ce922500bf1a3643056724ec532de23beb2a26e7',
 core:'c814c9a06ddf0fb8f7d8f178b9afdd94af3ba3d8',
 tree:'9eb5b89c434713fa41597ab34c3fa2c167b69e66',
 repo:'vmtct/pino-core',repoId:1332939115,
 ci:48954370610,ciWorkflow:333442995,cd:48955360112,cdWorkflow:376009184,
 job:150571965182,artifact:16608663850,archive:'0d0f7d2e148347d3da2c154fcd201b14f2739e868667cf4266f5e88b1e93ed84',
 release:'81ea92b246feb25cce92680d8a5f4512a531af9e8b9629fb0417524b2756441f',
 migration:'1d667efdef1954c17c0df518be41c4e371280706dfa35c2673a2fa7fb258d58f',
 before:'4354c158c695f2ec9b20f3331146821a991a4666f33152ef554b7a5879705ec9',
 after:'5fbbb78467463eb3734dff00ae1f1e89ab94ea08a5d80638a74d38dd166d3aeb',
 version:'e6144304-ea3d-4fb1-ba9a-b37e66b8e8d1',
 previous:'e6da4412-beaf-44c1-9d71-8db919224b1c',
 migrationHead:'0221_workforce_staff_current_bank_profile.sql',
 migrationManifest:'88f9e3963d167f5b4dbf6be69cb0b57f060b7df96b24509f2d84e3b69b87b67b'
});
function exactBytes(bytes,digest,name,max=1024*1024){
 assert.ok(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=max,name);
 assert.equal(sha(bytes),digest,name);return bytes;
}
function nativeRun(run,id,workflow,event,path){
 assert.equal(run.id,id);assert.equal(run.workflow_id,workflow);
 assert.equal(run.head_sha,P.core);assert.equal(run.head_branch,'main');
 assert.equal(run.status,'completed');assert.equal(run.conclusion,'success');
 assert.equal(run.run_attempt,1);assert.equal(run.event,event);assert.equal(run.path,path);
 for(const r of [run.repository,run.head_repository]){
  assert.equal(r.id,P.repoId);assert.equal(r.full_name,P.repo);
 }
 assert.equal(run.actor.login,'vmtct');assert.equal(run.triggering_actor.login,'vmtct');
}
function migrationGuard(bytes,digest,mode){
 const g=JSON.parse(exactBytes(bytes,digest,mode));
 assert.equal(g.kind,'STAGING_CD_MIGRATION_GUARD');assert.equal(g.mode,mode);
 assert.equal(g.ledgerCount,219);assert.equal(g.sourceCount,219);
 assert.equal(g.ledgerHead,P.migrationHead);assert.equal(g.sourceHead,P.migrationHead);
 assert.deepEqual(g.pending,[]);assert.equal(g.manifestSha256,P.migrationManifest);
 assert.equal(g.result,'PASS');return g;
}

export function verifyM12CoreStagingEvidence({inputBytes,mainCi,stagingRun,jobs,artifact,archiveBytes,releaseBytes,migrationBytes,beforeBytes,afterBytes}){
 const input=JSON.parse(exactBytes(inputBytes,P.input,'sealed successor inputs'));
 assert.equal(input.kind,'M12_EXACT_SUCCESSOR_REHEARSAL_INPUTS');
 assert.equal(input.scope,'ho-bo-tos-mvp-v1');assert.equal(input.team.source,P.team);
 assert.equal(input.core.main,P.core);assert.equal(input.core.tree,P.tree);
 assert.equal(input.core.mainCiRun,P.ci);assert.equal(input.core.stagingRun,P.cd);
 assert.equal(input.coreStagingQualification,'PENDING_NATIVE_RUN_READBACK');
 for(const k of ['hostedAuthorized','releaseAuthorized','productionAcceptance','sendable'])assert.equal(input[k],false,k);
 nativeRun(mainCi,P.ci,P.ciWorkflow,'push','.github/workflows/ci.yml');
 nativeRun(stagingRun,P.cd,P.cdWorkflow,'workflow_run','.github/workflows/candidate-staging-deploy.yml');
 assert.ok(Array.isArray(jobs)&&jobs.length===1);
 assert.equal(jobs[0].id,P.job);assert.equal(jobs[0].name,'release');
 assert.equal(jobs[0].status,'completed');assert.equal(jobs[0].conclusion,'success');
 assert.equal(artifact.id,P.artifact);assert.equal(artifact.name,'core-staging-cd-receipts');
 assert.equal(artifact.expired,false);assert.equal(artifact.size_in_bytes,2789);
 assert.equal(artifact.digest,'sha256:'+P.archive);
 assert.deepEqual(artifact.workflow_run,{id:P.cd,repository_id:P.repoId,head_repository_id:P.repoId,head_branch:'main',head_sha:P.core});
 assert.equal(exactBytes(archiveBytes,P.archive,'native artifact archive').length,artifact.size_in_bytes);
 const release=JSON.parse(exactBytes(releaseBytes,P.release,'staging release receipt'));
 assert.equal(release.kind,'CORE_STAGING_CD_PASS');assert.equal(release.sourceSha,P.core);
 assert.equal(release.runId,String(P.cd));assert.equal(release.previousVersionId,P.previous);
 assert.equal(release.activeVersionId,P.version);assert.equal(release.trafficPercent,100);
 assert.equal(release.productionMutation,false);
 const migration=JSON.parse(exactBytes(migrationBytes,P.migration,'staging migration receipt'));
 assert.equal(migration.kind,'CORE_STAGING_MIGRATION_PASS');assert.equal(migration.sourceSha,P.core);
 assert.equal(migration.runId,String(P.cd));assert.equal(migration.startingHead,P.migrationHead);
 assert.equal(migration.terminalHead,P.migrationHead);assert.equal(migration.productionMutation,false);
 migrationGuard(beforeBytes,P.before,'before');
 migrationGuard(afterBytes,P.after,'after');
 return {schemaVersion:1,kind:'M12_CORE_STAGING_EVIDENCE',scope:input.scope,
  successorInputSha256:P.input,teamSource:P.team,coreMain:P.core,coreTree:P.tree,
  mainCiRun:P.ci,stagingRun:P.cd,stagingReleaseJob:P.job,artifact:P.artifact,archiveSha256:P.archive,
  receiptSha256:{release:P.release,migration:P.migration,before:P.before,after:P.after},
  historicalStagingVersion:P.version,historicalTrafficPercent:100,migrationCount:219,
  migrationManifestSha256:P.migrationManifest,qualification:'HISTORICAL_STAGING_CD_RECEIPT_PASS',
  currentProviderServingVerified:false,coreProductionCompatibilityVerified:false,
  protectedSmoke:'NOT_RUN',providerQualification:false,hostedAuthorized:false,
  productionAcceptance:false,releaseAuthorized:false,sendable:false};
}
