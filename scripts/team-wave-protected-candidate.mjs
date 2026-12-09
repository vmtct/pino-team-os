/** PAP-2606. Trusted main, one-shot, non-promoting version upload only.
 * Never dispatch on PR/fork, never publish private package bytes, never deploy.
 * The separate candidate invocation/rehearsal boundary remains unadmitted. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assertIssueAuthority,assertServingPin,assertNoPreview,expectedCandidateBindings,assertCandidateProvider,TEAM_REPO} from './team-wave-protected-candidate-authority.mjs';
import {assertPrivateArtifactProvenance,assertSealedPackage,prepareVerifiedUploadLayout,assertUploadLayout,assertNoBundleOutput} from './team-wave-sealed-package-guard.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const account='952c3c8a236f8e4cbcf6ee10b86ad70c';
const zone='48b2809afabf3d65d30f80f346126213';
const team='pino-team-os', core='pino-core', evaluator='pino-access-evaluator';
const privateRepo='vmtct/pino-core';
const env=process.env;
function exec(cmd,args,opts={}){
 const r=spawnSync(cmd,args,{encoding:null,maxBuffer:128*1024*1024,timeout:180000,...opts});
 assert.ok(!r.error&&r.status===0,'trusted subprocess failed: '+cmd);
 return r.stdout;
}
function git(...args){return exec('git',args).toString().trim();}
function gh(path,privateRead=false){
 const e={...env,GH_PROMPT_DISABLED:'1',GH_TOKEN:privateRead?env.CORE_RELEASE_GH_TOKEN:env.GH_TOKEN};
 delete e.CF_API_TOKEN;delete e.CORE_RELEASE_GH_TOKEN;delete e.CLOUDFLARE_API_TOKEN;
 return exec('gh',['api',path],{env:e});
}
const json=(path,privateRead=false)=>JSON.parse(gh(path,privateRead).toString());
async function cf(path){
 const r=await fetch('https://api.cloudflare.com/client/v4'+path,{headers:{Authorization:'Bearer '+env.CF_API_TOKEN},signal:AbortSignal.timeout(20000)});
 assert.ok(r.ok,'Cloudflare read failed');const b=await r.json();assert.equal(b.success,true);return b.result;
}
const base='/accounts/'+account+'/workers/scripts/';
const get=(name,suffix)=>cf(base+name+'/'+suffix);
function exactRun(event){
 const live=json('/repos/'+TEAM_REPO+'/issues/'+event.issue.number);
 const run=json('/repos/'+TEAM_REPO+'/actions/runs/'+env.GITHUB_RUN_ID);
 const main=json('/repos/'+TEAM_REPO+'/git/ref/heads/main').object.sha;
 const tree=git('rev-parse','HEAD^{tree}');
 assert.equal(git('rev-parse','HEAD'),main);
 assert.equal(git('status','--porcelain'),'');
 return assertIssueAuthority({event,live,run,main,tree});
}
function authority(a){
 const runShell=(name,args=[])=>exec('bash',['scripts/'+name,...args],{env});
 runShell('assert-main-validation.sh',[TEAM_REPO,a.source]);
 runShell('assert-team-core-authority.sh',['GREENFIELD_OPEN_20261208',a.core.source,a.core.deployment,a.coreReleaseIssue,a.coreReleaseRun]);
 const e=JSON.parse(runShell('assert-evaluator-provider-authority.sh',[a.evaluatorIssue,a.evaluatorRun]).toString());
 assert.equal(e.teamSha,a.source,'evaluator must be admitted from exact Team main');
 assert.deepEqual({source:e.evaluatorSha,version:e.version,deployment:e.deployment},a.evaluator);
 runShell('assert-no-core-verification-in-flight.sh');
 runShell('assert-no-unresolved-recovery.sh');
}
async function serving(a){
 const [td,cd,ed,sub,domains,routes,baseline]=await Promise.all([
  get(team,'deployments?per_page=1'),get(core,'deployments?per_page=1'),get(evaluator,'deployments?per_page=1'),get(team,'subdomain'),
  cf('/accounts/'+account+'/workers/domains'),cf('/zones/'+zone+'/workers/routes'),get(team,'versions/'+a.baseline.version)
 ]);
 assertServingPin(td,a.baseline);assertServingPin(cd,a.core);assertServingPin(ed,a.evaluator);assertNoPreview(sub);
 assert.equal(baseline.id,a.baseline.version);
 assert.ok(Array.isArray(domains)&&Array.isArray(routes));
 for(const host of ['bo.pinohouse.art','tos.pinohouse.art'])assert.equal(domains.filter(x=>x.hostname===host&&x.service===team).length,1);
 assert.equal(domains.filter(x=>x.service===core).length,0);
 assert.equal(routes.filter(x=>x.script===core).length,0);
 const norm=x=>[...x].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 return {baseline,perimeterDigest:hash(JSON.stringify({domains:norm(domains),routes:norm(routes),sub}))};
}
const unpackCode=[
 'import pathlib,sys,zipfile,tarfile,shutil',
 'def safe(name):',
 ' p=pathlib.PurePosixPath(name)',
 ' assert name and not p.is_absolute() and "\\\\" not in name and ":" not in name and all(x not in ("..",".","") for x in p.parts)',
 ' return p',
 'def unzip(src,dst,allowed):',
 ' dst=pathlib.Path(dst);dst.mkdir()',
 ' with zipfile.ZipFile(src) as z:',
 '  entries=z.infolist(); names=[x.filename for x in entries if not x.is_dir()]',
 '  assert len(names)==len(set(names)) and set(names)==set(allowed)',
 '  assert sum(x.file_size for x in entries)<128*1024*1024',
 '  for e in entries:',
 '   p=safe(e.filename)',
 '   assert (e.external_attr>>16)&0o170000 != 0o120000',
 '   if e.is_dir():continue',
 '   f=dst.joinpath(*p.parts);f.parent.mkdir(parents=True,exist_ok=True)',
 '   with z.open(e) as s,f.open("xb") as t:shutil.copyfileobj(s,t)',
 'unzip(sys.argv[1],sys.argv[3],["seal.json","upload-package.tar.gz"])',
 'unzip(sys.argv[2],sys.argv[4],["team-wave-evidence/receipt.json","team-wave-evidence/bundle-manifest.json","team-wave-evidence/upload-package-proof.json","team-wave-rehearsal/receipt.json"])'
].join('\n');
const tarCode=[
 'import pathlib,sys,tarfile,shutil',
 'dst=pathlib.Path(sys.argv[2]);dst.mkdir()',
 'with tarfile.open(sys.argv[1],"r:gz") as t:',
 ' entries=t.getmembers();assert len(entries)<10000 and sum(x.size for x in entries)<128*1024*1024',
 ' seen=set()',
 ' for e in entries:',
 '  p=pathlib.PurePosixPath(e.name)',
 '  assert not p.is_absolute() and p.parts[0]=="upload-package" and "\\\\" not in e.name and ":" not in e.name and all(x not in ("..",".","") for x in p.parts)',
 '  assert str(p) not in seen;seen.add(str(p))',
 '  assert e.isdir() or e.isfile()',
 '  f=dst.joinpath(*p.parts)',
 '  if e.isdir():f.mkdir(parents=True,exist_ok=True);continue',
 '  f.parent.mkdir(parents=True,exist_ok=True)',
 '  with t.extractfile(e) as s,f.open("xb") as o:shutil.copyfileobj(s,o)'
].join('\n');
async function main(output){
 assert.equal(env.GITHUB_REPOSITORY,TEAM_REPO);assert.equal(env.GITHUB_REF,'refs/heads/main');assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');
 assert.equal(env.CF_ACCOUNT_ID,account);assert.ok(env.CF_API_TOKEN&&env.CORE_RELEASE_GH_TOKEN&&env.GH_TOKEN);
 const event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 const {authorization:a,bodySha256}=exactRun(event);
 authority(a);
 const initial=await serving(a);
 const expected={...a.proof,source:a.source,tree:a.tree,coreSource:a.core.source};
 const repo=json('/repos/'+privateRepo,true);
 const run=json('/repos/'+privateRepo+'/actions/runs/'+expected.run,true);
 const artifacts=json('/repos/'+privateRepo+'/actions/runs/'+expected.run+'/artifacts?per_page=100',true);
 assert.equal(artifacts.total_count,2);assertPrivateArtifactProvenance({expected,repository:repo,run,artifacts:artifacts.artifacts});
 const temp=mkdtempSync(join(env.RUNNER_TEMP,'team-wave-protected-'));
 try{
  const pkgZip=join(temp,'package.zip'),receiptZip=join(temp,'receipts.zip');
  for(const [p,target] of [[expected.packageArtifact,pkgZip],[expected.receiptArtifact,receiptZip]]){
   const b=gh('/repos/'+privateRepo+'/actions/artifacts/'+p.id+'/zip',true);
   assert.equal(hash(b),p.sha256,'downloaded ZIP digest mismatch');writeFileSync(target,b,{flag:'wx',mode:0o600});
  }
  const sealed=join(temp,'sealed'),receipts=join(temp,'receipts'),reopened=join(temp,'reopened');
  const cleanEnv={...env};for(const k of Object.keys(cleanEnv))if(/^(CF_|CLOUDFLARE_|CORE_RELEASE_GH_TOKEN|GH_TOKEN|GITHUB_TOKEN)/i.test(k))delete cleanEnv[k];
  exec('python3',['-c',unpackCode,pkgZip,receiptZip,sealed,receipts],{env:cleanEnv});
  const archive=join(sealed,'upload-package.tar.gz');
  assert.equal(hash(readFileSync(archive)),expected.archiveSha256);
  exec('python3',['-c',tarCode,archive,reopened],{env:cleanEnv});
  const packageDir=join(reopened,'upload-package');
  const r=assertSealedPackage({expected,sealPath:join(sealed,'seal.json'),archivePath:archive,receiptRoot:receipts,packageDir});
  const layout=join(temp,'layout');prepareVerifiedUploadLayout(packageDir,layout,r.proof.package);
  const cfg=JSON.parse(readFileSync(join(layout,'wrangler.jsonc'),'utf8'));
  expectedCandidateBindings(initial.baseline,cfg);
  const cli=resolve('node_modules/wrangler/bin/wrangler.js');
  const baseArgs=[cli,'versions','upload','script/worker.ho-production.mjs','--no-bundle','--config',join(layout,'wrangler.jsonc'),'--keep-vars'];
  const dry=join(temp,'dry');
  exec(process.execPath,[...baseArgs,'--dry-run','--outdir',dry],{cwd:layout,env:{...cleanEnv,CI:'true',WRANGLER_SEND_METRICS:'false'}});
  assertNoBundleOutput(dry,r.seal.workerSha256);assertUploadLayout(layout,r.proof.package);
  authority(a);
  const before=await serving(a);assert.equal(before.perimeterDigest,initial.perimeterDigest);
  expectedCandidateBindings(before.baseline,cfg);
  assert.equal(exactRun(event).bodySha256,bodySha256);
  const tag='pino-team-wave-'+a.source+'-'+a.scope;
  const message='PINO Team wave '+a.source+' '+a.scope+' run '+env.GITHUB_RUN_ID+'/1';
  const ndjson=join(temp,'upload.ndjson'),uploadOut=join(temp,'upload-out');
  // The only mutating command in this operator. No deploy, previews, routes or ACL writes.
  mkdirSync(output);
  const armed={schemaVersion:1,status:'NONPROMOTING_UPLOAD_ARMED',run:env.GITHUB_RUN_ID,attempt:1,issue:String(event.issue.number),authorizationBodySha256:bodySha256,source:a.source,tree:a.tree,scope:a.scope,baseline:a.baseline,core:a.core,evaluator:a.evaluator,tag,message,packageManifestSha256:r.seal.packageManifestSha256,workerSha256:r.seal.workerSha256,sealSha256:expected.sealSha256,releaseAuthorized:false};
  writeFileSync(join(output,'upload-armed.json'),JSON.stringify(armed,null,2)+'\n',{flag:'wx'});
  console.log('TEAM_WAVE_NONPROMOTING_UPLOAD_ARMED run='+env.GITHUB_RUN_ID);
  const uploadEnv={...cleanEnv,CI:'true',WRANGLER_SEND_METRICS:'false',CLOUDFLARE_API_TOKEN:env.CF_API_TOKEN,CLOUDFLARE_ACCOUNT_ID:account,WRANGLER_OUTPUT_FILE_PATH:ndjson};
  exec(process.execPath,[...baseArgs,'--tag',tag,'--message',message,'--outdir',uploadOut],{cwd:layout,env:uploadEnv});
  const versions=readFileSync(ndjson,'utf8').trim().split('\n').map(JSON.parse).filter(x=>x.type==='version-upload');
  assert.equal(versions.length,1);const version=versions[0].version_id;
  assert.match(version,/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);assert.notEqual(version,a.baseline.version);
  writeFileSync(join(output,'uploaded-version.json'),JSON.stringify({...armed,status:'NONPROMOTING_VERSION_RETURNED',version,providerPerimeterVerified:false},null,2)+'\n',{flag:'wx'});
  console.log('TEAM_WAVE_NONPROMOTING_VERSION_RETURNED '+version);
  assertNoBundleOutput(uploadOut,r.seal.workerSha256);assertUploadLayout(layout,r.proof.package);
  const target=await get(team,'versions/'+version);
  const after=await serving(a);assert.equal(after.perimeterDigest,before.perimeterDigest);
  const bindingInventory=assertCandidateProvider({candidate:target,baseline:after.baseline,config:cfg,version,tag,message});
  authority(a);assert.equal(exactRun(event).bodySha256,bodySha256);
  const receipt={schemaVersion:1,kind:'TEAM_WAVE_PROTECTED_NONPROMOTING_CANDIDATE',status:'NONPROMOTING_CANDIDATE_PASS',source:a.source,tree:a.tree,configSha256:a.configSha256,scope:a.scope,core:a.core,evaluator:a.evaluator,baseline:a.baseline,version,run:env.GITHUB_RUN_ID,trafficChanged:false,publicPreviewEnabled:false,bundleManifestSha256:r.seal.localDryRunManifestSha256,packageManifestSha256:r.seal.packageManifestSha256,workerSha256:r.seal.workerSha256,sealSha256:expected.sealSha256,tag,message,bindingInventory,authorizationBodySha256:bodySha256,providerRehearsal:'NOT_RUN',releaseAuthorized:false};
  writeFileSync(join(output,'candidate-receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
  console.log('TEAM_WAVE_NONPROMOTING_CANDIDATE_PASS '+version);
 }finally{rmSync(temp,{recursive:true,force:true});}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{await main(resolve(process.argv[2]));}
 catch(e){console.error('TEAM_WAVE_CANDIDATE_HOLD: protected check or operation failed; inspect private operator state and reconcile any armed upload before retry.');process.exitCode=1;}
}