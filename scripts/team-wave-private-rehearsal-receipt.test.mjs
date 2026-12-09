import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {prepareCandidateConfig} from './team-wave-candidate-preflight.mjs';
import {CONFIG_SHA,SCOPE} from './team-wave-contract.mjs';
import {REHEARSAL_MODE} from './team-wave-rehearsal-authority.mjs';
import {preparePrivateRehearsalConfig,OMITTED_PRIVATE_BINDINGS} from './team-wave-private-provider-contract.mjs';
import {buildQualifiedRehearsalArtifact} from './team-wave-private-rehearsal-receipt.mjs';
const h='a'.repeat(64),source='b'.repeat(40),tree='c'.repeat(40),hash=b=>createHash('sha256').update(b).digest('hex'),uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function fixture(){
 const run='12',a={schemaVersion:1,mode:REHEARSAL_MODE,source,tree,configSha256:CONFIG_SHA,candidateVersion:uid(1),candidateRun:'11',candidateArtifact:'21',candidateReceiptSha256:h,core:{source,version:uid(2),deployment:uid(3)},evaluator:{source,version:uid(4),deployment:uid(5)},baseline:{version:uid(6),deployment:uid(7)},scope:SCOPE};
 const configBytes=Buffer.from(prepareCandidateConfig(readFileSync('wrangler.jsonc','utf8')).body),cfg=JSON.parse(configBytes);
 const bindings=[{name:'ASSETS',type:'assets'},...cfg.services.map(s=>({name:s.binding,type:'service',service:s.service,entrypoint:s.entrypoint})),...Object.entries(cfg.vars).map(([name,text])=>({name,type:'plain_text',text})),...OMITTED_PRIVATE_BINDINGS.map(([name,type])=>({name,type}))];
 const packageProof={files:[{path:'assets/a.js',bytes:1,sha256:h},{path:'worker.ho-production.js',bytes:2,sha256:h},{path:'wrangler.candidate.json',bytes:3,sha256:CONFIG_SHA}],assetsCount:1,workerSha256:h};
 packageProof.packageManifestSha256=hash(JSON.stringify(packageProof.files));
 const candidate={source,tree,scope:SCOPE,configSha256:CONFIG_SHA,core:a.core,evaluator:a.evaluator,baseline:a.baseline,version:a.candidateVersion,run:a.candidateRun,status:'NONPROMOTING_CANDIDATE_PASS',releaseAuthorized:false,tag:'synthetic',message:'synthetic',bindingInventory:bindings.map(b=>[b.name,b.type]),workerSha256:h,packageManifestSha256:packageProof.packageManifestSha256,sealSha256:h,bundleManifestSha256:h};
 const candidateBytes=Buffer.from(JSON.stringify(candidate,null,2)+'\n');a.candidateReceiptSha256=hash(candidateBytes);
 const prepared=preparePrivateRehearsalConfig({run,source,configBytes,candidateReceipt:candidate,candidateVersion:{id:candidate.version,annotations:{'workers/tag':candidate.tag,'workers/message':candidate.message},resources:{bindings}}});
 const n=prepared.names,privateVersion=uid(8),callerVersion=uid(9),targetDeployment={id:uid(10),versions:[{version_id:privateVersion,percentage:100}]},callerDeployment={id:uid(11),versions:[{version_id:callerVersion,percentage:100}]};
 const target={id:privateVersion,annotations:{'workers/message':n.marker},resources:{bindings:prepared.expectedBindings}},caller={id:callerVersion,annotations:{'workers/message':n.callerMarker},resources:{bindings:[{name:'TARGET',type:'service',service:n.name}]}};
 const providerObserved={target,caller,targetDeployment,callerDeployment,targetPreview:{enabled:false,previews_enabled:false},callerPreview:{enabled:false,previews_enabled:false},scripts:[{id:n.name},{id:n.callerName}],domains:[],routes:[]};
 const p={team:a.baseline,core:a.core,evaluator:a.evaluator},after={pins:structuredClone(p),perimeterSha256:h,scripts:[],domains:[],routes:[]};
 const admissionSha256=hash(JSON.stringify(a,null,2)),shared={run,source,candidateVersion:a.candidateVersion,privateVersion,callerVersion};
 return {authorization:a,run,admissionSha256,candidate,candidateBytes,packageProof,prepared,providerObserved,after,
  roleObservation:{...shared,kind:'TEAM_WAVE_AUTHENTICATED_ROLE_READ_OBSERVATION',status:'ROLE_READS_PASS',realExistingForeignCenterVerified:true,productionBusinessWrites:false,checks:{founderRead:'PASS',managerSelectedCenterRead:'PASS',anonymousDenied:'PASS',foreignCenterDenied:'PASS',staffDenied:'PASS',sessionLogoutAndOldTokenRejection:'PASS',writeDenied:'NOT_RUN'}},
  assetObservation:{...shared,kind:'TEAM_WAVE_EXACT_ASSET_BYTE_OBSERVATION',exactAssetBytes:true,expectedAssets:1,checkedAssets:1,observedAssetManifestSha256:hash(JSON.stringify([packageProof.files[0]]))},
  workerObservation:{...shared,kind:'EXACT_PRIVATE_WORKER_UPLOAD_OBSERVATION',exactWorkerBytes:true,workerSha256:h,packageManifestSha256:packageProof.packageManifestSha256,sealSha256:h},
  boundaryObservation:{...shared,kind:'ACTUAL_PRIVATE_BOUNDARY_NEGATIVE_OBSERVATION',productionBusinessWrites:false,synthetic:false,writeDenialNoEffectVerified:true,checks:{writeDenied:'PASS',otherHostDenied:'PASS',hoDenied:'PASS',tosBoundaryPreserved:'PASS'}},
  transportObservation:{...shared,kind:'ADMITTED_PRIVATE_READ_ONLY_TRANSPORT',authorityBodySha256:admissionSha256,privateIngressVerified:true,callerIngressProtected:true,noCredentialDisclosure:true,productionBusinessWrites:false,synthetic:false},
  cleanupObservation:{...shared,kind:'EXACT_PRIVATE_CLEANUP_OBSERVATION',privateScript:n.name,callerScript:n.callerName,privateDeployment:targetDeployment.id,callerDeployment:callerDeployment.id,privateResourcesRemoved:true,before:structuredClone(p),after:structuredClone(p),beforePerimeterSha256:h}};
}
test('synthetic unit fixture builds only the scoped six sanitized bytes, bound to exact receipt digests',()=>{
 const f=fixture(),r=buildQualifiedRehearsalArtifact(f);
 assert.equal(Object.keys(r.files).length,6);const receipt=JSON.parse(r.files['qualified-rehearsal.json']);assert.equal(hash(r.files['qualified-rehearsal.json']),r.receiptSha256);
 assert.equal(receipt.releaseAuthorized,false);assert.equal(receipt.productionAcceptance,false);
 assert.equal(receipt.checks.writeDenied,'PASS');assert.equal(hash(r.files['access-proof.json']),receipt.privateWorker.accessProofSha256);
 assert.ok(!Buffer.concat(Object.values(r.files)).toString().includes(f.prepared.config.vars.FOUNDER_EMAIL),'no configured identity/var values in public proof');
});
for(const [label,mutate] of [
 ['edited authority',f=>f.admissionSha256='d'.repeat(64)],['candidate receipt mismatch',f=>f.candidateBytes=Buffer.from('{}')],['wrong private target',f=>f.roleObservation.privateVersion=uid(90)],
 ['synthetic transport',f=>f.transportObservation.synthetic=true],['transport does not prove no disclosure',f=>f.transportObservation.noCredentialDisclosure=false],
 ['real foreign Center absent',f=>f.roleObservation.realExistingForeignCenterVerified=false],['old session revocation not proved',f=>f.roleObservation.checks.sessionLogoutAndOldTokenRejection='NOT_RUN'],
 ['boundary not run',f=>f.boundaryObservation.checks.writeDenied='NOT_RUN'],['synthetic boundary',f=>f.boundaryObservation.synthetic=true],['unsafe write proof',f=>f.boundaryObservation.writeDenialNoEffectVerified=false],
 ['missing asset',f=>f.assetObservation.checkedAssets=0],['wrong asset digest',f=>f.assetObservation.observedAssetManifestSha256=h],['wrong upload bytes',f=>f.workerObservation.workerSha256='d'.repeat(64)],
 ['provider drift',f=>f.providerObserved.target.resources.bindings.push({name:'EXTRA',type:'secret_text'})],['cleanup not verified',f=>f.cleanupObservation.privateResourcesRemoved=false],
 ['caller still present',f=>f.after.scripts.push({id:f.prepared.names.callerName})],['serving pin drift',f=>f.after.pins.team.deployment=uid(99)],['perimeter drift',f=>f.after.perimeterSha256='d'.repeat(64)]
])test('qualified receipt refuses '+label,()=>{const f=fixture();mutate(f);assert.throws(()=>buildQualifiedRehearsalArtifact(f));});

import {GREENFIELD_POLICY,GREENFIELD_REHEARSAL_MODE,GREENFIELD_RELEASE_MODE,GREENFIELD_RECEIPT_MODE,GREENFIELD_LIVE_CHECKS,GREENFIELD_DEFERRED,ISOLATED_CHECKS} from './team-wave-greenfield-evidence.mjs';
const greenfieldProof=c=>({kind:'EXACT_BUNDLE_ISOLATED_ACL_PROOF',run:'31',artifact:'32',archiveSha256:c.sealSha256,receiptSha256:c.sealSha256,source:c.source,tree:c.tree,configSha256:c.configSha256,coreSource:c.core.source,coreTree:c.tree,workerSha256:c.workerSha256,packageManifestSha256:c.packageManifestSha256,sealSha256:c.sealSha256,syntheticD1:true,actualCandidateBundle:true,liveProductionRoleChecks:false,providerProof:false,checks:Object.fromEntries(ISOLATED_CHECKS.map(k=>[k,'PASS']))});
const greenfieldChecks=old=>({...old,...Object.fromEntries(GREENFIELD_LIVE_CHECKS.map(k=>[k,'PASS'])),...GREENFIELD_DEFERRED});

function gf(){const f=fixture();f.authorization.mode=GREENFIELD_REHEARSAL_MODE;f.admissionSha256=hash(JSON.stringify(f.authorization,null,2));f.transportObservation.authorityBodySha256=f.admissionSha256;f.isolatedRoleProof=greenfieldProof(f.candidate);Object.assign(f.roleObservation,{kind:'TEAM_WAVE_GREENFIELD_FOUNDER_READ_OBSERVATION',status:'FOUNDER_READS_PASS',identityPolicy:GREENFIELD_POLICY,productionInventoryVerifiedBeforeAfter:true,checks:greenfieldChecks(f.roleObservation.checks)});delete f.roleObservation.realExistingForeignCenterVerified;return f;}
test('Founder-only rehearsal keeps live deferrals separate from the exact isolated ACL proof',()=>{const f=gf(),r=buildQualifiedRehearsalArtifact(f),j=JSON.parse(r.files['qualified-rehearsal.json']),a=JSON.parse(r.files['access-proof.json']);assert.equal(j.mode,GREENFIELD_RECEIPT_MODE);assert.equal(j.checks.staffDenied,GREENFIELD_DEFERRED.staffDenied);assert.equal(j.qualification.realFounderInitialCenterChecks,true);assert.equal(j.qualification.isolatedRoleCenterChecks,true);assert.equal(j.qualification.realRoleCenterChecks,undefined);assert.deepEqual(j.isolatedRoleProof,f.isolatedRoleProof);assert.deepEqual(a.isolatedRoleProof,j.isolatedRoleProof);assert.equal(j.productionAcceptance,false);});
for(const [n,mutate] of [['live Manager mislabelled PASS',f=>f.roleObservation.checks.managerSelectedCenterRead='PASS'],['unverified live inventory',f=>f.roleObservation.productionInventoryVerifiedBeforeAfter=false],['isolated ACL missing',f=>delete f.isolatedRoleProof],['wrong bundle',f=>f.isolatedRoleProof.workerSha256='d'.repeat(64)],['isolated ACL denied check absent',f=>delete f.isolatedRoleProof.checks.managerForeignCenterDenied],['actual boundary absent',f=>f.boundaryObservation.checks.writeDenied='NOT_RUN'],['cleanup absent',f=>f.cleanupObservation.privateResourcesRemoved=false]])test('Founder-only rehearsal rejects '+n,()=>{const f=gf();mutate(f);assert.throws(()=>buildQualifiedRehearsalArtifact(f));});
