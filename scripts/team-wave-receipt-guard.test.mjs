import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {prepareCandidateConfig,CONFIG_SHA,ROUTES,SCOPE} from './team-wave-candidate-preflight.mjs';
import {assertLocalProof,assertProviderPerimeter,assertPromotionEvidence,assertGuardedProductionPostflight} from './team-wave-receipt-guard.mjs';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sha='a'.repeat(40),tree='b'.repeat(40),hash='c'.repeat(64);
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const pins=n=>({source:sha,version:uid(n),deployment:uid(n+1)});
const baseline={version:uid(1),deployment:uid(2)};
const core=pins(3),evaluator=pins(5);
const manifest=[{path:'index.js',bytes:1,sha256:hash}];
const localProof={schemaVersion:1,kind:'TEAM_WAVE_LOCAL_DRY_RUN',status:'LOCAL_DRY_RUN_PASS',source:sha,tree,scope:SCOPE,routes:ROUTES,configSha256:CONFIG_SHA,baselineConfigSha256:hash,buildProvenance:{schemaVersion:1,kind:'NEXT_BUILD_MANIFEST_SHA256',digest:hash},bindings:9,ho:'disabled',d1:0,bundleManifestSha256:digest(manifest),providerMutation:false,authenticatedRehearsal:'NOT_RUN',releaseAuthorized:false};
function fixture(){
 const cfg=JSON.parse(prepareCandidateConfig(readFileSync('wrangler.jsonc','utf8')).body);
 const bindings=[...cfg.services.map(x=>({type:'service',name:x.binding,service:x.service,entrypoint:x.entrypoint})),...Object.entries(cfg.vars).map(([name,text])=>({type:'plain_text',name,text})),{name:'PINO_STAFF_PASSWORD_EMAIL',type:'send_email'},{name:'ASSETS',type:'assets'}];
 const candidate={schemaVersion:1,kind:'TEAM_WAVE_PROTECTED_NONPROMOTING_CANDIDATE',status:'NONPROMOTING_CANDIDATE_PASS',source:sha,tree,configSha256:CONFIG_SHA,scope:SCOPE,version:uid(7),run:'11',core,evaluator,baseline,trafficChanged:false,publicPreviewEnabled:false,bundleManifestSha256:localProof.bundleManifestSha256,tag:'pino-team-wave-'+sha+'-'+SCOPE,message:'PINO Team wave '+sha+' '+SCOPE+' run 11/1',bindingInventory:bindings.map(b=>[b.name,b.type]),packageManifestSha256:hash,workerSha256:hash,sealSha256:hash,releaseAuthorized:false};
 const rehearsal={schemaVersion:1,kind:'TEAM_WAVE_PRIVATE_QUALIFIED_REHEARSAL',status:'QUALIFIED_PRIVATE_REHEARSAL_PASS',run:'12',source:sha,tree,configSha256:CONFIG_SHA,scope:SCOPE,core,evaluator,baseline,version:uid(7),bundleManifestSha256:candidate.bundleManifestSha256,trafficChanged:false,productionBusinessWrites:false,publicPreviewEnabled:false,routes:ROUTES,checks:Object.fromEntries(['founderRead','managerSelectedCenterRead','anonymousDenied','foreignCenterDenied','staffDenied','writeDenied','otherHostDenied','hoDenied','tosBoundaryPreserved'].map(k=>[k,'PASS']))};
 rehearsal.candidateReceiptSha256=digest(candidate);
 const privateWorker={name:'pino-team-os-rehearsal-12',callerName:'pino-team-os-rehearsal-12-caller',version:uid(8),deployment:uid(9),callerVersion:uid(10),configDeltaSha256:hash,providerBindingProofSha256:hash,assetProofSha256:hash,accessProofSha256:hash,cleanupProofSha256:hash};
 const qualification=Object.fromEntries(['privateIngressAbsent','callerIngressProtected','exactWorkerBytes','exactAssetBytes','providerBindingsVerified','authorizedReadOnlyTransport','realRoleCenterChecks','productionPinsUnchanged','privateResourcesRemoved','noCredentialDisclosure'].map(k=>[k,true]));
 Object.assign(rehearsal,{mode:'ISOLATED_PRIVATE_WORKER_QUALIFIED_ONLY',deploymentChanged:false,productionAcceptance:false,releaseAuthorized:false,productionPostflightRequired:true,recoveryRequired:true,packageManifestSha256:hash,workerSha256:hash,sealSha256:hash,privateWorker,qualification});
 const authorization={schemaVersion:1,mode:'RELEASE_TEAM_WAVE_WORKFORCE_READ_V1_PRIVATE_REHEARSAL',source:sha,tree,configSha256:CONFIG_SHA,candidateVersion:uid(7),candidateRun:'11',candidateArtifact:'21',candidateReceiptSha256:digest(candidate),rehearsalRun:'12',rehearsalArtifact:'22',rehearsalReceiptSha256:digest(rehearsal),core,evaluator,baseline,scope:SCOPE};
 const observed={main:sha,core,evaluator,team:baseline,privateRehearsalProvenanceVerified:true,privateResourcesAbsent:true,qualifiedPrivateWorker:privateWorker,recoveryArmedCapabilityVerified:true,guardedPostflightCapabilityVerified:true,unresolvedRecovery:false,authorizationLive:true,oneShot:true,candidateTrusted:true,rehearsalTrusted:true,candidateRun:'11',candidateArtifact:'21',candidateReceiptSha256:authorization.candidateReceiptSha256,rehearsalRun:'12',rehearsalArtifact:'22',rehearsalReceiptSha256:authorization.rehearsalReceiptSha256,version:{id:uid(7),annotations:{'workers/tag':candidate.tag,'workers/message':candidate.message},resources:{bindings}}};
 return JSON.parse(JSON.stringify({authorization,candidate,candidateBytes:JSON.stringify(candidate),localProof,manifest,rehearsal,rehearsalBytes:JSON.stringify(rehearsal),observed}));
}
test('exact isolated evidence tuple passes pure binding guard',()=>assert.equal(assertPromotionEvidence(fixture()).status,'EVIDENCE_BINDING_PASS'));
test('local dry-run remains explicitly not authorized',()=>{const f=fixture(); assertLocalProof(f.localProof,f.manifest,sha,tree); f.localProof.releaseAuthorized=true; assert.throws(()=>assertLocalProof(f.localProof,f.manifest,sha,tree));});
for(const [name,mutate] of [
 ['wrong wave',f=>f.authorization.scope='all'],
 ['altered candidate bytes',f=>f.candidateBytes+=' '],
 ['altered rehearsal bytes',f=>f.rehearsalBytes+=' '],
 ['altered parsed candidate object',f=>f.candidate.extra='untrusted'],
 ['old or different main',f=>f.observed.main='d'.repeat(40)],
 ['candidate receipt digest drift',f=>f.observed.candidateReceiptSha256=hash],
 ['rehearsal receipt digest drift',f=>f.observed.rehearsalReceiptSha256=hash],
 ['wrong artifact',f=>f.observed.candidateArtifact='33'],
 ['untrusted candidate',f=>f.observed.candidateTrusted=false],
 ['untrusted rehearsal',f=>f.observed.rehearsalTrusted=false],
 ['closed or changed authority',f=>f.observed.authorizationLive=false],
 ['replay',f=>f.observed.oneShot=false],
 ['unresolved recovery',f=>f.observed.unresolvedRecovery=true],
 ['Core drift',f=>f.observed.core.version=uid(9)],
 ['evaluator drift',f=>f.observed.evaluator.deployment=uid(9)],
 ['serving baseline drift',f=>f.observed.team.deployment=uid(10)],
 ['tampered bundle manifest',f=>f.manifest[0].bytes=3],
 ['duplicate manifest',f=>f.manifest.push(f.manifest[0])],
 ['path escape',f=>f.manifest[0].path='../index.js'],
 ['candidate already serving',f=>f.authorization.candidateVersion=f.authorization.baseline.version],
 ['candidate traffic changed',f=>f.candidate.trafficChanged=true],
 ['public preview',f=>f.candidate.publicPreviewEnabled=true],
 ['wrong version annotation',f=>f.observed.version.annotations['workers/tag']='other'],
 ['missing binding',f=>f.observed.version.resources.bindings.shift()],
 ['retargeted binding',f=>f.observed.version.resources.bindings[0].service='pino-core-staging'],
 ['unexpected inherited binding',f=>f.observed.version.resources.bindings.push({name:'OTHER',type:'plain_text',text:'x'})],
 ['fixture binding',f=>f.observed.version.resources.bindings.push({name:'STAGING_BYPASS',type:'plain_text',text:'1'})],
 ['D1 binding',f=>f.observed.version.resources.bindings.push({name:'DB',type:'d1'})],
 ['HO enabled',f=>f.observed.version.resources.bindings.find(b=>b.name==='HO_PRODUCTION_ADMISSION').text='enabled'],
 ['rehearsal not run',f=>f.rehearsal.status='NOT_RUN'],
 ['rehearsal points at another version',f=>f.rehearsal.version=uid(9)],
 ['rehearsal write',f=>f.rehearsal.productionBusinessWrites=true],
 ['foreign Center negative missing',f=>delete f.rehearsal.checks.foreignCenterDenied],
 ['staff negative fails',f=>f.rehearsal.checks.staffDenied='FAIL'],
 ['extra authorized route',f=>f.rehearsal.routes.push('/ho')]
]) test('fails closed: '+name,()=>{const f=fixture();mutate(f);assert.throws(()=>assertPromotionEvidence(f));});
test('provider inventory is required',()=>{const f=fixture();assert.throws(()=>assertProviderPerimeter(f.observed.version,{version:f.candidate.version,tag:f.candidate.tag,message:f.candidate.message}));});

function resealRehearsal(f){f.rehearsalBytes=JSON.stringify(f.rehearsal);f.authorization.rehearsalReceiptSha256=digest(f.rehearsal);f.observed.rehearsalReceiptSha256=f.authorization.rehearsalReceiptSha256;}
for(const [name,mutate] of [
 ['superseded zero percent',f=>f.rehearsal.mode='PROTECTED_ZERO_PERCENT_REHEARSAL_ONLY'],
 ['same version',f=>f.rehearsal.privateWorker.version=f.candidate.version],
 ['wrong clone worker',f=>f.rehearsal.privateWorker.name='pino-team-os'],
 ['wrong worker bytes',f=>f.rehearsal.workerSha256='d'.repeat(64)],
 ['public ingress',f=>f.rehearsal.qualification.privateIngressAbsent=false],
 ['no cleanup',f=>f.observed.privateResourcesAbsent=false],
 ['untrusted private proof',f=>f.observed.privateRehearsalProvenanceVerified=false],
 ['clone identity mismatch',f=>f.observed.qualifiedPrivateWorker.version=uid(15)],
 ['postflight waived',f=>f.rehearsal.productionPostflightRequired=false],
 ['recovery waived',f=>f.rehearsal.recoveryRequired=false],
 ['postflight capability missing',f=>f.observed.guardedPostflightCapabilityVerified=false],
 ['recovery capability missing',f=>f.observed.recoveryArmedCapabilityVerified=false],
 ['false production acceptance',f=>f.rehearsal.productionAcceptance=true],
 ['production deployment changed',f=>f.rehearsal.deploymentChanged=true]
]) test('qualified rehearsal rejects '+name,()=>{const f=fixture();mutate(f);resealRehearsal(f);assert.throws(()=>assertPromotionEvidence(f));});
function postflightFixture(){
 const {authorization:a,rehearsal}=fixture(),releaseRun='13';
 const previous={id:a.baseline.deployment,versions:[{version_id:a.baseline.version,percentage:100}]};
 const current={id:uid(20),versions:[{version_id:a.candidateVersion,percentage:100}],annotations:{'workers/message':'PINO_TEAM_WAVE_PRODUCTION:'+a.source+':'+releaseRun+':1:'+a.candidateVersion}};
 return {authorization:a,releaseRun,observed:{current,previous,core:a.core,evaluator:a.evaluator,actualVersion:a.candidateVersion,recoveryArmed:true,liveAuthorityVerified:true,providerPerimeterVerified:true,productionBusinessWrites:false,publicPreviewEnabled:false,privateResourcesAbsent:true,checks:{...rehearsal.checks,assetsVerified:'PASS',browserAcceptance:'PASS'}}};
}
test('actual Production postflight separate pass',()=>assert.equal(assertGuardedProductionPostflight(postflightFixture()).status,'GUARDED_PRODUCTION_POSTFLIGHT_PASS'));
for(const [name,mutate] of [
 ['wrong version',f=>f.observed.actualVersion=uid(22)],
 ['wrong marker',f=>f.observed.current.annotations['workers/message']='foreign'],
 ['wrong predecessor',f=>f.observed.previous.id=uid(22)],
 ['recovery not armed',f=>f.observed.recoveryArmed=false],
 ['browser pending',f=>f.observed.checks.browserAcceptance='NOT_RUN'],
 ['manager pending',f=>f.observed.checks.managerSelectedCenterRead='NOT_RUN'],
 ['public preview enabled',f=>f.observed.publicPreviewEnabled=true]
])test('postflight rejects '+name,()=>{const f=postflightFixture();mutate(f);assert.throws(()=>assertGuardedProductionPostflight(f));});