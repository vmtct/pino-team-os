import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {buildReadinessDraft,assertReadinessDraft,verifyExactCi,PINS} from './team-m12-readiness-draft.mjs';
const dir=process.env.M12_EVIDENCE_DIR;
const evidence={...JSON.parse(readFileSync(join(dir,'ci-metadata.json'),'utf8')),archiveBytes:readFileSync(join(dir,'provenance.zip')),provenanceBytes:readFileSync(join(dir,'pap659-build-provenance.json'))};
const draft=buildReadinessDraft({teamRepo:process.env.M12_TEAM_REPO,coreRepo:process.env.M12_CORE_REPO,...evidence});
test('PAP-2724 exact successful CI provenance and all 74 static pages are pinned; no runtime admission',()=>{
 assert.equal(draft.ci.run,PINS.run);assert.equal(draft.ci.packageBytes,'NOT_RETAINED_BY_PR_VALIDATION');
 assert.equal(draft.pages.filter(r=>r.surface==='tos').length,17);
 for(const path of ['/tos','/tos/shift/schedule','/tos/station/tv','/tos/training/certificates'])assert.ok(draft.pages.some(r=>r.path===path));
 assert.equal(draft.pages.find(r=>r.path==='/bo/parents').candidateBlob,'67bd86ce7999c41dba3cdc7845db882877cede2c');
});
test('PAP-2724 reject wrong CI attempt, source, archive digest, expired artifact, or old pilot scope',()=>{
 for(const mutate of [x=>x.run.head_sha='0'.repeat(40),x=>x.run.run_attempt=2,x=>x.run.conclusion='failure',x=>x.artifact.expired=true,x=>x.artifact.workflow_run.head_sha='0'.repeat(40),x=>x.artifact.digest='sha256:'+'0'.repeat(64)]){
  const x={...evidence,run:structuredClone(evidence.run),artifact:structuredClone(evidence.artifact)};mutate(x);assert.throws(()=>verifyExactCi(x));
 }
 assert.throws(()=>verifyExactCi({...evidence,archiveBytes:Buffer.from('wrong')}));
 for(const mutate of [x=>x.scope='workforce-read-v1',x=>x.releaseAuthorized=true,x=>x.hostedAuthorized=true,x=>x.productionAcceptance=true,x=>x.ci.packageBytes='QUALIFIED',x=>x.pages[0].runtimeEvidence='PASS',x=>x.pages[0].admission='READY',x=>x.pages.pop()]){
  const x=structuredClone(draft);mutate(x);assert.throws(()=>assertReadinessDraft(x));
 }
});
test('PAP-2724 retain exact source-only evidence draft',()=>{if(process.env.M12_WRITE_DRAFT==='1')writeFileSync(join(dir,'m12-exact-ci-readiness-draft.json'),JSON.stringify(draft,null,2)+'\n',{flag:'wx'});});
