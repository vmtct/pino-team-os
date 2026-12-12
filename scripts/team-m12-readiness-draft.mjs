/** PAP-2724: bind the M12 source inventory to the successful exact CI attempt.
 * Draft/evidence intake only. No runtime PASS, provider adapter or release grant.
 * The caller extracts the single provenance entry from the verified GitHub ZIP
 * via a trusted archive reader; this module does not treat the file as package bytes.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {buildSourceInventory,assertDraft,SCOPE} from './team-m12-source-inventory.mjs';
export const PINS=Object.freeze({
 teamSource:'9ea8d76a2a13a018a1f1d8eb34425b2a1651e636',teamTree:'1df54a3c64cac3d775e159d65b9004af78b2db38',
 stagingSource:'cac3bda8a2648f4b5134c84241e0034ea5b1b9e2',coreSource:'fac68a9ac6c4f1d923ad36e8536aa3f9d678522b',coreTree:'861bb50f1b5385da2658549da1801cfb7aecfbd6',
 servingCoreSource:'63eaab0c0c613908047c197d00ff9e6414d5ce5b',
 run:48941059681,artifact:16603255824,branch:'rt-20261211-tw-01-m11-9ea8d76',repo:'vmtct/pino-team-os',repoId:1330753990,
 archiveDigest:'sha256:7dc858304ef186208e130e010a7d95d437414f353d35b19ea30effda0ca3835e'
});
const digest=b=>createHash('sha256').update(b).digest('hex');
const sha=/^[0-9a-f]{40}$/,hex=/^[0-9a-f]{64}$/;
const git=(repo,...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024}).trimEnd();
const exact=(o,keys)=>assert.deepEqual(Object.keys(o).sort(),[...keys].sort());
export function verifyExactCi({run,artifact,archiveBytes,provenanceBytes}){
 const p=PINS;
 assert.equal(run.id,p.run);assert.equal(run.head_sha,p.teamSource);assert.equal(run.head_branch,p.branch);
 assert.equal(run.repository,p.repo);assert.equal(run.headRepository,p.repo);assert.equal(run.actor,'vmtct');
 assert.equal(run.status,'completed');assert.equal(run.conclusion,'success');assert.equal(run.run_attempt,1);
 assert.equal(run.event,'workflow_dispatch');assert.equal(run.path,'.github/workflows/pr-validation.yml');
 assert.equal(artifact.id,p.artifact);assert.equal(artifact.name,'pap659-build-provenance');assert.equal(artifact.expired,false);
 assert.deepEqual(artifact.workflow_run,{id:p.run,repository_id:p.repoId,head_repository_id:p.repoId,head_branch:p.branch,head_sha:p.teamSource});
 assert.equal(artifact.digest,p.archiveDigest);
 assert.ok(Buffer.isBuffer(archiveBytes)&&archiveBytes.length>0&&archiveBytes.length===artifact.size_in_bytes);
 assert.equal('sha256:'+digest(archiveBytes),artifact.digest);
 assert.ok(Buffer.isBuffer(provenanceBytes)&&provenanceBytes.length>0&&provenanceBytes.length<=1024);
 const m=JSON.parse(provenanceBytes.toString('utf8'));exact(m,['schemaVersion','kind','digest']);
 assert.equal(m.schemaVersion,1);assert.equal(m.kind,'NEXT_BUILD_MANIFEST_SHA256');assert.match(m.digest,hex);
 return {run:p.run,attempt:1,source:p.teamSource,tree:p.teamTree,artifact:p.artifact,archiveSha256:artifact.digest.slice(7),provenanceFileSha256:digest(provenanceBytes),buildManifestSha256:m.digest,packageBytes:'NOT_RETAINED_BY_PR_VALIDATION'};
}
export function buildReadinessDraft({teamRepo,coreRepo,...evidence}){
 const base=assertDraft(buildSourceInventory({teamRepo,coreRepo,teamSource:PINS.teamSource,stagingSource:PINS.stagingSource,coreSource:PINS.coreSource,servingCoreSource:PINS.servingCoreSource}));
 assert.equal(base.team.tree,PINS.teamTree);assert.equal(base.core.tree,PINS.coreTree);
 const ci=verifyExactCi(evidence);
 const pathSource=git(teamRepo,'show',PINS.teamSource+':lib/tos-vnext-pathnames.ts');
 const a=pathSource.indexOf('const STATIC_ROUTES = [');const b=pathSource.indexOf('] as const satisfies readonly',a);
 assert.ok(a>=0&&b>a);
 const tos=[{path:'/tos',app:'home'},...Array.from(pathSource.slice(a,b).matchAll(/\{ path: "(\/tos\/[^"]+)", app: "([^"]+)"/g),m=>({path:m[1],app:m[2]}))];
 assert.equal(tos.length,17);assert.equal(new Set(tos.map(x=>x.path)).size,17);
 assert.ok(base.inventory.filter(x=>x.surface==='tos').every(x=>tos.some(t=>t.path===x.path&&t.app===x.app)));
 const sample=base.inventory.find(x=>x.surface==='tos');const pages=[...base.inventory.filter(x=>x.surface!=='tos'),...tos.map(t=>({...sample,...t,sourceDisposition:t.app==='home'?'CANONICAL_HOME_ENTRY':'CANONICAL_STATIC_ENTRY_ACTION_PARITY_PENDING'}))];
 const rows=pages.map(row=>({...row,action:'READ_PAGE',roleScope:row.surface==='ho'?'FOUNDER_CANONICAL_IDENTITY':'SELECTED_CENTER_AND_NATIVE_ROLE',runtimeEvidence:'NOT_RUN',commandEvidence:'REQUIRED_SEPARATELY',admission:'LOCKED_PENDING_RUNTIME_EVIDENCE'}));
 const paths=git(teamRepo,'ls-tree','-r','--name-only',PINS.teamSource,'lib').split(/\r?\n/).filter(f=>/(?:^lib\/(?:bo|ho)-m11-.*contract\.ts$|^lib\/tos-m11-native-.*\.ts$|^lib\/(?:bo-m11-native-be|ho-production-admission|team-m11-shell-admission|tos-m11-canonical-tabs|tos-vnext-pathnames)\.ts$)/.test(f)&&!f.endsWith('.test.ts'));
 const contractSources=paths.map(path=>({path,blob:git(teamRepo,'rev-parse',PINS.teamSource+':'+path)}));
 assert.ok(contractSources.length>=20);assert.ok(contractSources.every(x=>sha.test(x.blob)));
 return assertReadinessDraft({kind:'M12_EXACT_CI_READINESS_DRAFT',schemaVersion:1,scope:SCOPE,base,ci,counts:{ho:33,bo:24,tos:17,pages:74},pages:rows,contractSources,remaining:['IMMUTABLE_EXACT_WORKER_ASSET_PACKAGE','COMPATIBILITY_CORE_SERVING_OR_PROTECTED_TARGET_AND_SCHEMA','PER_CAPABILITY_VERB_ACTION_AND_DOMAIN_EVIDENCE','AUTHENTICATED_THREE_SURFACE_AND_NEGATIVE_ROLE_CENTER_REHEARSAL','PRIVATE_PROVIDER_PERIMETER_CLEANUP_AND_ROLLBACK','EXACT_NATIVE_HOSTED_ADMISSION'],hostedAuthorized:false,productionAcceptance:false,releaseAuthorized:false});
}
export function assertReadinessDraft(x){
 assert.equal(x.kind,'M12_EXACT_CI_READINESS_DRAFT');assert.equal(x.schemaVersion,1);assert.equal(x.scope,SCOPE);
 assertDraft(x.base);assert.equal(x.base.team.source,PINS.teamSource);assert.equal(x.base.team.tree,PINS.teamTree);
 assert.equal(x.ci.run,PINS.run);assert.equal(x.ci.source,PINS.teamSource);assert.equal(x.ci.tree,PINS.teamTree);assert.equal(x.ci.artifact,PINS.artifact);
 assert.equal(x.ci.packageBytes,'NOT_RETAINED_BY_PR_VALIDATION');
 assert.deepEqual(x.counts,{ho:33,bo:24,tos:17,pages:74});assert.equal(x.pages.length,74);
 assert.equal(new Set(x.pages.map(r=>r.surface+':'+r.path)).size,74);
 for(const r of x.pages){assert.equal(r.runtimeEvidence,'NOT_RUN');assert.equal(r.admission,'LOCKED_PENDING_RUNTIME_EVIDENCE');assert.equal(r.commandEvidence,'REQUIRED_SEPARATELY');assert.equal(r.deploymentAdmission,'NONE');assert.equal(r.action,'READ_PAGE');}
 for(const k of ['hostedAuthorized','productionAcceptance','releaseAuthorized'])assert.equal(x[k],false,k);
 return x;
}
