import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CONFIG_SHA,SCOPE,ROUTES} from './team-wave-contract.mjs';
import {RELEASE_REPO,parseWaveReleaseAuthority} from './team-wave-production-journal.mjs';
import {REHEARSAL_MODE,REHEARSAL_TITLE,REHEARSAL_WORKFLOW,REHEARSAL_PATH,REHEARSAL_ARTIFACT,parseWaveRehearsalAuthority,assertActiveRehearsalAuthority,rehearsalRefFromRelease,parseCandidateEvidenceReference} from './team-wave-rehearsal-authority.mjs';
import {readTrustedQualifiedRehearsal} from './team-wave-release-rehearsal-evidence.mjs';
const sha='a'.repeat(40),tree='b'.repeat(40),digest='c'.repeat(64),uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const hash=b=>createHash('sha256').update(b).digest('hex'),canonical=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const keys=['config-delta.json','provider-binding-proof.json','asset-proof.json','access-proof.json','cleanup-proof.json'];
const digestKeys=['configDeltaSha256','providerBindingProofSha256','assetProofSha256','accessProofSha256','cleanupProofSha256'];
function fixture(){
 const a={schemaVersion:1,mode:'RELEASE_TEAM_WAVE_WORKFORCE_READ_V1_PRIVATE_REHEARSAL',source:sha,tree,configSha256:CONFIG_SHA,candidateVersion:uuid(1),candidateRun:'11',candidateArtifact:'21',candidateReceiptSha256:digest,rehearsalRun:'12',rehearsalArtifact:'22',rehearsalReceiptSha256:digest,core:{source:sha,version:uuid(3),deployment:uuid(4)},evaluator:{source:sha,version:uuid(5),deployment:uuid(6)},baseline:{version:uuid(7),deployment:uuid(8)},scope:SCOPE};
 const omitted=[['NOTION_TOKEN','secret_text'],['PINO_STAFF_PASSWORD_EMAIL','send_email'],['SCHEDULE_E2E_SECRET','secret_text']];
 const kept=[['ASSETS','assets'],['PINO_WORKFORCE_CORE','service']];
 const files=[{path:'assets/pap659-build-provenance.json',bytes:1,sha256:digest},{path:'worker.ho-production.js',bytes:2,sha256:digest},{path:'wrangler.candidate.json',bytes:3,sha256:CONFIG_SHA}];
 const packageProof={files,assetsCount:1,workerSha256:digest,packageManifestSha256:hash(JSON.stringify(files))};
 const candidate={version:a.candidateVersion,baseline:a.baseline,packageManifestSha256:packageProof.packageManifestSha256,workerSha256:digest,sealSha256:digest,releaseAuthorized:false,bindingInventory:[...kept,...omitted],bundleManifestSha256:digest};
 const q={name:'pino-team-os-rehearsal-12',version:uuid(9),deployment:uuid(10),callerName:'pino-team-os-rehearsal-12-caller',callerVersion:uuid(11)};
 const checks=Object.fromEntries(['founderRead','managerSelectedCenterRead','anonymousDenied','foreignCenterDenied','staffDenied','writeDenied','otherHostDenied','hoDenied','tosBoundaryPreserved'].map(k=>[k,'PASS']));
 const qualify=Object.fromEntries(['privateIngressAbsent','callerIngressProtected','exactWorkerBytes','exactAssetBytes','providerBindingsVerified','authorizedReadOnlyTransport','realRoleCenterChecks','productionPinsUnchanged','privateResourcesRemoved','noCredentialDisclosure'].map(k=>[k,true]));
 const shared={schemaVersion:1,run:'12',source:sha,candidateVersion:a.candidateVersion,privateVersion:q.version};
 const before={team:a.baseline,core:a.core,evaluator:a.evaluator};
 const proofs=[
 {...shared,kind:'PRIVATE_REHEARSAL_CONFIG_DELTA',configSha256:CONFIG_SHA,workerSha256:digest,packageManifestSha256:packageProof.packageManifestSha256,allowedDelta:['script-name','disable-public-ingress','omit-unneeded-effect-bindings','credential-free-read-only-caller'],omittedBindings:omitted,productionConfigChanged:false},
 {...shared,kind:'PRIVATE_REHEARSAL_PROVIDER_BINDING_PROOF',script:q.name,deployment:q.deployment,callerScript:q.callerName,callerVersion:q.callerVersion,bindingInventory:kept,providerBindingsVerified:true,privateIngressAbsent:true,callerIngressProtected:true},
 {...shared,kind:'PRIVATE_REHEARSAL_ASSET_PROOF',packageManifestSha256:packageProof.packageManifestSha256,workerSha256:digest,exactWorkerBytes:true,exactAssetBytes:true,checkedAssets:1,expectedAssets:1,observedAssetManifestSha256:hash(JSON.stringify([files[0]]))},
 {...shared,kind:'PRIVATE_REHEARSAL_ACCESS_PROOF',authorizedReadOnlyTransport:true,realExistingForeignCenterVerified:true,realRoleCenterChecks:true,productionBusinessWrites:false,noCredentialDisclosure:true,checks},
 {...shared,kind:'PRIVATE_REHEARSAL_CLEANUP_PROOF',privateScript:q.name,callerScript:q.callerName,privateResourcesRemoved:true,productionPinsUnchanged:true,before,after:structuredClone(before)}
 ];
 const receipt={schemaVersion:1,kind:'TEAM_WAVE_PRIVATE_QUALIFIED_REHEARSAL',status:'QUALIFIED_PRIVATE_REHEARSAL_PASS',mode:'ISOLATED_PRIVATE_WORKER_QUALIFIED_ONLY',run:'12',source:sha,tree,scope:SCOPE,configSha256:CONFIG_SHA,core:a.core,evaluator:a.evaluator,baseline:a.baseline,candidateReceiptSha256:a.candidateReceiptSha256,version:a.candidateVersion,bundleManifestSha256:digest,packageManifestSha256:packageProof.packageManifestSha256,workerSha256:digest,sealSha256:digest,trafficChanged:false,deploymentChanged:false,productionBusinessWrites:false,publicPreviewEnabled:false,productionAcceptance:false,releaseAuthorized:false,productionPostflightRequired:true,recoveryRequired:true,routes:ROUTES,checks,privateWorker:q,qualification:qualify};
 const repo={full_name:RELEASE_REPO,id:10};
 const issue={number:42,title:REHEARSAL_TITLE,state:'closed',user:{login:'vmtct'},body:JSON.stringify(rehearsalRefFromRelease(a),null,2)};
 const run={id:12,name:REHEARSAL_WORKFLOW,path:REHEARSAL_PATH,display_title:REHEARSAL_WORKFLOW+' #42 @ '+sha,repository:repo,head_repository:repo,head_branch:'main',head_sha:sha,event:'issues',run_attempt:1,status:'completed',conclusion:'success',actor:{login:'vmtct'},triggering_actor:{login:'vmtct'}};
 const f={a,candidate,packageProof,proofs,receipt,repo,issue,run,reads:[],mutateOnRead:false,bytes:null,zip:Buffer.from('synthetic-immutable-archive'),artifacts:null};
 f.reseal=()=>{f.bytes={};keys.forEach((k,i)=>{f.bytes[k]=canonical(proofs[i]);q[digestKeys[i]]=hash(f.bytes[k]);});f.bytes['qualified-rehearsal.json']=canonical(receipt);a.rehearsalReceiptSha256=hash(f.bytes['qualified-rehearsal.json']);};
 f.reseal();
 f.artifacts={total_count:1,artifacts:[{id:22,name:REHEARSAL_ARTIFACT,expired:false,digest:'sha256:'+hash(f.zip),size_in_bytes:f.zip.length,workflow_run:{id:12,head_sha:sha,head_branch:'main',repository_id:10,head_repository_id:10}}]};
 const io={requestJson:async(repo,p)=>{assert.equal(repo,RELEASE_REPO);f.reads.push(p);if(!p)return structuredClone(f.repo);if(p==='/actions/runs/12')return structuredClone(f.run);if(p==='/actions/runs/12/artifacts?per_page=100')return structuredClone(f.artifacts);if(p==='/issues/42')return structuredClone(f.issue);throw Error('unexpected request');},readArchive:async(repo,id)=>{assert.equal(repo,RELEASE_REPO);assert.equal(id,'22');return f.zip;},readZipEntries:async()=>{if(f.mutateOnRead)f.issue.body+=' ';return f.bytes;}};
 f.load=()=>readTrustedQualifiedRehearsal({authorization:a,candidate,packageProof,io});
 return f;
}
test('rehearsal authority does not require future run or artifact IDs and cannot authorize promotion',()=>{
 const f=fixture(),ref=rehearsalRefFromRelease(f.a),body=JSON.stringify(ref,null,2);
 assert.equal(ref.mode,REHEARSAL_MODE);assert.equal(Object.hasOwn(ref,'rehearsalRun'),false);assert.deepEqual(parseCandidateEvidenceReference(ref),ref);
 assert.deepEqual(parseWaveRehearsalAuthority(body).authorization,ref);
 assert.throws(()=>parseWaveReleaseAuthority(body));assert.throws(()=>parseWaveRehearsalAuthority(body+' '));
 const issue={...f.issue,state:'open'},run={...f.run,status:'in_progress'},event={action:'opened',repository:{full_name:RELEASE_REPO},issue};
 assert.deepEqual(assertActiveRehearsalAuthority({event,run,issue,main:sha,tree}).authorization,ref);
 assert.deepEqual(assertActiveRehearsalAuthority({event,run:{...run,name:run.display_title},issue,main:sha,tree}).authorization,ref);
 assert.throws(()=>assertActiveRehearsalAuthority({event,run:{...run,name:'other'},issue,main:sha,tree}));
 assert.throws(()=>assertActiveRehearsalAuthority({event,run:{...run,run_attempt:2},issue,main:sha,tree}));
});
test('reads exact rehearsal artifact, all five bound observations, and sealed asset manifest without live promotion claims',async()=>{
 const f=fixture(),r=await f.load();assert.equal(r.rehearsalTrusted,true);assert.equal(r.liveProviderAbsenceVerified,false);assert.equal(r.promotionAuthorized,false);assert.equal(r.productionAcceptance,false);
 assert.equal(f.reads.filter(x=>x==='/issues/42').length,2);
});
for(const [name,mutate] of [
 ['rerun',f=>f.run.run_attempt=2],['wrong actor',f=>f.run.actor.login='other'],['wrong workflow',f=>f.run.path='other.yml'],['failed run',f=>f.run.conclusion='failure'],['edited issue',f=>f.issue.body+=' '],['expired artifact',f=>f.artifacts.artifacts[0].expired=true],['extra artifact',f=>f.artifacts.total_count=2],['changed archive',f=>f.zip=Buffer.from('different')],['extra file',f=>f.bytes.extra=canonical({})],['changed receipt',f=>f.bytes['qualified-rehearsal.json']=canonical({})],['edited proof bytes',f=>f.bytes['asset-proof.json']=canonical({})],['provider authority drift',f=>{f.proofs[1].bindingInventory.push(['NOTION_TOKEN','secret_text']);f.reseal();}],['missing asset observation',f=>{f.proofs[2].observedAssetManifestSha256=digest;f.reseal();}],['local synthetic only',f=>{f.receipt.qualification.realRoleCenterChecks=false;f.reseal();}],['cleanup not proven',f=>{f.proofs[4].privateResourcesRemoved=false;f.reseal();}],['authority changes after download',f=>f.mutateOnRead=true]
])test('qualified evidence rejects '+name,async()=>{const f=fixture();mutate(f);await assert.rejects(f.load());});
