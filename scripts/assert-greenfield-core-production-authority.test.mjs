import assert from 'node:assert/strict';
import test from 'node:test';
import {PIN,verifyRequest,verifyProvider,verifyReceipt,readReceipt} from './assert-greenfield-core-production-authority.mjs';
import {readFileSync} from 'node:fs';
const bindings=[
 {name:'PINO_GREENFIELD_INGRESS_MODE',type:'plain_text',text:'OPEN'},
 {name:'DB',type:'d1',database_id:PIN.db},
 {name:'MEDIA',type:'r2_bucket',bucket_name:'pino-media'},
 {name:'MEMBER_MEDIA',type:'r2_bucket',bucket_name:'pino-member-media-cutover-pap1017'},
 {name:'STAFF_DOCUMENTS',type:'r2_bucket',bucket_name:'pino-staff-documents-cutover-pap1017'},
];
function live(){return {deployments:{deployments:[
 {id:PIN.deployment,annotations:{'workers/message':PIN.marker},versions:[{version_id:PIN.version,percentage:100}]},
 {id:PIN.heldDeployment,versions:[{version_id:PIN.heldVersion,percentage:100}]}
]},version:{id:PIN.version,resources:{bindings:structuredClone(bindings)}}};}
test('explicit current greenfield authority pins',()=>{
 const args=[PIN.core,PIN.deployment,String(PIN.issue),String(PIN.run)];
 verifyRequest(args);
 for(let i=0;i<args.length;i++){const bad=args.slice();bad[i]='drift';assert.throws(()=>verifyRequest(bad),/HOLD/)}
 assert.throws(()=>verifyRequest([...args,'extra']),/HOLD/);
});
test('exact live provider pins accept no change',()=>verifyProvider(live()));
for(const [label,mutate] of [
 ['wrong deployment',x=>x.deployments.deployments[0].id='other'],
 ['wrong marker',x=>x.deployments.deployments[0].annotations['workers/message']='other'],
 ['split traffic',x=>x.deployments.deployments[0].versions.push({version_id:PIN.heldVersion,percentage:0})],
 ['held traffic',x=>x.deployments.deployments[0].versions[0].version_id=PIN.heldVersion],
 ['predecessor drift',x=>x.deployments.deployments[1].id='other'],
 ['held ingress',x=>x.version.resources.bindings[0].text='HOLD'],
 ['D1 drift',x=>x.version.resources.bindings[1].database_id='other'],
 ['R2 drift',x=>x.version.resources.bindings[3].bucket_name='other'],
 ['duplicate binding',x=>x.version.resources.bindings.push(x.version.resources.bindings[0])],
])test('reject '+label,()=>{const x=live();mutate(x);assert.throws(()=>verifyProvider(x),/HOLD/)});
test('actual protected archive fixture verifies immutable receipt when supplied', {skip:!process.env.PINO_GREENFIELD_TEST_ARCHIVE},()=>{
 const r=readReceipt(readFileSync(process.env.PINO_GREENFIELD_TEST_ARCHIVE));
 verifyReceipt(r);
 for(const mutate of [
 x=>x.productionHold=true,x=>x.knownDeployment='other',
 x=>x.promotion.attempt.manifestSha256='other',x=>x.promotion.armReceipt.attemptSha256='other',
 x=>x.promotion.readback.candidateTraffic=50,x=>x.postflight.foreignKeyViolations=1,
 x=>x.postflight.authenticatedPostflightVerified=true,x=>x.releaseComplete=true,
 ]){const bad=structuredClone(r);mutate(bad);assert.throws(()=>verifyReceipt(bad),/HOLD/)}
});

function receipt(){
 return {kind:'PINO_GREENFIELD_PROTECTED_REOPEN_V1',status:'OPEN_SERVING_AWAITING_AUTHENTICATED_POSTFLIGHT',phase:'postflight',ingressState:'OPEN_VERIFIED',productionHold:false,uploadAttempted:false,promotionAttempted:true,knownVersion:PIN.version,knownDeployment:PIN.deployment,
  promotion:{status:'SERVING_OPEN_VERSION_VERIFIED',attempt:{kind:'PINO_GREENFIELD_OPEN_PROMOTION_ATTEMPT_V1',coreSha:PIN.core,manifestSha256:PIN.manifest,runId:PIN.run,issueNumber:PIN.issue,authorizationBodySha256:PIN.body,candidateVersion:PIN.version,ingressMode:'OPEN',predecessor:{version:PIN.heldVersion,deployment:PIN.heldDeployment},marker:PIN.marker,recoveryOf:{issueNumber:2410,runId:47989876668}},armReceipt:{status:'DURABLE_PROMOTION_ATTEMPT_VERIFIED',attemptSha256:PIN.armDigest,issueNumber:PIN.issue,commentId:PIN.armComment,bodySha256:PIN.armBody},readback:{status:'SERVING_OPEN_VERSION_VERIFIED',coreSha:PIN.core,manifestSha256:PIN.manifest,versionId:PIN.version,deploymentId:PIN.deployment,deploymentMarker:PIN.marker,ingressMode:'OPEN',candidateTraffic:100,bindingsMatchHeldExceptIngress:true,liveAndPreviewPerimeterObserved:true}},
  postflight:{status:'OPEN_PROVIDER_INTEGRITY_VERIFIED',migrationCount:219,quickCheck:'ok',foreignKeyViolations:0,temporaryRebuildTables:0,authenticatedPostflightVerified:false},
  authenticatedPostflightRequired:true,releaseAuthorized:false,reopenAuthorized:false,rollbackAuthorized:false,deleteAuthorized:false,deployable:false,releaseComplete:false};
}
test('receipt state and authority boundaries are tested even without hosted archive',()=>{
 verifyReceipt(receipt());
 for(const mutate of [x=>x.productionHold=true,x=>x.knownDeployment='other',x=>x.promotion.attempt.manifestSha256='other',x=>x.promotion.armReceipt.attemptSha256='other',x=>x.promotion.readback.candidateTraffic=50,x=>x.postflight.foreignKeyViolations=1,x=>x.postflight.authenticatedPostflightVerified=true,x=>x.releaseComplete=true]){
  const bad=receipt();mutate(bad);assert.throws(()=>verifyReceipt(bad),/HOLD/);
 }
});
