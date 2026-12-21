
/** PAP-2724 run-specific plan preparation for the protected cohort.
 * Native scope admission precedes artifact retrieval and synthetic generation.
 * Returns an in-process operator, not an execution authorization.
 * Only digests/counts are suitable for the Founder plan-review surface.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseM12HostedAuthority} from './team-m12-greenfield-native-admission.mjs';
import {credentialPolicySha256} from './team-m12-greenfield-credential-admission.mjs';
import {loadM12ExactArtifacts,createM12HostedArtifactReader} from './team-m12-greenfield-hosted-inputs.mjs';
import {generateM12NativeSyntheticSeed} from './team-m12-greenfield-native-seed-generator.mjs';
import {prepareM12PrivateOperator} from './team-m12-greenfield-private-operator.mjs';
const repo='vmtct/pino-team-os',title='Team M12 Greenfield protected disposable cohort',path='.github/workflows/team-wave-qualified-private-rehearsal.yml',envName='g5-team-private-rehearsal';
const sha=b=>createHash('sha256').update(b).digest('hex'),id=/^[1-9][0-9]{0,14}$/;
export function assertM12PreparationAdmission({env,event,issue,run,approvals,main,checkout}){
 assert.equal(env.GITHUB_REPOSITORY,repo);assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_REF,'refs/heads/main');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.equal(env.GITHUB_ACTOR,'vmtct');assert.equal(env.GITHUB_TRIGGERING_ACTOR,'vmtct');assert.equal(env.PINO_M12_PROTECTED_ENVIRONMENT,envName);assert.match(env.GITHUB_RUN_ID,id);assert.notEqual(env.GITHUB_RUN_ID,'1');
 assert.equal(event.repository.id,1330753990);assert.equal(event.repository.full_name,repo);assert.equal(event.action,'opened');assert.equal(event.sender.login,'vmtct');assert.equal(event.issue.user.login,'vmtct');assert.equal(event.issue.title,title);
 assert.equal(issue.number,event.issue.number);assert.equal(issue.title,title);assert.equal(issue.user.login,'vmtct');assert.equal(issue.state,'open');assert.equal(issue.body,event.issue.body);
 const {a,bodySha256}=parseM12HostedAuthority(issue.body);
 assert.equal(a.workflowHead,env.GITHUB_SHA);assert.equal(checkout.head,a.workflowHead);assert.equal(checkout.tree,a.workflowTree);assert.equal(checkout.clean,true);assert.equal(main.ref,'refs/heads/main');assert.equal(main.object.sha,a.workflowHead);
 assert.equal(String(run.id),env.GITHUB_RUN_ID);assert.equal(run.repository.full_name,repo);assert.equal(run.head_repository.full_name,repo);assert.equal(run.event,'issues');assert.equal(run.run_attempt,1);assert.equal(run.status,'in_progress');assert.equal(run.head_branch,'main');assert.equal(run.head_sha,a.workflowHead);assert.equal(run.path,path);assert.equal(run.actor.login,'vmtct');assert.equal(run.triggering_actor.login,'vmtct');assert.equal(run.display_title,title+' #'+issue.number+' @ '+a.workflowHead);
 const review=approvals.filter(x=>x.environments?.some(e=>e.id===30147725143||e.name===envName));assert.equal(review.length,1);assert.equal(review[0].user.login,'vmtct');assert.equal(review[0].state,'approved');assert.deepEqual(review[0].environments.map(e=>({id:e.id,name:e.name})),[{id:30147725143,name:envName}]);
 return {runId:env.GITHUB_RUN_ID,workflowHead:a.workflowHead,bodySha256,issue:issue.number,releaseAuthorized:false};
}
export function exactM12PlanApprovalBody({admission,proof}){
 assert.equal(proof.kind,'M12_PREPARED_PRIVATE_OPERATOR_SOURCE');assert.equal(proof.runId,admission.runId);assert.equal(proof.hostedAuthorized,false);assert.equal(proof.releaseAuthorized,false);assert.equal(proof.nativePlanAdmission,'REQUIRED');
 for(const x of [proof.planSha256,proof.seedSha256,admission.bodySha256])assert.match(x,/^[a-f0-9]{64}$/);
 return 'PAP-2724 M12 EXACT DISPOSABLE PLAN APPROVAL\n'+JSON.stringify({runId:admission.runId,workflowHead:admission.workflowHead,issueBodySha256:admission.bodySha256,planSha256:proof.planSha256,seedSha256:proof.seedSha256,policySha256:credentialPolicySha256,releaseAuthorized:false},null,2);
}
export async function prepareM12NativeRunPlan({env,event,checkout,coreCheckout,inputBytes,fetchImpl=fetch,spawn}){
 assert.equal(typeof checkout,'function');assert.equal(typeof fetchImpl,'function');assert.match(String(event.issue.number),id);assert.match(env.GITHUB_RUN_ID,id);assert.ok(typeof env.GH_TOKEN==='string'&&env.GH_TOKEN.length>=24&&!/\s/.test(env.GH_TOKEN));
 const base='https://api.github.com/repos/'+repo,runPath='/actions/runs/'+env.GITHUB_RUN_ID;
 const get=async p=>{let r;try{r=await fetchImpl(base+p,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+env.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(30000)});}catch{throw Error('M12_PREPARATION_NATIVE_READ_STOP')}if(!r?.ok)throw Error('M12_PREPARATION_NATIVE_HTTP_'+(Number.isInteger(r?.status)?r.status:'UNKNOWN'));return r.json()};
 const admit=async()=>{const [issue,run,approvals,main,local]=await Promise.all([get('/issues/'+event.issue.number),get(runPath),get(runPath+'/approvals'),get('/git/ref/heads/main'),checkout()]);return {issue,run,admission:assertM12PreparationAdmission({env,event,issue,run,approvals,main,checkout:local})}};
 const initial=await admit();
 const artifactInputs=loadM12ExactArtifacts({inputBytes,read:createM12HostedArtifactReader({env,...(spawn?{spawn}:{})})});
 const seedPackage=generateM12NativeSyntheticSeed({coreCheckout,env,...(spawn?{spawn}:{})});
 const operator=prepareM12PrivateOperator({runId:initial.admission.runId,inputBytes,teamPackage:artifactInputs.teamPackage,coreArchives:artifactInputs.coreArchives,coreLockBytes:readFileSync(join(coreCheckout,'package-lock.json')),seedPackage});
 assert.deepEqual((await admit()).admission,initial.admission);
 const approvalBody=exactM12PlanApprovalBody({admission:initial.admission,proof:operator.proof});
 return {operator,issue:initial.issue,run:initial.run,approvalBody,proof:{...operator.proof,issue:initial.issue.number,workflowHead:initial.admission.workflowHead,artifactReadback:artifactInputs.proof.archives,planApprovalBodySha256:sha(approvalBody),nativeScopeReview:true,providerMutation:false,hostedAuthorized:false,releaseAuthorized:false}};
}
