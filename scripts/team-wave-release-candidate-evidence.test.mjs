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
 const teamRun={id:11,name:'Team wave protected non-promoting candidate',path:'.github/workflows/team-wave-protected-candidate.yml',display_title:'Team wave non-promoting candidate #61 @ '+sha,repository:teamRepo,head_repository:teamRepo,head_sha:sha,head_branch:'main',event:'issues',run_attempt:1,status:'completed',conclusion:'success',actor:{login:'vmtct'},triggering_actor:{login:'vmtct'}};
 const coreRun={id:31,path:'.github/workflows/pap2606-exact-package-rehearsal.yml',repository:coreRepo,head_repository:coreRepo,head_sha:proofHead,head_branch:'dev/pap2606-exact-package-rehearsal-20261208',event:'push',run_attempt:1,status:'completed',conclusion:'success',actor:{login:'vmtct'},triggering_actor:{login:'vmtct'}};
 const art=(id,name,run,sha256,size)=>({id,name,expired:false,digest:'sha256:'+sha256,size_in_bytes:size,workflow_run:{id:run.id,head_sha:run.head_sha,head_branch:run.head_branch,repository_id:run.repository.id,head_repository_id:run.repository.id}});
 const teamArtifacts={total_count:1,artifacts:[art(21,'team-wave-protected-candidate-receipt',teamRun,hash(zip),zip.length)]};
 const coreArtifacts={total_count:2,artifacts:[art(41,'pap2606-private-rehearsed-upload-package',coreRun,h,1024),art(42,'pap2606-private-exact-bundle-receipts',coreRun,hash(localZip),localZip.length)]};
 const f={a,ca,issue,candidate,cfiles,pfiles,local,proof,rehearsal,manifest,teamRepo,coreRepo,teamRun,coreRun,teamArtifacts,coreArtifacts,zip,localZip,reads:[]};
 f.io={
  requestJson:async(repo,path)=>{
   f.reads.push(repo+path);
   if(repo===TEAM_REPO){if(path==='')return structuredClone(f.teamRepo);if(path==='/issues/61')return structuredClone(f.issue);if(path==='/actions/runs/11')return structuredClone(f.teamRun);if(path==='/actions/runs/11/artifacts?per_page=100')return structuredClone(f.teamArtifacts);}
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
 ['candidate rerun',f=>f.teamRun.run_attempt=2],['wrong workflow',f=>f.teamRun.path='other.yml'],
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
