import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {prepareCandidateConfig,CONFIG_SHA,ROUTES,SCOPE} from './team-wave-candidate-preflight.mjs';
import {assertLocalProof,assertProviderPerimeter,assertPromotionEvidence} from './team-wave-receipt-guard.mjs';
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
 const candidate={schemaVersion:1,kind:'TEAM_WAVE_PROTECTED_NONPROMOTING_CANDIDATE',status:'NONPROMOTING_CANDIDATE_PASS',source:sha,tree,configSha256:CONFIG_SHA,scope:SCOPE,version:uid(7),run:'11',core,evaluator,baseline,trafficChanged:false,publicPreviewEnabled:false,bundleManifestSha256:localProof.bundleManifestSha256,tag:'pino-team-wave-'+sha+'-'+SCOPE,message:'PINO Team wave '+sha+' '+SCOPE+' run 11/1',bindingInventory:bindings.map(b=>[b.name,b.type])};
 const rehearsal={schemaVersion:1,kind:'TEAM_WAVE_PROTECTED_AUTHENTICATED_REHEARSAL',status:'AUTHENTICATED_REHEARSAL_PASS',run:'12',source:sha,tree,configSha256:CONFIG_SHA,scope:SCOPE,core,evaluator,baseline,version:uid(7),bundleManifestSha256:candidate.bundleManifestSha256,trafficChanged:false,productionBusinessWrites:false,publicPreviewEnabled:false,routes:ROUTES,checks:Object.fromEntries(['founderRead','managerSelectedCenterRead','anonymousDenied','foreignCenterDenied','staffDenied','writeDenied','otherHostDenied','hoDenied','tosBoundaryPreserved'].map(k=>[k,'PASS']))};
 rehearsal.candidateReceiptSha256=digest(candidate);
 const plan={baseline,candidateVersion:candidate.version,marker:'PINO_TEAM_WAVE_REHEARSAL:'+sha+':12:1:'+candidate.version,candidateReceiptSha256:rehearsal.candidateReceiptSha256,edgeRuleSha256:hash,ingressInventorySha256:hash,isolationProofSha256:hash,mode:'PROTECTED_ZERO_PERCENT_REHEARSAL_ONLY',ordinaryTrafficPercent:100,candidateTrafficPercent:0,releaseAuthorized:false};
 const predecessor={id:baseline.deployment,versions:[{version_id:baseline.version,percentage:100}]};
 const admission={id:uid(8),versions:[...predecessor.versions,{version_id:candidate.version,percentage:0}],annotations:{'workers/message':plan.marker}};
 const restoreMarker=plan.marker.replace('PINO_TEAM_WAVE_REHEARSAL:','PINO_TEAM_WAVE_REHEARSAL_RESTORE:');
 const restored={id:uid(9),versions:predecessor.versions,annotations:{'workers/message':restoreMarker}};
 const restoredBaseline={version:baseline.version,deployment:restored.id};
 Object.assign(rehearsal,{mode:plan.mode,deploymentChanged:true,restoredBaseline,restoration:{plan,admissionId:admission.id,restoreMarker,normalObservedVersion:baseline.version,candidateOverrideObservedVersion:baseline.version,productionBusinessWrites:false}});
 const authorization={schemaVersion:1,mode:'RELEASE_TEAM_WAVE_WORKFORCE_READ_V1',source:sha,tree,configSha256:CONFIG_SHA,candidateVersion:uid(7),candidateRun:'11',candidateArtifact:'21',candidateReceiptSha256:digest(candidate),rehearsalRun:'12',rehearsalArtifact:'22',rehearsalReceiptSha256:digest(rehearsal),core,evaluator,baseline:restoredBaseline,scope:SCOPE};
 const observed={main:sha,core,evaluator,team:restoredBaseline,teamHistory:[restored,admission,predecessor],unresolvedRecovery:false,authorizationLive:true,oneShot:true,candidateTrusted:true,rehearsalTrusted:true,candidateRun:'11',candidateArtifact:'21',candidateReceiptSha256:authorization.candidateReceiptSha256,rehearsalRun:'12',rehearsalArtifact:'22',rehearsalReceiptSha256:authorization.rehearsalReceiptSha256,version:{id:uid(7),annotations:{'workers/tag':candidate.tag,'workers/message':candidate.message},resources:{bindings}}};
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
 ['old original baseline reused',f=>{f.authorization.baseline=f.candidate.baseline;f.observed.team=f.candidate.baseline;}],
 ['equal version but unrelated restoration',f=>f.observed.teamHistory[0].id=uid(15)],
 ['missing provider ancestry',f=>delete f.observed.teamHistory],
 ['foreign admission predecessor',f=>f.observed.teamHistory[2].id=uid(15)],
 ['wrong admission marker',f=>f.observed.teamHistory[1].annotations['workers/message']='foreign'],
 ['wrong restoration marker',f=>f.observed.teamHistory[0].annotations['workers/message']='foreign'],
 ['still candidate selectable',f=>f.rehearsal.restoration.candidateOverrideObservedVersion=f.candidate.version],
 ['nonzero rehearsal traffic',f=>{f.observed.teamHistory[1].versions[0].percentage=99;f.observed.teamHistory[1].versions[1].percentage=1;}],
 ['unbound rehearsal plan',f=>f.rehearsal.restoration.plan.candidateReceiptSha256=hash],
 ['generic rehearsal without restoration',f=>{delete f.rehearsal.mode;delete f.rehearsal.restoration;delete f.rehearsal.restoredBaseline;}],
 ['receipt tries to skip restore',f=>f.rehearsal.deploymentChanged=false]
]) test('restore lineage rejects '+name,()=>{const f=fixture();mutate(f);resealRehearsal(f);assert.throws(()=>assertPromotionEvidence(f));});