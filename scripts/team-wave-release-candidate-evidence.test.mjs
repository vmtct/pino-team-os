import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {CONFIG_SHA,SCOPE,ROUTES} from './team-wave-contract.mjs';
import {TITLE,MODE,TEAM_REPO} from './team-wave-protected-candidate-authority.mjs';
import {REQUIRED_LOCAL_CHECKS} from './team-wave-sealed-package-guard.mjs';
import {readTrustedCandidateEvidence,readExactReceiptZip,createProtectedCandidateEvidenceIO} from './team-wave-release-candidate-evidence.mjs';
const CORE='vmtct/pino-core',sha='a'.repeat(40),tree='b'.repeat(40),h='c'.repeat(64),coreTree='d'.repeat(40),proofHead='e'.repeat(40);
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),pin=n=>({source:sha,version:uid(n),deployment:uid(n+1)});
const hash=b=>createHash('sha256').update(b).digest('hex'),buf=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
function fixture(){
 const zip=Buffer.from('candidate-archive-fixture'),localZip=Buffer.from('private-proof-archive-fixture');
 const a={schemaVersion:1,mode:'RELEASE_TEAM_WAVE_WORKFORCE_READ_V1_PRIVATE_REHEARSAL',source:sha,tree,configSha256:CONFIG_SHA,candidateVersion:uid(7),candidateRun:'11',candidateArtifact:'21',candidateReceiptSha256:h,rehearsalRun:'12',rehearsalArtifact:'22',rehearsalReceiptSha256:h,core:pin(3),evaluator:pin(5),baseline:{version:uid(1),deployment:uid(2)},scope:SCOPE};
 const ca={schemaVersion:1,mode:MODE,scope:SCOPE,source:sha,tree,configSha256:CONFIG_SHA,proof:{proofHead,run:'31',packageArtifact:{id:'41',sha256:h},receiptArtifact:{id:'42',sha256:hash(localZip)},sealSha256:h,archiveSha256:h,packageManifestSha256:h,workerSha256:h,coreTree},core:a.core,evaluator:a.evaluator,baseline:a.baseline,coreReleaseIssue:'51',coreReleaseRun:'52',evaluatorIssue:'53',evaluatorRun:'54'};
 const issue={number:61,title:TITLE,user:{login:'vmtct'},state:'closed',body:JSON.stringify(ca,null,2)};
 const base={schemaVersion:1,run:'11',attempt:1,issue:'61',authorizationBodySha256:hash(issue.body),source:sha,tree,scope:SCOPE,baseline:a.baseline,core:a.core,evaluator:a.evaluator,tag:'pino-team-wave-'+sha+'-'+SCOPE,message:'PINO Team wave '+sha+' '+SCOPE+' run 11/1',packageManifestSha256:h,workerSha256:h,sealSha256:h,releaseAuthorized:false};
 const manifest=[{path:'index.js',bytes:1,sha256:h}],bundle=hash(JSON.stringify(manifest));
 const candidate={schemaVersion:1,kind:'TEAM_WAVE_PROTECTED_NONPROMOTING_CANDIDATE',status:'NONPROMOTING_CANDIDATE_PASS',source:sha,tree,configSha256:CONFIG_SHA,scope:SCOPE,core:a.core,evaluator:a.evaluator,baseline:a.baseline,version:a.candidateVersion,run:'11',trafficChanged:false,publicPreviewEnabled:false,bundleManifestSha256:bundle,packageManifestSha256:h,workerSha256:h,sealSha256:h,tag:base.tag,message:base.message,bindingInventory:[['ASSETS','assets']],authorizationBodySha256:base.authorizationBodySha256,providerRehearsal:'NOT_RUN',releaseAuthorized:false};
 const cfiles={'upload-armed.json':buf({...base,status:'NONPROMOTING_UPLOAD_ARMED'}),'uploaded-version.json':buf({...base,status:'NONPROMOTING_VERSION_RETURNED',version:a.candidateVersion,providerPerimeterVerified:false}),'candidate-receipt.json':buf(candidate)};
 a.candidateReceiptSha256=hash(cfiles['candidate-receipt.json']);
 const local={schemaVersion:1,kind:'TEAM_WAVE_LOCAL_DRY_RUN',status:'LOCAL_DRY_RUN_PASS',source:sha,tree,scope:SCOPE,routes:ROUTES,configSha256:CONFIG_SHA,baselineConfigSha256:h,buildProvenance:{schemaVersion:1,kind:'NEXT_BUILD_MANIFEST_SHA256',digest:h},bindings:9,ho:'disabled',d1:0,bundleManifestSha256:bundle,providerMutation:false,authenticatedRehearsal:'NOT_RUN',releaseAuthorized:false};
 const proof={status:'LOCAL_PACKAGE_BYTES_PASS',scope:SCOPE,source:sha,tree,configSha256:CONFIG_SHA,localDryRunManifestSha256:bundle,package:{packageManifestSha256:h,workerSha256:h}};
 const rehearsal={kind:'TEAM_WAVE_LOCAL_EXACT_BUNDLE_REHEARSAL',status:'LOCAL_EXACT_BUNDLE_PASS',source:sha,tree,configSha256:CONFIG_SHA,localDryRunManifestSha256:bundle,coreSource:a.core.source,coreTree,packageManifestSha256:h,workerSha256:h,checks:Object.fromEntries(REQUIRED_LOCAL_CHECKS.map(k=>[k,'PASS'])),syntheticD1:true,actualCandidateBundle:true,providerMutation:false,releaseAuthorized:false,providerBindingProof:false,browserVisualAcceptance:false,assetProviderSemanticsVerified:false};
 const pfiles={'team-wave-evidence/receipt.json':buf(local),'team-wave-evidence/bundle-manifest.json':buf(manifest),'team-wave-evidence/upload-package-proof.json':buf(proof),'team-wave-rehearsal/receipt.json':buf(rehearsal)};
 const teamRepo={full_name:TEAM_REPO,id:101},coreRepo={full_name:CORE,id:102,private:true,visibility:'private'};
 const teamWorkflow={id:111,name:'Team wave protected non-promoting candidate',path:'.github/workflows/team-wave-protected-candidate.yml'};
 const teamRun={id:11,workflow_id:111,name:'Team wave non-promoting candidate #61 @ '+sha,path:'.github/workflows/team-wave-protected-candidate.yml',display_title:'Team wave non-promoting candidate #61 @ '+sha,repository:teamRepo,head_repository:teamRepo,head_sha:sha,head_branch:'main',event:'issues',run_attempt:1,status:'completed',conclusion:'success',actor:{login:'vmtct'},triggering_actor:{login:'vmtct'}};
 const coreRun={id:31,path:'.github/workflows/pap2606-exact-package-rehearsal.yml',repository:coreRepo,head_repository:coreRepo,head_sha:proofHead,head_branch:'dev/pap2606-exact-package-rehearsal-20261208',event:'push',run_attempt:1,status:'completed',conclusion:'success',actor:{login:'vmtct'},triggering_actor:{login:'vmtct'}};
 const art=(id,name,run,sha256,size)=>({id,name,expired:false,digest:'sha256:'+sha256,size_in_bytes:size,workflow_run:{id:run.id,head_sha:run.head_sha,head_branch:run.head_branch,repository_id:run.repository.id,head_repository_id:run.repository.id}});
 const teamArtifacts={total_count:1,artifacts:[art(21,'team-wave-protected-candidate-receipt',teamRun,hash(zip),zip.length)]};
 const coreArtifacts={total_count:2,artifacts:[art(41,'pap2606-private-rehearsed-upload-package',coreRun,h,1024),art(42,'pap2606-private-exact-bundle-receipts',coreRun,hash(localZip),localZip.length)]};
 const f={a,ca,issue,candidate,cfiles,pfiles,local,proof,rehearsal,manifest,teamRepo,coreRepo,teamRun,coreRun,teamWorkflow,teamArtifacts,coreArtifacts,zip,localZip,reads:[]};
 f.io={
  requestJson:async(repo,path)=>{
   f.reads.push(repo+path);
   if(repo===TEAM_REPO){if(path==='')return structuredClone(f.teamRepo);if(path==='/actions/workflows/team-wave-protected-candidate.yml')return structuredClone(f.teamWorkflow);if(path==='/issues/61')return structuredClone(f.issue);if(path==='/actions/runs/11')return structuredClone(f.teamRun);if(path==='/actions/runs/11/artifacts?per_page=100')return structuredClone(f.teamArtifacts);}
   if(repo===CORE){if(path==='')return structuredClone(f.coreRepo);if(path==='/actions/runs/31')return structuredClone(f.coreRun);if(path==='/actions/runs/31/artifacts?per_page=100')return structuredClone(f.coreArtifacts);}
   throw Error('unexpected fixture endpoint');
  },
  readArchive:async(repo,id)=>{f.reads.push(repo+'/artifact/'+id);if(repo===TEAM_REPO&&id==='21')return f.zip;if(repo===CORE&&id==='42')return f.localZip;throw Error('unexpected archive');},
  readZipEntries:async(zip,files)=>{assert.ok(zip.equals(f.zip)||zip.equals(f.localZip));return zip.equals(f.zip)?f.cfiles:f.pfiles;}
 };
 f.load=()=>readTrustedCandidateEvidence({authorization:f.a,io:f.io});
 return f;
}
test('verified candidate uses exact GitHub receipts and private local proof; not provider rehearsal',async()=>{
 const f=fixture(),r=await f.load();assert.deepEqual(r.candidate,f.candidate);assert.deepEqual(r.localProof,f.local);
 assert.deepEqual(r.manifest,f.manifest);assert.equal(r.productionAcceptance,false);assert.equal(r.providerRehearsal,'NOT_RUN');
 assert.equal(r.provenance.candidateReceiptSha256,f.a.candidateReceiptSha256);
 assert.ok(f.reads.includes(CORE+'/artifact/42'));assert.ok(!f.reads.includes(CORE+'/artifact/41'));
 assert.equal(f.reads.filter(x=>x===TEAM_REPO+'/issues/61').length,2);
});
for(const [name,mutate] of [
 ['candidate rerun',f=>f.teamRun.run_attempt=2],['wrong workflow',f=>f.teamRun.path='other.yml'],['wrong workflow ID',f=>f.teamRun.workflow_id=999],['wrong workflow metadata',f=>f.teamWorkflow.name='other'],['wrong API run name',f=>f.teamRun.name='other'],
 ['foreign repository',f=>f.teamRun.head_repository={full_name:TEAM_REPO,id:999}],
 ['wrong actor',f=>f.teamRun.triggering_actor.login='other'],['failed run',f=>f.teamRun.conclusion='failure'],
 ['wrong issue title',f=>f.issue.title='other'],['edited issue',f=>f.issue.body+=' '],
 ['candidate archive missing',f=>f.teamArtifacts.total_count=0],['candidate artifact expired',f=>f.teamArtifacts.artifacts[0].expired=true],
 ['wrong candidate artifact run',f=>f.teamArtifacts.artifacts[0].workflow_run.id=99],
 ['candidate archive changed',f=>f.zip=Buffer.from('different')],['extra candidate file',f=>f.cfiles['extra.json']=buf({})],
 ['changed candidate bytes',f=>f.cfiles['candidate-receipt.json']=buf({...f.candidate,trafficChanged:true})],
 ['tampered upload arm',f=>{const x=JSON.parse(f.cfiles['upload-armed.json']);x.version=uid(99);f.cfiles['upload-armed.json']=buf(x);}],
 ['wrong returned version',f=>{const x=JSON.parse(f.cfiles['uploaded-version.json']);x.version=uid(99);f.cfiles['uploaded-version.json']=buf(x);}],
 ['private proof public',f=>f.coreRepo.private=false],['private proof wrong actor',f=>f.coreRun.actor.login='other'],
 ['private archive tamper',f=>f.localZip=Buffer.from('different')],['extra private file',f=>f.pfiles['extra.json']=buf({})],
 ['invalid local proof',f=>f.pfiles['team-wave-evidence/receipt.json']=buf({...f.local,providerMutation:true})],
 ['wrong Worker proof',f=>f.pfiles['team-wave-evidence/upload-package-proof.json']=buf({...f.proof,package:{...f.proof.package,workerSha256:'0'.repeat(64)}})],
 ['missing local check',f=>{delete f.rehearsal.checks[REQUIRED_LOCAL_CHECKS[0]];f.pfiles['team-wave-rehearsal/receipt.json']=buf(f.rehearsal);}],
 ['fabricated private provider PASS',f=>f.pfiles['team-wave-rehearsal/receipt.json']=buf({...f.rehearsal,providerBindingProof:true})]
])test('candidate evidence rejects '+name,async()=>{const f=fixture();mutate(f);await assert.rejects(f.load());});
test('candidate evidence rechecks producer issue and artifact after download',async()=>{
 const f=fixture(),r=f.io.readArchive;f.io.readArchive=async(...args)=>{const bytes=await r(...args);if(args[0]===CORE)f.issue.body+=' ';return bytes;};
 await assert.rejects(f.load());
});
test('protected evidence adapter is GET only and refuses non-main, non-issues, rerun',()=>{
 const env={GITHUB_REPOSITORY:TEAM_REPO,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'issues',GITHUB_RUN_ATTEMPT:'1',GH_TOKEN:'fixture-team',CORE_RELEASE_GH_TOKEN:'fixture-core',CF_API_TOKEN:'fixture-never-forward'};
 const calls=[],spawn=(command,args,options)=>{calls.push({command,args,env:options.env});return {status:0,stdout:Buffer.from('{}')};};
 for(const patch of [{GITHUB_REF:'refs/heads/dev'},{GITHUB_EVENT_NAME:'pull_request'},{GITHUB_RUN_ATTEMPT:'2'}])assert.throws(()=>createProtectedCandidateEvidenceIO({env:{...env,...patch},spawn}));
 const io=createProtectedCandidateEvidenceIO({env,spawn});io.requestJson(TEAM_REPO,'/actions/runs/11');io.requestJson(CORE,'/actions/runs/31');
 assert.deepEqual(calls.map(c=>c.args.slice(0,3)),[['api','-X','GET'],['api','-X','GET']]);
 assert.deepEqual(calls.map(c=>c.env.GH_TOKEN),['fixture-team','fixture-core']);
 assert.ok(calls.every(c=>!c.env.CF_API_TOKEN&&!c.env.CORE_RELEASE_GH_TOKEN));
 assert.throws(()=>io.requestJson(CORE,'/issues/61'));assert.throws(()=>io.requestJson(TEAM_REPO,'/issues/61/comments'));
 assert.throws(()=>io.requestJson('other/repo',''));
});
test('ZIP decoder rejects unsafe requested filenames and strips credential environment',()=>{
 const file='candidate-receipt.json',zip=Buffer.from('fixture');
 const spawn=(command,args,options)=>{assert.equal(command,'python3');assert.deepEqual(args.slice(0,2),['-I','-c']);assert.ok(Buffer.isBuffer(options.input));assert.ok(!Object.keys(options.env).some(k=>/(TOKEN|SECRET|PASSWORD|CF_|CLOUDFLARE_|CREDENTIAL|API_KEY)/i.test(k)));return {status:0,stdout:JSON.stringify({[file]:Buffer.from('{}').toString('base64')})};};
 assert.deepEqual(readExactReceiptZip(zip,[file],{spawn})[file],Buffer.from('{}'));
 assert.throws(()=>readExactReceiptZip(zip,['../unsafe'],{spawn}));
 assert.throws(()=>readExactReceiptZip(zip,[file],{spawn:()=>({status:1})}));
});
// Hosted Ubuntu has Python 3. Local Windows source-only suite uses the mocked
// subprocess test above; the actual ZIP parser test is mandatory in CI.
test('real ZIP parser accepts exact receipt and rejects extra/symlink/duplicate entry',{skip:process.platform==='win32'?'Windows source-only host lacks Python runtime':false},()=>{
 const make=String.raw`import io,sys,zipfile,stat,warnings
warnings.simplefilter('ignore')
b=io.BytesIO()
with zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED) as z:
 z.writestr('candidate-receipt.json','{}')
 if sys.argv[1]=='extra': z.writestr('extra.json','{}')
 if sys.argv[1]=='duplicate': z.writestr('candidate-receipt.json','{}')
 if sys.argv[1]=='link':
  i=zipfile.ZipInfo('other.json');i.create_system=3;i.external_attr=(stat.S_IFLNK|0o777)<<16;z.writestr(i,'target')
sys.stdout.buffer.write(b.getvalue())`;
 const zip=mode=>{const r=spawnSync('python3',['-I','-c',make,mode],{encoding:null});assert.equal(r.status,0);return r.stdout;};
 assert.equal(readExactReceiptZip(zip('ok'),['candidate-receipt.json'])['candidate-receipt.json'].toString(),'{}');
 for(const mode of ['extra','duplicate','link'])assert.throws(()=>readExactReceiptZip(zip(mode),mode==='link'?['candidate-receipt.json','other.json']:['candidate-receipt.json']));
});


import {readFileSync} from 'node:fs';
import {prepareCandidateConfig} from './team-wave-candidate-preflight.mjs';
import {expectedCandidateBindings} from './team-wave-protected-candidate-authority.mjs';
import {RELEASE_TITLE,RELEASE_WORKFLOW,RELEASE_PATH} from './team-wave-production-journal.mjs';
import {readProtectedReleaseBaseline} from './team-wave-release-baseline.mjs';
function releaseBaselineFixture(){
 const f=fixture(),a=f.a,configBody=readFileSync('wrangler.jsonc','utf8'),cfg=JSON.parse(prepareCandidateConfig(configBody).body);
 const additions=['APP_ENV','BO_PRODUCTION_NATIVE_READS','HO_PRODUCTION_ADMISSION','HO_PRODUCTION_FOUNDER_USER_IDS'];
 const old=[...cfg.services.map(s=>({name:s.binding,type:'service',service:s.service,entrypoint:s.entrypoint})),
  {name:'ASSETS',type:'assets'},{name:'PINO_STAFF_PASSWORD_EMAIL',type:'send_email'},
  ...Object.entries(cfg.vars).filter(([k])=>!additions.includes(k)).map(([name,text])=>({name,type:'plain_text',text})),{name:'LEGACY_SECRET',type:'secret_text'}];
 const baseline={id:a.baseline.version,resources:{bindings:old}};
 const version={id:a.candidateVersion,annotations:{'workers/tag':f.candidate.tag,'workers/message':f.candidate.message},resources:{bindings:[...structuredClone(old),...additions.map(name=>({name,type:'plain_text',text:cfg.vars[name]}))]}};
 f.candidate.bindingInventory=expectedCandidateBindings(baseline,cfg);
 f.cfiles['candidate-receipt.json']=buf(f.candidate);a.candidateReceiptSha256=hash(f.cfiles['candidate-receipt.json']);
 const issue={number:71,title:RELEASE_TITLE,state:'open',user:{login:'vmtct'},body:JSON.stringify(a,null,2)};
 const run={id:72,name:RELEASE_WORKFLOW,path:RELEASE_PATH,display_title:RELEASE_WORKFLOW+' #71 @ '+sha,repository:{full_name:TEAM_REPO},head_repository:{full_name:TEAM_REPO},head_branch:'main',event:'issues',run_attempt:1,status:'in_progress',actor:{login:'vmtct'},triggering_actor:{login:'vmtct'},head_sha:sha,created_at:'2026-12-09T00:00:00Z'};
 const event={action:'opened',repository:{full_name:TEAM_REPO},issue:structuredClone(issue)};
 const dep=p=>({deployments:[{id:p.deployment,versions:[{version_id:p.version,percentage:100}]}]});
 const base='/accounts/952c3c8a236f8e4cbcf6ee10b86ad70c/workers/';
 const observations=new Map([
  [base+'scripts/pino-team-os/deployments',dep(a.baseline)],
  [base+'scripts/pino-core/deployments',dep(a.core)],
  [base+'scripts/pino-access-evaluator/deployments',dep(a.evaluator)],
  [base+'scripts/pino-team-os/versions/'+a.baseline.version,baseline],
  [base+'scripts/pino-team-os/versions/'+a.candidateVersion,version],
  [base+'scripts/pino-team-os/subdomain',{enabled:false,previews_enabled:false}],
  [base+'scripts',[{id:'pino-core'},{id:'pino-team-os'},{id:'pino-access-evaluator'}]],
  [base+'domains',[{hostname:'bo.pinohouse.art',service:'pino-team-os'},{hostname:'tos.pinohouse.art',service:'pino-team-os'}]],
  ['/zones/48b2809afabf3d65d30f80f346126213/workers/routes',[]]
 ]);
 const state={main:sha,head:sha,tree,clean:true,authorityCalls:0,issue,run,event,observations,base,f,baseline,version};
 const io={
  github:async path=>{if(path==='/issues/71')return structuredClone(issue);if(path==='/actions/runs/72')return structuredClone(run);if(path==='/git/ref/heads/main')return {ref:'refs/heads/main',object:{sha:state.main}};throw Error('unexpected github path');},
  checkout:async()=>({head:state.head,tree:state.tree,clean:state.clean}),
  config:async()=>configBody,
  canonicalAuthority:async (arg,ca)=>{assert.deepEqual(arg,a);assert.deepEqual(ca,f.ca);state.authorityCalls++;},
  provider:async path=>{assert.ok(observations.has(path),path);return structuredClone(observations.get(path));}
 };
 state.io=io;state.load=()=>readProtectedReleaseBaseline({event,runId:'72',io,evidenceIO:f.io});
 return state;
}
test('integrated baseline reader binds release issue, actual candidate proof and both live snapshots; never claims promotion',async()=>{
 const f=releaseBaselineFixture(),r=await f.load();
 assert.equal(r.status,'EXACT_RELEASE_BASELINE_VERIFIED');assert.equal(r.promotionAuthorized,false);assert.equal(r.productionAcceptance,false);
 assert.equal(r.providerRehearsal,'NOT_RUN');assert.equal(r.guardedPostflight,'NOT_RUN');
 assert.deepEqual(r.evidence.candidate,f.f.candidate);assert.deepEqual(r.observed.core,f.f.a.core);assert.equal(f.authorityCalls,1);
});
for(const [name,change] of [
 ['checkout drift',f=>f.head=tree],['dirty checkout',f=>f.clean=false],['edited release issue',f=>f.issue.body+=' '],['release rerun',f=>f.run.run_attempt=2],
 ['Team serving drift',f=>f.observations.get(f.base+'scripts/pino-team-os/deployments').deployments[0].id=uid(99)],
 ['Core serving drift',f=>f.observations.get(f.base+'scripts/pino-core/deployments').deployments[0].id=uid(99)],
 ['Evaluator partial traffic',f=>f.observations.get(f.base+'scripts/pino-access-evaluator/deployments').deployments[0].versions[0].percentage=99],
 ['public version preview',f=>f.observations.get(f.base+'scripts/pino-team-os/subdomain').previews_enabled=true],
 ['private rehearsal worker still present',f=>f.observations.get(f.base+'scripts').push({id:'pino-team-os-rehearsal-12'})],
 ['private caller custom domain',f=>f.observations.get(f.base+'domains').push({hostname:'unexpected.example',service:'pino-team-os-rehearsal-12-caller'})],
 ['binding retarget',f=>f.version.resources.bindings[0].service='pino-core-staging'],
 ['extra inherited binding',f=>f.version.resources.bindings.push({name:'EXTRA',type:'plain_text',text:'x'})]
])test('integrated baseline denies '+name,async()=>{const f=releaseBaselineFixture();change(f);await assert.rejects(f.load());});
test('integrated baseline denies live authority change after evidence and provider check',async()=>{
 const f=releaseBaselineFixture();f.io.canonicalAuthority=async()=>{f.issue.state='closed';};
 await assert.rejects(f.load());
});
test('integrated baseline denies perimeter drift after canonical authority read',async()=>{
 const f=releaseBaselineFixture();f.io.canonicalAuthority=async()=>{f.observations.get(f.base+'domains').push({hostname:'different.example',service:'pino-team-os'});};
 await assert.rejects(f.load(),/provider perimeter drift/);
});

import {readProtectedRehearsalBaseline,readProtectedPromotionEvidence} from './team-wave-release-baseline.mjs';
import {rehearsalRefFromRelease,REHEARSAL_TITLE,REHEARSAL_PATH,REHEARSAL_WORKFLOW} from './team-wave-rehearsal-authority.mjs';
function rehearsalBaselineFixture(){
 const f=releaseBaselineFixture();
 for(const v of [f.baseline,f.version]){
  const bindings=v.resources.bindings;
  const ix=bindings.findIndex(x=>x.name==='LEGACY_SECRET');assert.ok(ix>=0);
  bindings.splice(ix,1,{name:'NOTION_TOKEN',type:'secret_text'},{name:'SCHEDULE_E2E_SECRET',type:'secret_text'});
 }
 const a=f.f.a,cfg=JSON.parse(prepareCandidateConfig(readFileSync('wrangler.jsonc','utf8')).body);
 f.f.candidate.bindingInventory=expectedCandidateBindings(f.baseline,cfg);
 f.f.cfiles['candidate-receipt.json']=buf(f.f.candidate);a.candidateReceiptSha256=hash(f.f.cfiles['candidate-receipt.json']);
 const ref=rehearsalRefFromRelease(a);
 f.issue.title=REHEARSAL_TITLE;f.issue.body=JSON.stringify(ref,null,2);
 f.run.name=REHEARSAL_WORKFLOW;f.run.path=REHEARSAL_PATH;f.run.display_title=REHEARSAL_WORKFLOW+' #71 @ '+sha;
 f.event.issue=structuredClone(f.issue);
 f.io.canonicalAuthority=async(arg,ca)=>{assert.deepEqual(arg,ref);assert.deepEqual(ca,f.f.ca);f.authorityCalls++;};
 f.load=()=>readProtectedRehearsalBaseline({event:f.event,runId:'72',io:f.io,evidenceIO:f.f.io});
 return f;
}
test('rehearsal-only protected reader reuses independently checked candidate bytes, serving pins and exact private config; no promotion',async()=>{
 const f=rehearsalBaselineFixture(),r=await f.load();
 assert.equal(r.status,'EXACT_REHEARSAL_BASELINE_VERIFIED');assert.equal(r.observed.prepared.names.name,'pino-team-os-rehearsal-72');assert.equal(r.observed.prepared.config.services.length,9);
 assert.ok(!r.observed.prepared.bindingInventory.some(x=>['secret_text','send_email'].includes(x[1])));
 assert.equal(r.releaseAuthorized,false);assert.equal(r.productionAcceptance,false);assert.equal(f.authorityCalls,1);
 assert.equal(r.observed.version.resources.bindings.find(x=>x.name==='NOTION_TOKEN').text,undefined);
});
test('private rehearsal reader refuses existing run-named caller before any admission',async()=>{
 const f=rehearsalBaselineFixture();f.observations.get(f.base+'scripts').push({id:'pino-team-os-rehearsal-72-caller'});await assert.rejects(f.load(),/private rehearsal resource remains/);
});
test('rehearsal baseline rejects edited authority before returning prepared config',async()=>{
 const f=rehearsalBaselineFixture();f.io.canonicalAuthority=async()=>{f.issue.body+=' ';};await assert.rejects(f.load());
});
test('promotion evidence reader never upgrades baseline/local proof into qualified provider proof',async()=>{
 const f=releaseBaselineFixture();let calls=0;
 await assert.rejects(readProtectedPromotionEvidence({event:f.event,runId:'72',io:f.io,evidenceIO:f.f.io,verifyCapabilities:async()=>{calls++;throw Error('must not be called');}}));
 assert.equal(calls,0);
 await assert.rejects(readProtectedPromotionEvidence({event:f.event,runId:'72',io:f.io,evidenceIO:f.f.io}),/capability verification required/);
});

test('PAP-2643 rehearsal recheck accepts reordered equivalent provider inventory and still denies semantic drift',async()=>{
 const reorder=f=>{
  f.baseline.resources.bindings.reverse();f.version.resources.bindings.reverse();
  const domainPath=f.base+'domains',domains=f.observations.get(domainPath);
  f.observations.set(domainPath,domains.slice().reverse().map(x=>({service:x.service,hostname:x.hostname})));
  f.observations.set(f.base+'scripts/pino-team-os/subdomain',{previews_enabled:false,enabled:false});
 };
 const f=rehearsalBaselineFixture(),before=f.io.canonicalAuthority;
 f.io.canonicalAuthority=async(...args)=>{await before(...args);reorder(f);};
 const r=await f.load();assert.equal(r.status,'EXACT_REHEARSAL_BASELINE_VERIFIED');assert.equal(r.releaseAuthorized,false);
 const bad=rehearsalBaselineFixture(),old=bad.io.canonicalAuthority;
 bad.io.canonicalAuthority=async(...args)=>{await old(...args);reorder(bad);bad.version.resources.bindings.find(b=>b.name==='CF_ACCESS_AUDIENCE').text='different';};
 await assert.rejects(bad.load());
});
