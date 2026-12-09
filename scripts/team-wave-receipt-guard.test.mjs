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

import {executeGuardedTeamWaveRelease,executeProtectedJournaledTeamWaveRelease} from './team-wave-production-orchestration.mjs';
function executionFixture(){
 const f=fixture(), pf=postflightFixture(), log=[];
 let history=[structuredClone(pf.observed.previous)], arm, terminal, intent=null;
 const opts={runId:pf.releaseRun,attempts:2,wait:async()=>{},preflight:async()=>{log.push('preflight');return structuredClone(f);},
 journal:{arm:async a=>{log.push('arm');assert.equal(arm,undefined);arm=structuredClone(a);},readArm:async()=>structuredClone(arm),recordTerminal:async a=>{log.push('terminal');assert.equal(terminal,undefined);terminal=structuredClone(a);},readTerminal:async()=>structuredClone(terminal),readRestoreIntent:async()=>structuredClone(intent),armRestore:async a=>{log.push('restore-arm');assert.equal(intent,null);intent=structuredClone(a);}},
 provider:{read:async()=>structuredClone(history),promote:async body=>{log.push('promote');assert.deepEqual(body.versions,pf.observed.current.versions);assert.deepEqual(body.annotations,pf.observed.current.annotations);history.unshift(structuredClone(pf.observed.current));return {id:history[0].id};},restore:async body=>{log.push('restore');history.unshift({id:uid(30),...structuredClone(body)});return {id:uid(30)};}},
 postflight:async()=>{log.push('postflight');return structuredClone(pf.observed);},
 recoveryPreflight:async()=>{log.push('recovery-preflight');return true;}};
 return {opts,f,pf,log,history:()=>history};
}
test('orchestrator requires durable arm and exact live postflight before terminal PASS',async()=>{
 const {opts,log}=executionFixture();const result=await executeGuardedTeamWaveRelease(opts);
 assert.equal(result.status,'GUARDED_PRODUCTION_POSTFLIGHT_PASS');assert.equal(result.productionAcceptance,true);
 assert.deepEqual(log,['preflight','arm','preflight','promote','postflight','terminal']);
});
test('no promotion when durable arm cannot be read back',async()=>{
 const {opts,log}=executionFixture();opts.journal.readArm=async()=>null;
 await assert.rejects(executeGuardedTeamWaveRelease(opts),/durable arm mismatch/);assert.ok(!log.includes('promote'));
});
test('no promotion when live authority changes after arm',async()=>{
 const {opts,log,f}=executionFixture();let count=0;opts.preflight=async()=>{const v=structuredClone(f);if(++count===2)v.observed.authorizationLive=false;return v;};
 await assert.rejects(executeGuardedTeamWaveRelease(opts));assert.ok(!log.includes('promote'));
});
test('lost promotion response reconciles exact provider effect without replay',async()=>{
 const {opts,log}=executionFixture();const promote=opts.provider.promote;opts.provider.promote=async body=>{await promote(body);throw Error('lost response');};
 const result=await executeGuardedTeamWaveRelease(opts);assert.equal(result.productionAcceptance,true);assert.equal(log.filter(x=>x==='promote').length,1);
});
test('uncertain unchanged baseline remains HOLD with no replay or recovery write',async()=>{
 const {opts,log}=executionFixture();opts.provider.promote=async()=>{log.push('promote');throw Error('uncertain effect');};
 const result=await executeGuardedTeamWaveRelease(opts);assert.equal(result.reason,'PROMOTION_EFFECT_UNRESOLVED');assert.equal(result.productionAcceptance,false);assert.deepEqual(log,['preflight','arm','preflight','promote']);
});
test('failed actual browser acceptance invokes exact run-owned recovery',async()=>{
 const {opts,log,pf}=executionFixture();opts.postflight=async()=>{log.push('postflight');const v=structuredClone(pf.observed);v.checks.browserAcceptance='FAIL';return v;};
 const result=await executeGuardedTeamWaveRelease(opts);assert.equal(result.status,'RECOVERED');assert.equal(result.productionAcceptance,false);assert.equal(result.deployment,uid(30));assert.deepEqual(log,['preflight','arm','preflight','promote','postflight','recovery-preflight','restore-arm','restore','terminal']);
});
test('recovery admission failure remains HOLD without overwriting traffic',async()=>{
 const {opts,log}=executionFixture();opts.postflight=async()=>{throw Error('QA unavailable');};opts.recoveryPreflight=async()=>false;
 const result=await executeGuardedTeamWaveRelease(opts);assert.equal(result.reason,'RECOVERY_UNRESOLVED');assert.ok(!log.includes('restore'));
});
test('foreign deployment after promotion cannot be accepted or restored',async()=>{
 const {opts,log,history,pf}=executionFixture();opts.postflight=async()=>{history().unshift({id:uid(31),versions:pf.observed.current.versions,annotations:{'workers/message':'foreign'}});return structuredClone(pf.observed);};
 const result=await executeGuardedTeamWaveRelease(opts);assert.equal(result.status,'HOLD');assert.ok(!log.includes('restore'));
});
test('lost durable terminal response with exact readback is not replayed',async()=>{
 const {opts,log}=executionFixture();const record=opts.journal.recordTerminal;opts.journal.recordTerminal=async v=>{await record(v);throw Error('lost receipt response');};
 const result=await executeGuardedTeamWaveRelease(opts);assert.equal(result.productionAcceptance,true);assert.equal(log.filter(x=>x==='terminal').length,1);
});
test('uncertain durable terminal remains HOLD, no replay or speculative restoration',async()=>{
 const {opts,log}=executionFixture();opts.journal.recordTerminal=async()=>{log.push('terminal');throw Error('journal unavailable');};
 const result=await executeGuardedTeamWaveRelease(opts);assert.equal(result.reason,'TERMINAL_RECEIPT_UNRESOLVED');assert.equal(result.productionAcceptance,false);assert.equal(log.filter(x=>x==='terminal').length,1);assert.ok(!log.includes('restore'));
});

function protectedFixture(){
 const v=executionFixture(),admission={authorization:structuredClone(v.f.authorization),bodySha256:hash},event={action:'opened'},state={drift:false,refreshes:0};
 const githubIO={loadActive:async(n,o)=>{assert.equal(n,v.opts.runId);assert.deepEqual(o,{event});return {admission:structuredClone(admission),journal:v.opts.journal,refresh:async()=>{state.refreshes++;return {...structuredClone(admission),bodySha256:state.drift?'d'.repeat(64):hash};}};}};
 return {...v,state,run:()=>executeProtectedJournaledTeamWaveRelease({...v.opts,event,githubIO})};
}
test('protected operator joins live admission to the guarded state machine',async()=>{
 const f=protectedFixture();const r=await f.run();assert.equal(r.productionAcceptance,true);assert.ok(f.state.refreshes>=6);assert.equal(f.log.filter(x=>x==='promote').length,1);
});
test('protected operator refuses evidence not bound to the admitted issue before arm',async()=>{
 const f=protectedFixture();f.opts.preflight=async()=>{const e=structuredClone(f.f);e.authorization.candidateRun='999';return e;};
 await assert.rejects(f.run(),/not the admitted issue/);assert.ok(!f.log.includes('arm'));assert.ok(!f.log.includes('promote'));
});
test('protected authority drift in postflight recovers by immutable arm rather than granting PASS',async()=>{
 const f=protectedFixture(),p=f.opts.postflight;
 f.opts.postflight=async()=>{const observed=await p();f.state.drift=true;return observed;};
 const r=await f.run();assert.equal(r.status,'RECOVERED');assert.equal(r.productionAcceptance,false);assert.ok(f.log.includes('restore'));
});

import {GREENFIELD_POLICY,GREENFIELD_REHEARSAL_MODE,GREENFIELD_RELEASE_MODE,GREENFIELD_RECEIPT_MODE,GREENFIELD_LIVE_CHECKS,GREENFIELD_DEFERRED,ISOLATED_CHECKS} from './team-wave-greenfield-evidence.mjs';
const greenfieldProof=c=>({kind:'EXACT_BUNDLE_ISOLATED_ACL_PROOF',run:'31',artifact:'32',archiveSha256:c.sealSha256,receiptSha256:c.sealSha256,source:c.source,tree:c.tree,configSha256:c.configSha256,coreSource:c.core.source,coreTree:c.tree,workerSha256:c.workerSha256,packageManifestSha256:c.packageManifestSha256,sealSha256:c.sealSha256,syntheticD1:true,actualCandidateBundle:true,liveProductionRoleChecks:false,providerProof:false,checks:Object.fromEntries(ISOLATED_CHECKS.map(k=>[k,'PASS']))});
const greenfieldChecks=old=>({...old,...Object.fromEntries(GREENFIELD_LIVE_CHECKS.map(k=>[k,'PASS'])),...GREENFIELD_DEFERRED});

function greenfieldRelease(){const f=fixture();f.authorization.mode=GREENFIELD_RELEASE_MODE;f.rehearsal.mode=GREENFIELD_RECEIPT_MODE;f.rehearsal.identityPolicy=GREENFIELD_POLICY;f.rehearsal.checks=greenfieldChecks(f.rehearsal.checks);f.rehearsal.isolatedRoleProof=greenfieldProof(f.candidate);f.observed.isolatedRoleProof=structuredClone(f.rehearsal.isolatedRoleProof);delete f.rehearsal.qualification.realRoleCenterChecks;Object.assign(f.rehearsal.qualification,{realFounderInitialCenterChecks:true,isolatedRoleCenterChecks:true,productionInventoryVerifiedBeforeAfter:true});resealRehearsal(f);return f;}
test('explicit Founder-only release binds isolated ACL to trusted archive and preserves live deferrals',()=>{assert.equal(assertPromotionEvidence(greenfieldRelease()).status,'EVIDENCE_BINDING_PASS');});
for(const [name,mutate] of [['old full-role authority',f=>f.authorization.mode='RELEASE_TEAM_WAVE_WORKFORCE_READ_V1_PRIVATE_REHEARSAL'],['untrusted ACL digest',f=>f.observed.isolatedRoleProof.receiptSha256='e'.repeat(64)],['missing ACL proof',f=>delete f.observed.isolatedRoleProof],['fake live role PASS',f=>f.rehearsal.checks.staffDenied='PASS'],['inventory drift',f=>f.rehearsal.qualification.productionInventoryVerifiedBeforeAfter=false],['actual boundary missing',f=>f.rehearsal.checks.writeDenied='NOT_RUN']])test('Founder-only guard rejects '+name,()=>{const f=greenfieldRelease();mutate(f);resealRehearsal(f);assert.throws(()=>assertPromotionEvidence(f));});
function greenfieldPostflight(){const f=postflightFixture();f.authorization.mode=GREENFIELD_RELEASE_MODE;Object.assign(f.observed,{identityPolicy:GREENFIELD_POLICY,productionInventoryVerifiedBeforeAfter:true,founderEmptyStateBrowserAcceptance:true,checks:greenfieldChecks(f.observed.checks)});return f;}
test('Founder-only postflight requires real empty-state browser and independent inventory',()=>{assert.equal(assertGuardedProductionPostflight(greenfieldPostflight()).status,'GUARDED_PRODUCTION_POSTFLIGHT_PASS');for(const k of ['productionInventoryVerifiedBeforeAfter','founderEmptyStateBrowserAcceptance']){const f=greenfieldPostflight();f.observed[k]=false;assert.throws(()=>assertGuardedProductionPostflight(f));}const f=greenfieldPostflight();f.observed.checks.managerSelectedCenterRead='PASS';assert.throws(()=>assertGuardedProductionPostflight(f));});
