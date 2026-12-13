
/** PAP-2724 Greenfield-only source review. No CF credentials or provider effects. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {verifyM12SourcePackage} from './team-m12-protected-source-review.mjs';
export const PINS=Object.freeze({repository:'vmtct/pino-team-os',repositoryId:1330753990,title:'Team M12 Greenfield protected source review',scope:'ho-bo-tos-mvp-v1',teamSource:'ce922500bf1a3643056724ec532de23beb2a26e7',teamTree:'94040b36b89c491851f4a3d0b068ad2a7cc869a8',artifact:16608921188,run:48954478168,archiveBytes:6638938,coreSource:'63eaab0c0c613908047c197d00ff9e6414d5ce5b',coreTree:'ad34efc0cb1f1edd79b4416fabfffb9bbd65814a',coreVersion:'f38cb133-8201-47a3-8de1-3812314a762f',input:'b2c573ed14a2405b228381bd02ca5e17b4c02f19949ca83e25f2b6887e7237fa'});
const sha=b=>createHash('sha256').update(b).digest('hex');
export function assertDraft(bytes){
 assert.ok(Buffer.isBuffer(bytes));assert.equal(sha(bytes),PINS.input);
 const a=JSON.parse(bytes);assert.equal(a.kind,'PAP2724_M12_GREENFIELD_INPUT_DRAFT');assert.equal(a.scope,PINS.scope);
 assert.equal(a.candidate.source,PINS.teamSource);assert.equal(a.candidate.tree,PINS.teamTree);assert.equal(a.candidate.artifact,PINS.artifact);assert.equal(a.candidate.run,PINS.run);
 assert.equal(a.core.source,PINS.coreSource);assert.equal(a.core.tree,PINS.coreTree);assert.equal(a.core.version,PINS.coreVersion);
 assert.equal(a.desiredFlags.PAP2715_HO_PRODUCTION_COMPATIBILITY,'disabled');assert.equal(a.liveCohort,'GREENFIELD_FOUNDER_ONLY');
 assert.equal(a.isolatedRehearsal.syntheticOnly,true);assert.equal(a.isolatedRehearsal.liveData,false);assert.equal(a.isolatedRehearsal.liveBindingWrites,false);assert.equal(a.isolatedRehearsal.publicIngress,false);
 for(const k of ['legacyPilotReceiptAccepted','hostedAuthorized','providerMutation','sendable','releaseAuthorized','productionAcceptance'])assert.equal(a[k],false);
 return a;
}
export function assertGreenfieldReviewEvent(event,runtime,bytes){
 assertDraft(bytes);
 assert.equal(runtime.event,'issues');assert.equal(runtime.actor,'vmtct');assert.equal(runtime.triggeringActor,'vmtct');assert.equal(runtime.attempt,'1');assert.equal(runtime.ref,'refs/heads/main');assert.match(runtime.sha,/^[a-f0-9]{40}$/);assert.equal(runtime.checkout,runtime.sha);
 assert.equal(event.action,'opened');assert.equal(event.repository?.id,PINS.repositoryId);assert.equal(event.repository?.full_name,PINS.repository);assert.equal(event.sender?.login,'vmtct');assert.equal(event.issue?.user?.login,'vmtct');assert.equal(event.issue?.state,'open');assert.equal(event.issue?.title,PINS.title);assert.ok(Number.isSafeInteger(event.issue?.number)&&event.issue.number>0);
 const expected=['scope: '+PINS.scope,'mode: greenfield-source-review-only','workflow-head: '+runtime.sha,'team-source: '+PINS.teamSource,'team-artifact: '+PINS.artifact,'core-serving-source: '+PINS.coreSource,'core-serving-version: '+PINS.coreVersion,'greenfield-input-sha256: '+PINS.input].join('\n');
 assert.ok(typeof event.issue.body==='string'&&event.issue.body.length<=1024);assert.equal(event.issue.body.replaceAll('\r\n','\n').replace(/\n$/,''),expected);
}
export function verifyGreenfieldSourcePackage({run,artifact,commit,archive,inputBytes}){
 assertDraft(inputBytes);
 const old=verifyM12SourcePackage({run,artifact,commit,archive});
 assert.equal(old.teamSource,PINS.teamSource);assert.equal(old.teamTree,PINS.teamTree);assert.equal(old.teamCiRun,PINS.run);assert.equal(old.teamArtifact,PINS.artifact);
 // Reuse Team byte checks, NOT the former Core control-chain qualification.
 return {kind:'M12_GREENFIELD_PROTECTED_SOURCE_PACKAGE_READBACK',schemaVersion:1,scope:PINS.scope,teamSource:PINS.teamSource,teamTree:PINS.teamTree,teamCiRun:PINS.run,teamArtifact:PINS.artifact,archiveSha256:old.archiveSha256,coreServingSourcePin:PINS.coreSource,coreServingTreePin:PINS.coreTree,coreServingVersionPin:PINS.coreVersion,inputSha256:PINS.input,coreProviderFreshness:'NOT_RUN',coreCompatibility:'DEFERRED_DISABLED',protectedSmoke:'NOT_RUN',sourceOnly:true,providerQualification:false,hostedAuthorized:false,productionAcceptance:false,releaseAuthorized:false,sendable:false};
}
function main(){
 const env=process.env;
 const inputBytes=readFileSync(new URL('./fixtures/pap2724-greenfield-input-draft.json',import.meta.url));
 const event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 assertGreenfieldReviewEvent(event,{event:env.GITHUB_EVENT_NAME,actor:env.GITHUB_ACTOR,triggeringActor:env.GITHUB_TRIGGERING_ACTOR,attempt:env.GITHUB_RUN_ATTEMPT,ref:env.GITHUB_REF,sha:env.GITHUB_SHA,checkout:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()},inputBytes);
 const repo='repos/'+PINS.repository,ap=repo+'/actions/artifacts/'+PINS.artifact;
 const get=(p,maxBuffer=512*1024)=>execFileSync('gh',['api','--hostname','github.com','--method','GET',p],{maxBuffer,timeout:60000,stdio:['ignore','pipe','ignore']});
 const json=p=>JSON.parse(get(p));
 const result=verifyGreenfieldSourcePackage({run:json(repo+'/actions/runs/'+PINS.run),artifact:json(ap),commit:json(repo+'/git/commits/'+PINS.teamSource),archive:get(ap+'/zip',PINS.archiveBytes+1024),inputBytes});
 process.stdout.write(JSON.stringify(result)+'\n');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main();
