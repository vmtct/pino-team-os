import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {prepareCandidateConfig,CONFIG_SHA,SCOPE} from './team-wave-candidate-preflight.mjs';
import {TITLE,MODE,TEAM_REPO,parseCandidateAuthority,assertIssueAuthority,assertServingPin,assertNoPreview,expectedCandidateBindings,assertCandidateProvider} from './team-wave-protected-candidate-authority.mjs';
const sha='a'.repeat(40),tree='b'.repeat(40),hash='c'.repeat(64);
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const pin=n=>({source:sha,version:uuid(n),deployment:uuid(n+1)});
function fixture(){
 const a={schemaVersion:1,mode:MODE,scope:SCOPE,source:sha,tree,configSha256:CONFIG_SHA,proof:{proofHead:sha,run:'11',packageArtifact:{id:'12',sha256:hash},receiptArtifact:{id:'13',sha256:hash},sealSha256:hash,archiveSha256:hash,packageManifestSha256:hash,workerSha256:hash,coreTree:tree},core:pin(1),evaluator:pin(3),baseline:{version:uuid(5),deployment:uuid(6)},coreReleaseIssue:'14',coreReleaseRun:'15',evaluatorIssue:'16',evaluatorRun:'17'};
 const body=JSON.stringify(a,null,2);
 const live={number:21,title:TITLE,user:{login:'vmtct'},state:'open',body};
 const event={action:'opened',repository:{full_name:TEAM_REPO},issue:structuredClone(live)};
 const run={repository:{full_name:TEAM_REPO},head_repository:{full_name:TEAM_REPO},event:'issues',head_branch:'main',run_attempt:1,actor:{login:'vmtct'},triggering_actor:{login:'vmtct'},path:'.github/workflows/team-wave-protected-candidate.yml',head_sha:sha,display_title:'Team wave non-promoting candidate #21 @ '+sha};
 return {event,live,run,main:sha,tree};
}
test('exact canonical candidate-only live issue authority',()=>assert.equal(assertIssueAuthority(fixture()).authorization.mode,MODE));
for(const [name,mutate] of [
 ['issue edited',x=>x.live.body+=' '],['closed issue',x=>x.live.state='closed'],['wrong actor',x=>x.event.issue.user.login='other'],['fork',x=>x.run.head_repository.full_name='other/team'],['rerun',x=>x.run.run_attempt=2],['wrong run event',x=>x.run.event='push'],['wrong branch',x=>x.run.head_branch='dev'],['wrong workflow',x=>x.run.path='other.yml'],['wrong run identity',x=>x.run.display_title='other'],['main drift',x=>x.main=tree],['tree drift',x=>x.tree=sha]
])test('reject '+name,()=>{const f=fixture();mutate(f);assert.throws(()=>assertIssueAuthority(f));});
for(const [name,mutate] of [
 ['promotion mode',x=>x.mode='RELEASE_TEAM_WAVE_WORKFORCE_READ_V1'],['other scope',x=>x.scope='all'],['config drift',x=>x.configSha256=hash],['missing seal',x=>delete x.proof.sealSha256],['same artifact',x=>x.proof.receiptArtifact.id=x.proof.packageArtifact.id],['unknown key',x=>x.extra=true]
])test('reject '+name,()=>{const a=JSON.parse(fixture().live.body);mutate(a);assert.throws(()=>parseCandidateAuthority(JSON.stringify(a,null,2)));});
test('reject duplicate JSON fields',()=>{const b=fixture().live.body.replace('{','{\n  "schemaVersion": 1,');assert.throws(()=>parseCandidateAuthority(b));});
test('exact 100% baseline and no preview',()=>{
 const a=JSON.parse(fixture().live.body);
 const d={deployments:[{id:a.baseline.deployment,versions:[{version_id:a.baseline.version,percentage:100}]}]};
 assertServingPin(d,a.baseline);assertNoPreview({enabled:false,previews_enabled:false});
 d.deployments[0].versions.push({version_id:uuid(9),percentage:0});assert.throws(()=>assertServingPin(d,a.baseline));assert.throws(()=>assertNoPreview({enabled:false,previews_enabled:true}));
});
function provider(){
 const cfg=JSON.parse(prepareCandidateConfig(readFileSync('wrangler.jsonc','utf8')).body);
 const old=[...cfg.services.map(x=>({name:x.binding,type:'service',service:x.service,entrypoint:x.entrypoint})),{name:'ASSETS',type:'assets'},{name:'PINO_STAFF_PASSWORD_EMAIL',type:'send_email'},...Object.entries(cfg.vars).filter(([k])=>!['APP_ENV','BO_PRODUCTION_NATIVE_READS','HO_PRODUCTION_ADMISSION','HO_PRODUCTION_FOUNDER_USER_IDS'].includes(k)).map(([name,text])=>({name,type:'plain_text',text})),{name:'LEGACY_VAR',type:'plain_text',text:'retain'},{name:'LEGACY_SECRET',type:'secret_text'}];
 const version=uuid(7),tag='tag',message='message';
 const baseline={resources:{bindings:old}};
 const candidate={id:version,annotations:{'workers/tag':tag,'workers/message':message},resources:{bindings:[...structuredClone(old),...['APP_ENV','BO_PRODUCTION_NATIVE_READS','HO_PRODUCTION_ADMISSION','HO_PRODUCTION_FOUNDER_USER_IDS'].map(name=>({name,type:'plain_text',text:cfg.vars[name]}))]}};
 return {candidate,baseline,config:cfg,version,tag,message};
}
test('candidate retains full live baseline and exact new flags',()=>assert.equal(assertCandidateProvider(provider()).length,19));
for(const [name,mutate] of [
 ['retained plain text drift',x=>x.candidate.resources.bindings.find(b=>b.name==='LEGACY_VAR').text='different'],['retained secret missing',x=>x.candidate.resources.bindings=x.candidate.resources.bindings.filter(b=>b.name!=='LEGACY_SECRET')],['unapproved config variable',x=>x.config.vars.FOUNDER_EMAIL='different'],['forbidden inherited baseline',x=>x.baseline.resources.bindings.push({name:'BO_UI_ONLY',type:'plain_text',text:'1'})],['retarget service',x=>x.candidate.resources.bindings[0].service='pino-core-staging'],['enable HO',x=>x.candidate.resources.bindings.find(b=>b.name==='HO_PRODUCTION_ADMISSION').text='enabled'],['extra candidate binding',x=>x.candidate.resources.bindings.push({name:'EXTRA',type:'plain_text',text:'x'})]
])test('reject '+name,()=>{const f=provider();mutate(f);assert.throws(()=>assertCandidateProvider(f));});