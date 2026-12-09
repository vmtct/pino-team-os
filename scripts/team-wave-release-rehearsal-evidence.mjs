/** PAP-2606: consume only the exact qualified producer's immutable sanitized
 * artifact. This reader has no deployment, authentication or release action.
 * Provider absence, live authority, recovery and postflight capability are
 * verified separately by the protected release caller. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {RELEASE_REPO,parseWaveReleaseAuthority} from './team-wave-production-journal.mjs';
import {REHEARSAL_WORKFLOW,REHEARSAL_ARTIFACT,assertCompletedRehearsalAuthority} from './team-wave-rehearsal-authority.mjs';
import {assertPrivateRehearsalReceiptStructure} from './team-wave-receipt-guard.mjs';
import {ROUTES} from './team-wave-contract.mjs';
import {GREENFIELD_POLICY,isGreenfieldAuthority,assertGreenfieldLiveChecks,assertIsolatedRoleProof} from './team-wave-greenfield-evidence.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const files=['qualified-rehearsal.json','config-delta.json','provider-binding-proof.json','asset-proof.json','access-proof.json','cleanup-proof.json'];
const digests=['configDeltaSha256','providerBindingProofSha256','assetProofSha256','accessProofSha256','cleanupProofSha256'];
const id=/^[1-9][0-9]*$/,sha=/^[0-9a-f]{40}$/;
const max=32*1024*1024;
function getId(v){assert.match(String(v),id);return String(v);}
function exact(o,ks){assert.ok(o&&typeof o==='object'&&!Array.isArray(o));assert.deepEqual(Object.keys(o).sort(),[...ks].sort());}
function read(b){assert.ok(Buffer.isBuffer(b)&&b.length>0&&b.length<=max);const text=new TextDecoder('utf-8',{fatal:true}).decode(b);const j=JSON.parse(text);assert.equal(text,JSON.stringify(j,null,2)+'\n','noncanonical receipt bytes');return j;}
function verifyMetadata({a,repo,run,issue,artifacts}){
 assert.equal(repo.full_name,RELEASE_REPO);
 assert.equal(getId(run.repository.id),getId(repo.id));assert.equal(getId(run.head_repository.id),getId(repo.id));
 const p=assertCompletedRehearsalAuthority({run,issue,release:a});
 assert.equal(artifacts.total_count,1);assert.equal(artifacts.artifacts?.length,1);
 const art=artifacts.artifacts[0];assert.equal(getId(art.id),a.rehearsalArtifact);assert.equal(art.name,REHEARSAL_ARTIFACT);assert.equal(art.expired,false);
 assert.match(art.digest,/^sha256:[0-9a-f]{64}$/);assert.ok(Number.isSafeInteger(art.size_in_bytes)&&art.size_in_bytes>0&&art.size_in_bytes<=max);
 assert.equal(getId(art.workflow_run?.id),a.rehearsalRun);assert.equal(art.workflow_run.head_sha,a.source);assert.equal(art.workflow_run.head_branch,'main');
 assert.equal(getId(art.workflow_run.repository_id),getId(repo.id));assert.equal(getId(art.workflow_run.head_repository_id),getId(repo.id));
 return {p,art};
}
function verifyProofs({a,candidate,receipt,bytes,packageProof,isolatedRoleProof}){
 const q=receipt.privateWorker;
 // These are actual artifact bytes, not values selected from a release issue.
 const proofs={};
 for(let i=1;i<files.length;i++){
  assert.equal(hash(bytes[files[i]]),q[digests[i-1]],'evidence digest mismatch');
  const p=read(bytes[files[i]]);
  assert.equal(p.schemaVersion,1);assert.equal(p.run,a.rehearsalRun);assert.equal(p.source,a.source);assert.equal(p.candidateVersion,a.candidateVersion);assert.equal(p.privateVersion,q.version);
  proofs[files[i]]=p;
 }
 const c=proofs['config-delta.json'],b=proofs['provider-binding-proof.json'],assets=proofs['asset-proof.json'],access=proofs['access-proof.json'],cleanup=proofs['cleanup-proof.json'];
 assert.equal(c.kind,'PRIVATE_REHEARSAL_CONFIG_DELTA');assert.equal(c.configSha256,a.configSha256);assert.equal(c.workerSha256,candidate.workerSha256);assert.equal(c.packageManifestSha256,candidate.packageManifestSha256);
 assert.deepEqual(c.allowedDelta,['script-name','disable-public-ingress','omit-unneeded-effect-bindings','credential-free-read-only-caller']);assert.equal(c.productionConfigChanged,false);
 const omitted=[['NOTION_TOKEN','secret_text'],['PINO_STAFF_PASSWORD_EMAIL','send_email'],['SCHEDULE_E2E_SECRET','secret_text']];
 const sort=x=>[...x].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'));
 assert.deepEqual(sort(c.omittedBindings),sort(omitted));
 assert.deepEqual(sort(candidate.bindingInventory.filter(x=>omitted.some(o=>o[0]===x[0]))),sort(omitted));
 assert.equal(b.kind,'PRIVATE_REHEARSAL_PROVIDER_BINDING_PROOF');assert.equal(b.script,q.name);assert.equal(b.deployment,q.deployment);assert.equal(b.callerScript,q.callerName);assert.equal(b.callerVersion,q.callerVersion);
 assert.deepEqual(sort(b.bindingInventory),sort(candidate.bindingInventory.filter(x=>!omitted.some(o=>o[0]===x[0]))));assert.equal(b.providerBindingsVerified,true);assert.equal(b.privateIngressAbsent,true);assert.equal(b.callerIngressProtected,true);
 assert.equal(assets.kind,'PRIVATE_REHEARSAL_ASSET_PROOF');assert.equal(assets.packageManifestSha256,candidate.packageManifestSha256);assert.equal(assets.workerSha256,candidate.workerSha256);assert.equal(assets.exactWorkerBytes,true);assert.equal(assets.exactAssetBytes,true);
 assert.equal(packageProof.packageManifestSha256,candidate.packageManifestSha256);assert.equal(packageProof.workerSha256,candidate.workerSha256);
 assert.ok(Array.isArray(packageProof.files)&&packageProof.files.length>2);assert.equal(hash(JSON.stringify(packageProof.files)),candidate.packageManifestSha256);
 const expected=packageProof.files.filter(f=>f.path.startsWith('assets/'));assert.ok(expected.length>0);assert.equal(expected.length,packageProof.assetsCount);
 assert.equal(assets.expectedAssets,expected.length);assert.equal(assets.checkedAssets,expected.length);assert.equal(assets.observedAssetManifestSha256,hash(JSON.stringify(expected)),'observed asset digest must cover the sealed manifest');
 assert.equal(access.kind,'PRIVATE_REHEARSAL_ACCESS_PROOF');assert.equal(access.authorizedReadOnlyTransport,true);assert.equal(access.productionBusinessWrites,false);assert.equal(access.noCredentialDisclosure,true);
 if(isGreenfieldAuthority(a)){
  assert.equal(access.identityPolicy,GREENFIELD_POLICY);assert.equal(access.realFounderInitialCenterChecks,true);assert.equal(access.productionInventoryVerifiedBeforeAfter,true);assert.equal(access.isolatedRoleCenterChecks,true);
  assertIsolatedRoleProof(isolatedRoleProof,candidate);assert.deepEqual(access.isolatedRoleProof,isolatedRoleProof,'isolated ACL receipt differs from trusted archive');assert.deepEqual(receipt.isolatedRoleProof,isolatedRoleProof);assertGreenfieldLiveChecks(access.checks);
  assert.ok(!Object.hasOwn(access,'realRoleCenterChecks'));assert.ok(!Object.hasOwn(access,'realExistingForeignCenterVerified'));
 }else{assert.equal(access.realExistingForeignCenterVerified,true);assert.equal(access.realRoleCenterChecks,true);assert.ok(!Object.hasOwn(access,'identityPolicy'));assert.ok(!Object.hasOwn(access,'isolatedRoleProof'));}
 assert.deepEqual(access.checks,receipt.checks);
 assert.equal(cleanup.kind,'PRIVATE_REHEARSAL_CLEANUP_PROOF');assert.equal(cleanup.privateScript,q.name);assert.equal(cleanup.callerScript,q.callerName);assert.equal(cleanup.privateResourcesRemoved,true);assert.equal(cleanup.productionPinsUnchanged,true);
 assert.deepEqual(cleanup.before,{team:a.baseline,core:a.core,evaluator:a.evaluator});assert.deepEqual(cleanup.after,cleanup.before);
}
export async function readTrustedQualifiedRehearsal({authorization,candidate,packageProof,isolatedRoleProof,io}){
 const a=parseWaveReleaseAuthority(JSON.stringify(authorization,null,2)).authorization;
 for(const f of [io?.requestJson,io?.readArchive,io?.readZipEntries])assert.equal(typeof f,'function');
 const get=p=>io.requestJson(RELEASE_REPO,p);
 const load=async()=>{
  const [repo,run,artifacts]=await Promise.all([get(''),get('/actions/runs/'+a.rehearsalRun),get('/actions/runs/'+a.rehearsalRun+'/artifacts?per_page=100')]);
  assert.match(run.head_sha,sha);
  const match=new RegExp('^'+REHEARSAL_WORKFLOW+' #([1-9][0-9]*) @ '+run.head_sha+'$').exec(run.display_title);assert.ok(match);
  const issue=await get('/issues/'+match[1]);assert.equal(getId(issue.number),match[1]);
  return verifyMetadata({a,repo,run,issue,artifacts});
 };
 const first=await load(),zip=await io.readArchive(RELEASE_REPO,a.rehearsalArtifact);
 assert.ok(Buffer.isBuffer(zip)&&zip.length===first.art.size_in_bytes&&'sha256:'+hash(zip)===first.art.digest,'rehearsal archive digest mismatch');
 const bytes=await io.readZipEntries(zip,files);exact(bytes,files);
 const receipt=read(bytes[files[0]]);
 assert.equal(hash(bytes[files[0]]),a.rehearsalReceiptSha256);
 assert.equal(receipt.schemaVersion,1);assert.equal(receipt.kind,'TEAM_WAVE_PRIVATE_QUALIFIED_REHEARSAL');assert.equal(receipt.status,'QUALIFIED_PRIVATE_REHEARSAL_PASS');assert.equal(receipt.run,a.rehearsalRun);
 assert.equal(receipt.candidateReceiptSha256,a.candidateReceiptSha256);assert.equal(receipt.version,a.candidateVersion);
 for(const k of ['source','tree','scope','configSha256','core','evaluator','baseline'])assert.deepEqual(receipt[k],a[k]);
 assert.equal(receipt.bundleManifestSha256,candidate.bundleManifestSha256);assert.deepEqual(receipt.routes,ROUTES);
 assert.equal(receipt.trafficChanged,false);assert.equal(receipt.productionBusinessWrites,false);assert.equal(receipt.publicPreviewEnabled,false);
 if(isGreenfieldAuthority(a))assertGreenfieldLiveChecks(receipt.checks);
 else for(const k of ['founderRead','managerSelectedCenterRead','anonymousDenied','foreignCenterDenied','staffDenied'])assert.equal(receipt.checks?.[k],'PASS',k);
 for(const k of ['writeDenied','otherHostDenied','hoDenied','tosBoundaryPreserved'])assert.equal(receipt.checks?.[k],'PASS',k);
 // Check receipt structure only. This is NOT independent live provider
 // absence or release capability: those checks still gate promotion.
 assertPrivateRehearsalReceiptStructure({authorization:a,candidate,rehearsal:receipt});
 verifyProofs({a,candidate,receipt,bytes,packageProof,isolatedRoleProof});
 const last=await load();assert.deepEqual(last.p,first.p);assert.equal(last.art.digest,first.art.digest);assert.equal(last.art.size_in_bytes,first.art.size_in_bytes);
 return {rehearsal:receipt,rehearsalBytes:bytes[files[0]],provenance:{rehearsalRun:a.rehearsalRun,rehearsalArtifact:a.rehearsalArtifact,rehearsalReceiptSha256:hash(bytes[files[0]])},rehearsalTrusted:true,liveProviderAbsenceVerified:false,promotionAuthorized:false,productionAcceptance:false};
}
