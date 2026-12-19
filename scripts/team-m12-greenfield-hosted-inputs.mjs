
/** PAP-2724: immutable input retrieval for the existing protected M12 operator.
 * All GitHub reads are pinned to the four admitted archives. No arbitrary
 * artifact selector, build from current main, provider effect or release authority.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {PINS as teamPins,assertDraft} from './team-m12-greenfield-source-review.mjs';
import {CORE_OPEN_PACKAGE_PINS as core} from './team-m12-greenfield-core-open-package.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const teamRepo='vmtct/pino-team-os',coreRepo='vmtct/pino-core';
export const M12_ARTIFACT_PINS=Object.freeze({
 producer:Object.freeze({repo:coreRepo,run:core.producerRun,artifact:core.producerArtifact,name:'greenfield-source-evidence-47883772945-1',bytes:3040007,digest:core.producerArchive,head:core.source,event:'workflow_dispatch',workflow:'.github/workflows/core-greenfield-source-preflight.yml'}),
 review:Object.freeze({repo:coreRepo,run:core.reviewRun,artifact:core.reviewArtifact,name:'greenfield-artifact-review-47885781207-1',bytes:964,digest:core.reviewArchive,head:core.source,event:'workflow_dispatch',workflow:'.github/workflows/core-greenfield-artifact-review.yml'}),
 open:Object.freeze({repo:coreRepo,run:core.openRun,artifact:core.openArtifact,name:'greenfield-protected-reopen-48017446480-1',bytes:6825,digest:core.openArchive,head:'d19408beaf13deaa66b873160b38f27dbabd7eb2',event:'issues',workflow:'.github/workflows/core-greenfield-production-release.yml'})
});
const path=(repo,p)=>'repos/'+repo+p;
const artifactPath=p=>path(p.repo,'/actions/artifacts/'+p.artifact);
const runPath=p=>path(p.repo,'/actions/runs/'+p.run);
const teamArtifact=path(teamRepo,'/actions/artifacts/'+teamPins.artifact),teamRun=path(teamRepo,'/actions/runs/'+teamPins.run),teamCommit=path(teamRepo,'/git/commits/'+teamPins.teamSource);
const allowed=new Map([[teamArtifact,teamRepo],[teamArtifact+'/zip',teamRepo],[teamRun,teamRepo],[teamCommit,teamRepo]]);
for(const p of Object.values(M12_ARTIFACT_PINS))for(const x of [artifactPath(p),artifactPath(p)+'/zip',runPath(p)])allowed.set(x,p.repo);
export function createM12HostedArtifactReader({env=process.env,spawn=spawnSync}={}){
 assert.equal(env.GITHUB_REPOSITORY,teamRepo);assert.equal(env.GITHUB_REF,'refs/heads/main');assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.equal(env.GITHUB_ACTOR,'vmtct');assert.equal(env.GITHUB_TRIGGERING_ACTOR,'vmtct');
 assert.equal(env.PINO_M12_PROTECTED_ENVIRONMENT,'g5-team-private-rehearsal');assert.match(env.GITHUB_RUN_ID,/^[1-9][0-9]{0,14}$/);
 for(const k of ['GH_TOKEN','CORE_RELEASE_GH_TOKEN'])assert.ok(typeof env[k]==='string'&&env[k].length>=24&&!/\s/.test(env[k]));
 const child={};for(const k of ['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','HOME','USERPROFILE','LANG','LC_ALL'])if(typeof env[k]==='string')child[k]=env[k];
 return endpoint=>{
  assert.ok(allowed.has(endpoint),'unadmitted artifact endpoint');
  const token=allowed.get(endpoint)===coreRepo?env.CORE_RELEASE_GH_TOKEN:env.GH_TOKEN;
  const r=spawn('gh',['api','--hostname','github.com','--method','GET',endpoint],{env:{...child,GH_TOKEN:token,GH_PROMPT_DISABLED:'1',GIT_TERMINAL_PROMPT:'0'},encoding:null,maxBuffer:8*1024*1024,timeout:90000,stdio:['ignore','pipe','ignore']});
  if(r.error||r.status!==0)throw Error('M12_PINNED_ARTIFACT_READ_STOP');
  assert.ok(Buffer.isBuffer(r.stdout)&&r.stdout.length>0&&r.stdout.length<=8*1024*1024);
  return r.stdout;
 };
}
export function loadM12ExactArtifacts({inputBytes,read}){
 const input=assertDraft(inputBytes);assert.equal(typeof read,'function');
 const get=p=>{assert.ok(allowed.has(p));const b=read(p);assert.ok(Buffer.isBuffer(b)&&b.length>0&&b.length<=8*1024*1024);return b};
 const json=p=>JSON.parse(get(p).toString('utf8'));
 const teamPackage={run:json(teamRun),artifact:json(teamArtifact),commit:json(teamCommit)};
 const c=input.candidate;
 assert.equal(teamPackage.run.id,teamPins.run);assert.equal(teamPackage.run.head_sha,c.source);assert.equal(teamPackage.run.repository.full_name,teamRepo);assert.equal(teamPackage.run.status,'completed');assert.equal(teamPackage.run.conclusion,'success');assert.equal(teamPackage.run.run_attempt,1);
 assert.equal(teamPackage.artifact.id,teamPins.artifact);assert.equal(teamPackage.artifact.workflow_run.id,teamPins.run);assert.equal(teamPackage.artifact.expired,false);assert.equal(teamPackage.artifact.size_in_bytes,teamPins.archiveBytes);assert.equal(teamPackage.artifact.digest,'sha256:'+c.archive);
 assert.equal(teamPackage.commit.sha,c.source);assert.equal(teamPackage.commit.tree.sha,c.tree);
 teamPackage.archive=get(teamArtifact+'/zip');assert.equal(teamPackage.archive.length,teamPins.archiveBytes);assert.equal(sha(teamPackage.archive),c.archive);
 const coreArchives={},observations=[];
 for(const [key,p] of Object.entries(M12_ARTIFACT_PINS)){
  const a=json(artifactPath(p)),r=json(runPath(p));
  assert.equal(a.id,p.artifact);assert.equal(a.name,p.name);assert.equal(a.expired,false);assert.equal(a.size_in_bytes,p.bytes);assert.equal(a.digest,'sha256:'+p.digest);assert.equal(a.workflow_run.id,p.run);
  assert.equal(r.id,p.run);assert.equal(r.repository.full_name,p.repo);assert.equal(r.head_sha,p.head);assert.equal(r.event,p.event);assert.equal(r.path,p.workflow);assert.equal(r.status,'completed');assert.equal(r.conclusion,'success');assert.equal(r.run_attempt,1);
  const b=get(artifactPath(p)+'/zip');assert.equal(b.length,p.bytes);assert.equal(sha(b),p.digest);coreArchives[key]=b;
  observations.push({key,run:p.run,artifact:p.artifact,archiveSha256:p.digest});
 }
 return {teamPackage,coreArchives,proof:{kind:'M12_EXACT_HOSTED_INPUT_ARTIFACTS_READBACK',teamSource:c.source,teamTree:c.tree,teamArtifact:c.artifact,teamArchiveSha256:c.archive,coreArchives:observations,archives:4,providerMutation:false,hostedAuthorized:false,releaseAuthorized:false}};
}
