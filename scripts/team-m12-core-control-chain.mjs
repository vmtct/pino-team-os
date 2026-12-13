/** PAP-2724: exact delivery-control continuation after the first qualified
 * successor. Historical evidence only; no provider or hosted admission.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {verifyM12CoreControlSuccessor} from './team-m12-core-control-successor.mjs';
import {prepareM12NativeSmoke} from './team-m12-native-smoke.mjs';
const ROOT={main:'60e2ed1fb4f66fd1eabe5be6f405685e59a90d7c',tree:'4789fb0e85d569f8c1ea0e1e921ac5850389a03f',version:'1dc5c561-b48a-473c-95c1-e285c62d07d5'};
const HOPS=[
 {main:'b9417e43df80e747a34bb5af8c23cb25e6245bad',branch:'e819bf50dae5814f397f544e94a36f0702c468ce',tree:'3f0d9782e86c6abc7704c375bb79ec4461b170ab',
  ci:48994930886,cd:48996104886,job:150701564778,artifact:16625956231,size:2795,
  archive:'4045fafe5306578754465fc578a6b13e8f34ede474defa9217a3965d4b2c0618',release:'143eb2995fe7dd55f6a22459ce903fc144a1936ae1c817520ee0086ea0f2a1a0',migration:'05d2e4360b67c67ae0446d91431d1da0a2734fdb63b35c4e68e2486864a2cc20',
  version:'03b98c35-d3ed-4f87-8e1f-527ade0a5813',paths:['.github/workflows/core-cdv2-m4c-user-auth-check.yml','scripts/production-authority/core-cd-v2-integrated.node-test.mjs','scripts/production-authority/core-cd-v2-writers.mjs']},
 {main:'ab573137554aefafeed5e3f8c4af855ee85167f5',branch:'aab7a6b0ce75b5def3b820f1cedf10b7d1832bab',tree:'a5fe6beddc06798c2a2f4a07210619d29896220f',
  ci:49043363108,cd:49044395209,job:150858144428,artifact:16646353939,size:2790,
  archive:'e44930bf5e8a03bae347583a27afb1a112016f231635c1f30febd7185b6ab848',release:'ea414ced6418e768235803fae314690640aaf232f1af65d9d578d109b49c0bc1',migration:'d6a9891176ebd3525340017f2e55192c4730174e7d47cb31da4b8a9761d06da3',
  version:'11ac1c38-897a-4e83-968b-98cd1fe5026e',paths:['docs/core-cd-v2-operations.md',...['m4c-claimed-operator','m4c-custody-signer','m4c-native-admission','m4c-protected-runner','m4c-submission-claim.node-test'].map(n=>'scripts/production-authority/core-cd-v2-'+n+'.mjs')]},
 {main:'8cac487065d0e4ac8222e1b2024d5549b7658807',branch:'36efdb03886a8f9335281661229785802df4a298',tree:'e54a366cacde2be4c7aaf045787e17cf7b715765',
  ci:49046088476,cd:49047105746,job:150867059964,artifact:16647534051,size:2788,
  archive:'aa7dc36e513d9c4070b4beb4666f8c6a26c3993bb2ed10ae8b68f1c017d9f1aa',release:'defca47cd072b5cfc12e8c6720f36e56a3d8ee4c006148deced99c7adb84ec41',migration:'d60b90a6cb6c11c0ff4ec1df98707c7aedef6303551df36303188955b923d9ea',
  version:'0e81ddd0-d620-4f21-abdf-34ebe77316b4',paths:['.github/workflows/core-cdv2-m4c-policy-review.yml','scripts/production-authority/core-cd-v2-integrated.node-test.mjs','scripts/production-authority/core-cd-v2-writers.mjs']},
 {
  main: '5f93c0fa8bedfa9c0a865b43561e99fb02fb306d',
  branch: 'd9486f3dbfbc55d5fdf5ca242b4d134a16824138',
  tree: 'bc469454112d81ffb34ee6c45591e3c98ab1271d',
  ci: 49052418002, cd: 49053380546, job: 150887455884, artifact: 16650975686, size: 2788,
  archive: '798d472e2f98b1d30e57fcbef9f9a574c2f84cee852a83c80f71cdbec4f30718',
  release: '14644490a9c6ec3b5caaf82769aacb7cf18bd421d881e7e4822059a01c184e6a',
  migration: '03cb3583817ad95465face433510ffdbfb8cba64e173237f89135f2cf4dd17f0',
  version: 'ae44e4fb-910b-4f64-be03-d8f9406a1e34',
  paths: [
   '.github/workflows/core-cdv2-m4c-scoped-qualification.yml',
   'scripts/production-authority/core-cd-v2-integrated.node-test.mjs',
   'scripts/production-authority/core-cd-v2-writers.mjs'
  ]
 },
 {
  main: '4ff8d6f6fbd2ee72533cfb155a7dc6c77e80525b',
  branch: '3ee3631a3f01a1625c9b377851c0e8671b9b19d2',
  tree: '2a1a47e883b057f2cd383757a5543ab33a7282e3',
  squashMerge: true,
  ci: 49062551414, cd: 49063559743, job: 150920540876, artifact: 16654937749, size: 2787,
  archive: '58aaac3a1a1f426e627be6cc725e117f4cac47c5ce5c5eb74a68c2b876d1bc29',
  release: '6676e58a932ccc49724f775d9f3596bee0333e49804195134f71d16f2480fbbb',
  migration: '0bfd3aee1cf31d30aa7d5d9f65e70124c53371a1587d8aa4e3f89ede7667aa45',
  version: 'c1aeaf50-bd19-4743-9c0c-df2d3b3dafb4',
  paths: [
   '.github/workflows/core-cdv2-m4c-scoped-qualification.yml',
   'scripts/production-authority/core-cd-v2-integrated.node-test.mjs'
  ]
 },
 {
  main: 'd48dc7f8c5055f6171eb525c26993e4cdf03c0da',
  branch: 'caf305b14a3c88a3200c05cca3fa604a6ac79115',
  tree: '551359e34a0dababc69fd28ed8e96df7084314c3',
  squashMerge: true,
  ci: 49074597483, cd: 49075530979, job: 150958561713, artifact: 16659589830, size: 2787,
  archive: '88e8a6f132672d0afdab5c72467d4345e0d6bdd8a78b12f06412eaa508758683',
  release: 'dad073448d8cf3dc91062ea970b0dba5ff7d49cb3dd84087fac79f036c063849',
  migration: 'a527e30a90fa397f5d4820ff36d5a0a1134e7c010084138e937dbbe0d3223196',
  version: '68dc5a9e-4377-4f53-a5a5-59effa91914b',
  paths: [
   'scripts/production-authority/core-cd-v2-m4c-custody-signer.mjs',
   'scripts/production-authority/core-cd-v2-m4c-submission-claim.node-test.mjs'
  ]
 },
 {
  main: 'ffe0671d37aee7f5c4a205e01e12ff3d5519eeff',
  branch: 'b63a12a7ec7dc9ae28e2dd11c44247a94c6aa8f6',
  branchCommits: ['77db108f178d910ba33c6cb7fb3d8c10d3d174d1','b63a12a7ec7dc9ae28e2dd11c44247a94c6aa8f6'],
  tree: '1783c9cd25b5a4ed3f2f878a8d60d3d0cd7639ff',
  squashMerge: true,
  ci: 49080499593, cd: 49081326911, job: 150976786039, artifact: 16662407381, size: 2787,
  archive: 'ea23c55cb202da6dec44a8d3b48189785321c76ec4440498b96a07cb3ef9f2a1',
  release: '097bf150e129eae0f9bdbad62c5a5e7f079e055ab23a0e06176e031baa10ea57',
  migration: 'a6dc84dbeb0442d6dfd4bc21baf7a7c9b121e3be3c512bd63b14f9854b28eb50',
  version: '3b47cabe-71b3-4320-b7a5-e379c087c3a7',
  paths: [
   'docs/core-cd-v2-operations.md',
   'scripts/production-authority/core-cd-v2-m4c-custody-transport.mjs',
   'scripts/production-authority/core-cd-v2-m4c-submission-claim.node-test.mjs'
  ]
 }
];
export const M12_CORE_CONTROL_SOURCE = HOPS.at(-1).main;
export const M12_CORE_CONTROL_HOP_COUNT = HOPS.length;
const REPO_ID=1332939115,REPO='vmtct/pino-core';
const EXPECTED_JOBS=['Core governance, migrations and typecheck','Fast feedback (lint, typecheck, reviewer boundary)','Core Vitest shard 1/4','Core Vitest shard 2/4','Core Vitest shard 3/4','Core Vitest shard 4/4','validate'].sort();
const MIGRATION_HEAD='0221_workforce_staff_current_bank_profile.sql';
const NO_AUTHORITY=Object.freeze({currentProviderServingVerified:false,coreProductionCompatibilityVerified:false,providerQualification:false,protectedSmoke:'NOT_RUN',hostedAuthorized:false,productionAcceptance:false,releaseAuthorized:false,sendable:false});
function exactBytes(v,digest,label){assert.ok(Buffer.isBuffer(v)&&v.length>0&&v.length<=1024*1024,label);assert.equal(createHash('sha256').update(v).digest('hex'),digest,label);return v}
function nativeRun(r,h,k){
 assert.equal(r.id,h[k]);assert.equal(r.workflow_id,k==='ci'?333442995:376009184);
 assert.equal(r.event,k==='ci'?'push':'workflow_run');assert.equal(r.path,k==='ci'?'.github/workflows/ci.yml':'.github/workflows/candidate-staging-deploy.yml');
 assert.equal(r.head_sha,h.main);assert.equal(r.head_branch,'main');assert.equal(r.run_attempt,1);assert.equal(r.status,'completed');assert.equal(r.conclusion,'success');
 assert.equal(r.actor.login,'vmtct');assert.equal(r.triggering_actor.login,'vmtct');
 for(const x of [r.repository,r.head_repository]){assert.equal(x.id,REPO_ID);assert.equal(x.full_name,REPO)}
}
function verifyHopLineage(h,p,repo){
 const git=(...a)=>execFileSync('git',['-C',repo,...a],{encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024}).trimEnd();
 const expectedParents=h.squashMerge?[p.main]:[p.main,h.branch];
 assert.deepEqual(git('show','-s','--format=%P',h.main).split(' '),expectedParents);
 assert.equal(git('rev-parse',h.main+'^{tree}'),h.tree);
 const branchCommits=h.branchCommits??[h.branch];
 assert.equal(branchCommits.at(-1),h.branch);
 const rows=git('rev-list','--reverse','--parents',p.main+'..'+h.branch).split(/\r?\n/);
 assert.deepEqual(rows,branchCommits.map((sha,i)=>sha+' '+(i===0?p.main:branchCommits[i-1])));
 assert.equal(git('rev-parse',p.main+'^{tree}'),p.tree);assert.equal(git('rev-parse',h.branch+'^{tree}'),h.tree);
 assert.deepEqual(git('diff','--name-only',p.main,h.branch).split(/\r?\n/).sort(),[...h.paths].sort());
 return {main:h.main,tree:h.tree,version:h.version,branchCommits:[...branchCommits],changedPaths:[...h.paths].sort()};
}
// Local Git only: explicitly separate from native receipt-chain qualification.
export function verifyM12CoreControlLineage({coreRepo,currentMainSha}){
 assert.equal(currentMainSha,M12_CORE_CONTROL_SOURCE);
 let previous=ROOT;const hops=[];
 for(const hop of HOPS){previous=verifyHopLineage(hop,previous,coreRepo);hops.push(previous)}
 return {kind:'M12_CORE_CONTROL_LOCAL_LINEAGE',qualification:'LOCAL_GIT_LINEAGE_ONLY',coreControlSource:previous.main,coreControlTree:previous.tree,controlHops:hops,...NO_AUTHORITY};
}
function verifyHop(x,h,p,repo){
 assert.equal(x.nativeCommit.sha,h.main);
 assert.equal(x.nativeCommit.tree.sha,h.tree);
 const expectedParents = h.squashMerge ? [p.main] : [p.main, h.branch];
 assert.deepEqual(x.nativeCommit.parents.map(v => v.sha), expectedParents);
 verifyHopLineage(h,p,repo);
 nativeRun(x.mainCi,h,'ci');nativeRun(x.stagingRun,h,'cd');
 assert.deepEqual(x.ciJobs.map(j=>j.name).sort(),EXPECTED_JOBS);assert.ok(x.ciJobs.every(j=>j.status==='completed'&&j.conclusion==='success'));
 assert.equal(x.jobs.length,1);const j=x.jobs[0];assert.equal(j.id,h.job);assert.equal(j.name,'release');assert.equal(j.status,'completed');assert.equal(j.conclusion,'success');
 const a=x.artifact;assert.equal(a.id,h.artifact);assert.equal(a.name,'core-staging-cd-receipts');assert.equal(a.expired,false);assert.equal(a.size_in_bytes,h.size);assert.equal(a.digest,'sha256:'+h.archive);
 assert.deepEqual(a.workflow_run,{id:h.cd,repository_id:REPO_ID,head_repository_id:REPO_ID,head_branch:'main',head_sha:h.main});
 assert.equal(exactBytes(x.archiveBytes,h.archive,'archive').length,h.size);
 const r=JSON.parse(exactBytes(x.releaseBytes,h.release,'release')),m=JSON.parse(exactBytes(x.migrationBytes,h.migration,'migration'));
 assert.equal(r.kind,'CORE_STAGING_CD_PASS');assert.equal(r.sourceSha,h.main);assert.equal(r.runId,String(h.cd));assert.equal(r.previousVersionId,p.version);assert.equal(r.activeVersionId,h.version);assert.equal(r.trafficPercent,100);assert.equal(r.productionMutation,false);
 assert.equal(m.kind,'CORE_STAGING_MIGRATION_PASS');assert.equal(m.sourceSha,h.main);assert.equal(m.runId,String(h.cd));assert.equal(m.startingHead,MIGRATION_HEAD);assert.equal(m.terminalHead,MIGRATION_HEAD);assert.equal(m.productionMutation,false);
 for(const [mode,v,d] of [['before',x.beforeBytes,'4354c158c695f2ec9b20f3331146821a991a4666f33152ef554b7a5879705ec9'],['after',x.afterBytes,'5fbbb78467463eb3734dff00ae1f1e89ab94ea08a5d80638a74d38dd166d3aeb']]){
  const g=JSON.parse(exactBytes(v,d,mode));assert.equal(g.kind,'STAGING_CD_MIGRATION_GUARD');assert.equal(g.mode,mode);assert.equal(g.result,'PASS');assert.equal(g.ledgerCount,219);assert.equal(g.sourceCount,219);assert.equal(g.ledgerHead,MIGRATION_HEAD);assert.equal(g.sourceHead,MIGRATION_HEAD);assert.deepEqual(g.pending,[]);assert.equal(g.manifestSha256,'88f9e3963d167f5b4dbf6be69cb0b57f060b7df96b24509f2d84e3b69b87b67b')
 }
 return {main:h.main,tree:h.tree,version:h.version,ci:h.ci,cd:h.cd,artifact:h.artifact,archiveSha256:h.archive,changedPaths:[...h.paths].sort()};
}
export function verifyM12CoreControlChain({first,successors,coreRepos,currentMainSha}){
 assert.equal(currentMainSha,M12_CORE_CONTROL_SOURCE);assert.equal(first.currentMainSha,ROOT.main);
 const initial=verifyM12CoreControlSuccessor(first);
 assert.equal(initial.coreControlSource,ROOT.main);assert.equal(initial.coreControlTree,ROOT.tree);assert.equal(initial.historicalStagingVersion,ROOT.version);
 assert.equal(successors.length,HOPS.length);assert.equal(coreRepos.length,HOPS.length);
 let previous=ROOT;const hops=[];
 for(let i=0;i<HOPS.length;i++){previous=verifyHop(successors[i],HOPS[i],previous,coreRepos[i]);hops.push(previous)}
 return {kind:'M12_CORE_CONTROL_CHAIN_STAGING_EVIDENCE',schemaVersion:1,scope:initial.scope,successorInputSha256:initial.successorInputSha256,teamSource:initial.teamSource,coreRuntimeTree:initial.coreRuntimeTree,initialControl:initial,controlHops:hops,coreControlSource:previous.main,coreControlTree:previous.tree,historicalStagingVersion:previous.version,mainCiRun:previous.ci,stagingRun:previous.cd,artifact:previous.artifact,migrationCount:initial.migrationCount,migrationManifestSha256:initial.migrationManifestSha256,qualification:'CONTROL_CHAIN_STAGING_RECEIPT_PASS',...NO_AUTHORITY};
}
export function prepareM12ControlChainSmoke({evidence,identities,centerId,foreignCenterId}){
 const qualification=verifyM12CoreControlChain(evidence);
 const plan=prepareM12NativeSmoke({inputBytes:evidence.first.historical.inputBytes,identities,centerId,foreignCenterId});
 assert.equal(plan.scope,qualification.scope);assert.equal(plan.sourceOnly,true);assert.equal(plan.hostedAuthorized,false);assert.equal(plan.releaseAuthorized,false);
 return {kind:'M12_CONTROL_CHAIN_OFFLINE_SMOKE_PLAN',schemaVersion:1,qualification,plan,...NO_AUTHORITY};
}
