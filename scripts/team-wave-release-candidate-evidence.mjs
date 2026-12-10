/** PAP-2606. Read-only consumption of the exact non-promoting candidate and
 * its private local proof. No provider operation, rehearsal certification,
 * traffic authority or production acceptance is created by this reader. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {parseCandidateEvidenceReference} from './team-wave-rehearsal-authority.mjs';
import {parseCandidateAuthority,TITLE,TEAM_REPO} from './team-wave-protected-candidate-authority.mjs';
import {assertPrivateArtifactProvenance,REQUIRED_LOCAL_CHECKS} from './team-wave-sealed-package-guard.mjs';
import {assertLocalProof} from './team-wave-receipt-guard.mjs';
import {makeIsolatedRoleProof} from './team-wave-greenfield-evidence.mjs';
const CORE_REPO='vmtct/pino-core';
const CANDIDATE_PATH='.github/workflows/team-wave-protected-candidate.yml';
const CANDIDATE_NAME='Team wave protected non-promoting candidate';
const CANDIDATE_WORKFLOW='/actions/workflows/team-wave-protected-candidate.yml';
const CANDIDATE_ARTIFACT='team-wave-protected-candidate-receipt';
const CANDIDATE_FILES=['upload-armed.json','uploaded-version.json','candidate-receipt.json'];
const CORE_FILES=['team-wave-evidence/receipt.json','team-wave-evidence/bundle-manifest.json','team-wave-evidence/upload-package-proof.json','team-wave-rehearsal/receipt.json'];
const id=/^[1-9][0-9]*$/,sha=/^[0-9a-f]{40}$/,digest=/^[0-9a-f]{64}$/;
const hash=b=>createHash('sha256').update(b).digest('hex');
const maxArchive=32*1024*1024;
const exact=(o,keys)=>{assert.ok(o&&typeof o==='object'&&!Array.isArray(o));assert.deepEqual(Object.keys(o).sort(),[...keys].sort(),'unexpected evidence fields');};
function getId(n){assert.match(String(n),id);return String(n);}
function same(a,b,keys){for(const k of keys)assert.deepEqual(a[k],b[k],'evidence mismatch: '+k);}
function parse(bytes,canonical=false){
 assert.ok(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=maxArchive,'evidence bytes required');
 const s=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 const j=JSON.parse(s);
 if(canonical)assert.equal(s,JSON.stringify(j,null,2)+'\n','noncanonical producer receipt');
 return j;
}
function archiveMetadata(a,repository,run,{artifactId,name}){
 assert.equal(getId(a.id),artifactId);assert.equal(a.name,name);assert.equal(a.expired,false);
 assert.match(a.digest,/^sha256:[0-9a-f]{64}$/);
 assert.ok(Number.isSafeInteger(a.size_in_bytes)&&a.size_in_bytes>0&&a.size_in_bytes<=maxArchive,'receipt archive size');
 assert.equal(getId(a.workflow_run?.id),getId(run.id));
 assert.equal(a.workflow_run.head_sha,run.head_sha);assert.equal(a.workflow_run.head_branch,run.head_branch);
 assert.equal(getId(a.workflow_run.repository_id),getId(repository.id));
 assert.equal(getId(a.workflow_run.head_repository_id),getId(repository.id));
}
async function exactArchive({io,repo,artifact,files}){
 const zip=await io.readArchive(repo,getId(artifact.id));
 assert.ok(Buffer.isBuffer(zip),'archive bytes required');
 assert.equal(zip.length,artifact.size_in_bytes,'archive size mismatch');
 assert.equal('sha256:'+hash(zip),artifact.digest,'archive digest mismatch');
 const result=await io.readZipEntries(zip,files);
 exact(result,files);
 assert.ok(Object.values(result).every(x=>Buffer.isBuffer(x)&&x.length>0&&x.length<=maxArchive),'invalid extracted receipt');
 return result;
}
export function assertCandidateRun({authorization:a,repository,run,issue,artifacts,workflow}){
 assert.equal(repository.full_name,TEAM_REPO);getId(repository.id);
 assert.equal(getId(run.id),a.candidateRun);
 assert.equal(run.repository?.full_name,TEAM_REPO);assert.equal(run.head_repository?.full_name,TEAM_REPO);
 assert.equal(getId(run.repository?.id),getId(repository.id));assert.equal(getId(run.head_repository?.id),getId(repository.id));
 assert.equal(run.event,'issues');assert.equal(run.head_branch,'main');assert.equal(run.path,CANDIDATE_PATH);assert.equal(workflow.path,CANDIDATE_PATH);assert.equal(workflow.name,CANDIDATE_NAME);assert.equal(getId(run.workflow_id),getId(workflow.id));
 assert.equal(run.head_sha,a.source);assert.equal(run.run_attempt,1);
 assert.equal(run.status,'completed');assert.equal(run.conclusion,'success');
 assert.equal(run.actor?.login,'vmtct');assert.equal(run.triggering_actor?.login,'vmtct');
 assert.equal(run.display_title,'Team wave non-promoting candidate #'+getId(issue.number)+' @ '+a.source);assert.ok([CANDIDATE_NAME,run.display_title].includes(run.name),'unexpected API run name');
 assert.equal(issue.title,TITLE);assert.equal(issue.user?.login,'vmtct');
 assert.ok(['open','closed'].includes(issue.state),'candidate issue state');
 const {authorization:ca,bodySha256}=parseCandidateAuthority(issue.body);
 same(ca,a,['source','tree','configSha256','scope','core','evaluator','baseline']);
 assert.equal(artifacts.total_count,1);assert.ok(Array.isArray(artifacts.artifacts)&&artifacts.artifacts.length===1);
 const artifact=artifacts.artifacts[0];archiveMetadata(artifact,repository,run,{artifactId:a.candidateArtifact,name:CANDIDATE_ARTIFACT});
 return {candidateAuthority:ca,bodySha256,artifact};
}
function verifyCandidateBytes({authorization:a,ca,bodySha256,issue,files}){
 const bytes=files['candidate-receipt.json'];
 assert.equal(hash(bytes),a.candidateReceiptSha256,'candidate receipt digest mismatch');
 const candidate=parse(bytes,true),armed=parse(files['upload-armed.json'],true),returned=parse(files['uploaded-version.json'],true);
 const base={schemaVersion:1,run:a.candidateRun,attempt:1,issue:getId(issue.number),authorizationBodySha256:bodySha256,source:a.source,tree:a.tree,scope:a.scope,baseline:a.baseline,core:a.core,evaluator:a.evaluator,tag:'pino-team-wave-'+a.source+'-'+a.scope,message:'PINO Team wave '+a.source+' '+a.scope+' run '+a.candidateRun+'/1',packageManifestSha256:ca.proof.packageManifestSha256,workerSha256:ca.proof.workerSha256,sealSha256:ca.proof.sealSha256,releaseAuthorized:false};
 assert.deepEqual(armed,{...base,status:'NONPROMOTING_UPLOAD_ARMED'},'durable candidate arm mismatch');
 assert.deepEqual(returned,{...base,status:'NONPROMOTING_VERSION_RETURNED',version:a.candidateVersion,providerPerimeterVerified:false},'returned version mismatch');
 exact(candidate,['schemaVersion','kind','status','source','tree','configSha256','scope','core','evaluator','baseline','version','run','trafficChanged','publicPreviewEnabled','bundleManifestSha256','packageManifestSha256','workerSha256','sealSha256','tag','message','bindingInventory','authorizationBodySha256','providerRehearsal','releaseAuthorized']);
 same(candidate,base,['schemaVersion','run','source','tree','scope','core','evaluator','baseline','tag','message','packageManifestSha256','workerSha256','sealSha256','authorizationBodySha256','releaseAuthorized']);
 assert.equal(candidate.configSha256,a.configSha256);assert.equal(candidate.version,a.candidateVersion);
 assert.equal(candidate.kind,'TEAM_WAVE_PROTECTED_NONPROMOTING_CANDIDATE');assert.equal(candidate.status,'NONPROMOTING_CANDIDATE_PASS');
 assert.equal(candidate.trafficChanged,false);assert.equal(candidate.publicPreviewEnabled,false);assert.equal(candidate.providerRehearsal,'NOT_RUN');
 assert.match(candidate.bundleManifestSha256,digest);
 assert.ok(Array.isArray(candidate.bindingInventory)&&candidate.bindingInventory.length>0);
 for(const pair of candidate.bindingInventory)assert.ok(Array.isArray(pair)&&pair.length===2&&pair.every(x=>typeof x==='string'&&x.length>0),'invalid binding inventory');
 assert.equal(new Set(candidate.bindingInventory.map(x=>x[0])).size,candidate.bindingInventory.length,'duplicate binding names');
 return {candidate,candidateBytes:bytes};
}
function verifyPrivateLocalProof({authorization:a,ca,candidate,files}){
 const localProof=parse(files[CORE_FILES[0]]),manifest=parse(files[CORE_FILES[1]]),proof=parse(files[CORE_FILES[2]]),rehearsal=parse(files[CORE_FILES[3]]);
 const bundle=assertLocalProof(localProof,manifest,a.source,a.tree);
 assert.equal(bundle,candidate.bundleManifestSha256);
 assert.equal(proof.status,'LOCAL_PACKAGE_BYTES_PASS');assert.equal(proof.scope,a.scope);
 same(proof,a,['source','tree','configSha256']);assert.equal(proof.localDryRunManifestSha256,bundle);
 assert.equal(proof.package?.packageManifestSha256,ca.proof.packageManifestSha256);
 assert.equal(proof.package?.workerSha256,ca.proof.workerSha256);
 assert.equal(rehearsal.kind,'TEAM_WAVE_LOCAL_EXACT_BUNDLE_REHEARSAL');assert.equal(rehearsal.status,'LOCAL_EXACT_BUNDLE_PASS');
 same(rehearsal,a,['source','tree','configSha256']);assert.equal(rehearsal.localDryRunManifestSha256,bundle);
 assert.equal(rehearsal.coreSource,a.core.source);assert.equal(rehearsal.coreTree,ca.proof.coreTree);
 same(rehearsal,ca.proof,['packageManifestSha256','workerSha256']);
 assert.deepEqual(Object.keys(rehearsal.checks).sort(),[...REQUIRED_LOCAL_CHECKS].sort());
 assert.ok(Object.values(rehearsal.checks).every(v=>v==='PASS'));
 assert.equal(rehearsal.syntheticD1,true);assert.equal(rehearsal.actualCandidateBundle,true);
 for(const k of ['providerMutation','releaseAuthorized','providerBindingProof','browserVisualAcceptance','assetProviderSemanticsVerified'])assert.equal(rehearsal[k],false,k);
 return {localProof,manifest,packageProof:proof.package,isolatedRoleProof:makeIsolatedRoleProof({candidateAuthority:ca,receiptBytes:files[CORE_FILES[3]]})};
}
/** Read the exact producer records, not supplied PASS booleans. The private
 * package archive itself was verified by the candidate producer; the later
 * rehearsal must independently reopen it for exact Worker/asset execution. */
export async function readTrustedCandidateEvidence({authorization,io}){
 const a=parseCandidateEvidenceReference(authorization);
 for(const f of [io?.requestJson,io?.readArchive,io?.readZipEntries])assert.equal(typeof f,'function');
 const req=(repo,path)=>io.requestJson(repo,path);
 const [repository,run,artifacts,workflow]=await Promise.all([req(TEAM_REPO,''),req(TEAM_REPO,'/actions/runs/'+a.candidateRun),req(TEAM_REPO,'/actions/runs/'+a.candidateRun+'/artifacts?per_page=100'),req(TEAM_REPO,CANDIDATE_WORKFLOW)]);
 assert.match(run.head_sha,sha);
 const m=new RegExp('^Team wave non-promoting candidate #([1-9][0-9]*) @ '+run.head_sha+'$').exec(run.display_title);
 assert.ok(m,'invalid candidate run-name');
 const issue=await req(TEAM_REPO,'/issues/'+m[1]);assert.equal(getId(issue.number),m[1]);
 const bound=assertCandidateRun({authorization:a,repository,run,issue,artifacts,workflow});
 const candidateFiles=await exactArchive({io,repo:TEAM_REPO,artifact:bound.artifact,files:CANDIDATE_FILES});
 const ca=bound.candidateAuthority;
 const c=verifyCandidateBytes({authorization:a,ca,bodySha256:bound.bodySha256,issue,files:candidateFiles});
 const [privateRepo,privateRun,privateArtifacts]=await Promise.all([req(CORE_REPO,''),req(CORE_REPO,'/actions/runs/'+ca.proof.run),req(CORE_REPO,'/actions/runs/'+ca.proof.run+'/artifacts?per_page=100')]);
 assert.equal(privateArtifacts.total_count,2);
 assertPrivateArtifactProvenance({expected:ca.proof,repository:privateRepo,run:privateRun,artifacts:privateArtifacts.artifacts});
 const receipt=privateArtifacts.artifacts.find(x=>getId(x.id)===ca.proof.receiptArtifact.id);
 archiveMetadata(receipt,privateRepo,privateRun,{artifactId:ca.proof.receiptArtifact.id,name:'pap2606-private-exact-bundle-receipts'});
 const proofFiles=await exactArchive({io,repo:CORE_REPO,artifact:receipt,files:CORE_FILES});
 const p=verifyPrivateLocalProof({authorization:a,ca,candidate:c.candidate,files:proofFiles});
 // Re-read authority and exact run/artifact identities after the downloads.
 const [liveIssue,liveRun,liveArtifacts,livePrivateRepo,livePrivateRun,livePrivateArtifacts,liveWorkflow]=await Promise.all([req(TEAM_REPO,'/issues/'+m[1]),req(TEAM_REPO,'/actions/runs/'+a.candidateRun),req(TEAM_REPO,'/actions/runs/'+a.candidateRun+'/artifacts?per_page=100'),req(CORE_REPO,''),req(CORE_REPO,'/actions/runs/'+ca.proof.run),req(CORE_REPO,'/actions/runs/'+ca.proof.run+'/artifacts?per_page=100'),req(TEAM_REPO,CANDIDATE_WORKFLOW)]);
 const refreshed=assertCandidateRun({authorization:a,repository,run:liveRun,issue:liveIssue,artifacts:liveArtifacts,workflow:liveWorkflow});
 assert.deepEqual(refreshed.candidateAuthority,ca);assert.equal(refreshed.bodySha256,bound.bodySha256);
 assert.equal(refreshed.artifact.digest,bound.artifact.digest);assert.equal(refreshed.artifact.size_in_bytes,bound.artifact.size_in_bytes);
 assert.equal(getId(livePrivateRepo.id),getId(privateRepo.id));assert.equal(livePrivateArtifacts.total_count,2);
 assertPrivateArtifactProvenance({expected:ca.proof,repository:livePrivateRepo,run:livePrivateRun,artifacts:livePrivateArtifacts.artifacts});
 const refreshedProof=livePrivateArtifacts.artifacts.find(x=>getId(x.id)===ca.proof.receiptArtifact.id);
 assert.equal(refreshedProof.size_in_bytes,receipt.size_in_bytes);
 return {...c,...p,candidateAuthority:ca,provenance:{candidateRun:a.candidateRun,candidateArtifact:a.candidateArtifact,candidateReceiptSha256:hash(c.candidateBytes),privateProofRun:ca.proof.run,privateProofArtifact:ca.proof.receiptArtifact.id},productionAcceptance:false,providerRehearsal:'NOT_RUN'};
}
// ZIP decoding occurs in a credential-free Python standard-library subprocess.
// Only known small receipt files are returned. No extraction paths are written.
const ZIP_CODE=[
 'import base64,io,json,stat,sys,zipfile',
 'wanted=set(json.loads(sys.argv[1])); assert wanted and len(wanted)<=8',
 'limit=32*1024*1024',
 'blob=sys.stdin.buffer.read(limit+1); assert 0<len(blob)<=limit',
 'with zipfile.ZipFile(io.BytesIO(blob)) as z:',
 ' entries=z.infolist(); assert len(entries)<=32',
 ' names=[e.filename for e in entries]; assert len(names)==len(set(names))',
 ' files=[e for e in entries if not e.is_dir()]; assert {e.filename for e in files}==wanted',
 ' assert sum(e.file_size for e in files)<=limit',
 ' for e in entries:',
 '  mode=(e.external_attr>>16)&0o170000',
 '  if e.is_dir(): assert mode in (0,stat.S_IFDIR) and any(n.startswith(e.filename) for n in wanted)',
 '  else: assert mode in (0,stat.S_IFREG) and e.flag_bits&1==0 and 0<e.file_size<=limit',
 ' out={}',
 ' for e in files:',
 '  with z.open(e) as f: b=f.read(limit+1)',
 '  assert len(b)==e.file_size; out[e.filename]=base64.b64encode(b).decode("ascii")',
 ' print(json.dumps(out,separators=(",",":")))',
].join('\n');
export function readExactReceiptZip(zip,files,{python='python3',spawn=spawnSync}={}){
 assert.ok(Buffer.isBuffer(zip)&&zip.length<=maxArchive);
 assert.ok(Array.isArray(files)&&files.length>0&&files.length<=8&&new Set(files).size===files.length);
 assert.ok(files.every(n=>typeof n==='string'&&/^[a-zA-Z0-9_./-]+$/.test(n)&&!n.startsWith('/')&&!n.split('/').some(s=>!s||s==='.'||s==='..')));
 const env={...process.env};for(const k of Object.keys(env))if(/(TOKEN|SECRET|PASSWORD|CF_|CLOUDFLARE_|CREDENTIAL|API_KEY)/i.test(k))delete env[k];
 const r=spawn(python,['-I','-c',ZIP_CODE,JSON.stringify(files)],{env,input:zip,encoding:'utf8',maxBuffer:48*1024*1024,timeout:30000});
 assert.equal(r.status,0,'invalid or unreadable receipt archive');
 const decoded=JSON.parse(r.stdout);exact(decoded,files);
 return Object.fromEntries(Object.entries(decoded).map(([k,v])=>{assert.equal(typeof v,'string');return [k,Buffer.from(v,'base64')];}));
}
/** Runner-only GET adapter. Invocation belongs to an independently admitted
 * exact protected workflow, not a CLI, PR, manual local or public endpoint. */
export function createProtectedCandidateEvidenceIO({env=process.env,spawn=spawnSync}={}){
 assert.equal(env.GITHUB_REPOSITORY,TEAM_REPO);assert.equal(env.GITHUB_REF,'refs/heads/main');
 assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');
 assert.ok(env.GH_TOKEN&&env.CORE_RELEASE_GH_TOKEN);
 const call=(repo,path,archive=false)=>{
  assert.ok([TEAM_REPO,CORE_REPO].includes(repo));
  if(archive)assert.match(path,/^\/actions\/artifacts\/[1-9][0-9]*\/zip$/);
  else if(repo!==TEAM_REPO||path!==CANDIDATE_WORKFLOW)assert.match(path,/^(?:|\/issues\/[1-9][0-9]*|\/actions\/runs\/[1-9][0-9]*(?:\/artifacts\?per_page=100)?)$/);
  if(repo===CORE_REPO)assert.ok(!path.startsWith('/issues/'));
  const clean={...env};for(const k of Object.keys(clean))if(/(TOKEN|SECRET|PASSWORD|CF_|CLOUDFLARE_|CREDENTIAL|API_KEY)/i.test(k))delete clean[k];
  clean.GH_TOKEN=repo===CORE_REPO?env.CORE_RELEASE_GH_TOKEN:env.GH_TOKEN;
  clean.GH_PROMPT_DISABLED='1';
  const r=spawn('gh',['api','-X','GET','/repos/'+repo+path],{env:clean,encoding:null,maxBuffer:maxArchive+65536,timeout:90000});
  assert.equal(r.status,0,'trusted evidence GET failed');
  assert.ok(Buffer.isBuffer(r.stdout)&&r.stdout.length>0&&r.stdout.length<=maxArchive);
  return archive?r.stdout:JSON.parse(r.stdout.toString('utf8'));
 };
 return {requestJson:(repo,path)=>call(repo,path),readArchive:(repo,artifact)=>call(repo,'/actions/artifacts/'+getId(artifact)+'/zip',true),readZipEntries:(zip,files)=>readExactReceiptZip(zip,files,{spawn})};
}
