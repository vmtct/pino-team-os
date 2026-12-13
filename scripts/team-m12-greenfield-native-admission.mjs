
/** PAP-2724: native GitHub admission for the Greenfield disposable cohort.
 * Read-only, no issue creation, workflow dispatch, review or secret mutation.
 * An actual separately approved native run and exact plan admission are
 * prerequisites. Source-only approval is not hosted approval. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {exactResources} from './team-m12-greenfield-lifecycle-simulation.mjs';
import {credentialPolicyDraft,credentialPolicySha256} from './team-m12-greenfield-credential-admission.mjs';
const repo='vmtct/pino-team-os',environment='g5-team-private-rehearsal',envId=30147725143;
const title='Team M12 Greenfield protected disposable cohort',workflow='.github/workflows/team-wave-qualified-private-rehearsal.yml';
const inputSha='b2c573ed14a2405b228381bd02ca5e17b4c02f19949ca83e25f2b6887e7237fa';
const templateSha='6d7b2a29fdf6b83dbb08986a2b1223dd9a6f900a0645531685c5feee86f38b04';
const planPrefix='PAP-2724 M12 EXACT DISPOSABLE PLAN APPROVAL'+'\n';
const sha40=/^[a-f0-9]{40}$/,sha64=/^[a-f0-9]{64}$/,id=/^[1-9][0-9]{0,14}$/;
const hash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex');
const exact=(a,b)=>assert.deepEqual(Object.keys(a).sort(),[...b].sort());
export function parseM12HostedAuthority(body){
 assert.equal(typeof body,'string');assert.ok(Buffer.byteLength(body)<8192);
 const a=JSON.parse(body);
 exact(a,['schemaVersion','scope','mode','workflowHead','workflowTree','inputSha256','sourceReviewRun','policySha256','scopeAdmission','topologyTemplateSha256','releaseAuthorized']);
 assert.equal(a.schemaVersion,1);assert.equal(a.scope,'ho-bo-tos-mvp-v1');assert.equal(a.mode,'EXACT_DISPOSABLE_COHORT_ONLY');
 assert.match(a.workflowHead,sha40);assert.match(a.workflowTree,sha40);
 assert.equal(a.inputSha256,inputSha);assert.equal(a.sourceReviewRun,49093861994);
 assert.equal(a.policySha256,credentialPolicySha256);assert.equal(a.scopeAdmission,'EXPLICIT_ACCOUNT_SCOPE_AND_DISPOSABLE_FENCE_APPROVED');
 assert.equal(a.topologyTemplateSha256,templateSha);
 assert.equal(a.releaseAuthorized,false);
 assert.equal(body,JSON.stringify(a,null,2),'noncanonical hosted authority');
 return {a,bodySha256:createHash('sha256').update(body).digest('hex')};
}
export function assertM12NativeHostedAdmission({event,issue,run,main,checkout,approvals,sourceReview,plan,seedSha256,planApproval,allowCleanupDrift=false}){
 const draft=credentialPolicyDraft();exactResources(plan);
 assert.equal(event.repository.full_name,repo);assert.equal(event.issue.title,title);assert.equal(event.issue.user.login,'vmtct');
 // Immutable scope issue and separate exact-plan approval are independent.
 assert.equal(event.action,'opened');assert.equal(issue.title,title);assert.equal(issue.user.login,'vmtct');assert.ok(allowCleanupDrift?['open','closed'].includes(issue.state):issue.state==='open');assert.equal(issue.number,event.issue.number);assert.equal(issue.body,event.issue.body);
 const {a,bodySha256}=parseM12HostedAuthority(issue.body);
 assert.equal(run.repository.full_name,repo);assert.equal(run.head_repository.full_name,repo);
 assert.equal(String(run.id),plan.runId);assert.notEqual(plan.runId,'1');assert.equal(run.event,'issues');assert.equal(run.run_attempt,1);assert.equal(run.head_branch,'main');assert.equal(run.status,'in_progress');
 assert.equal(run.actor.login,'vmtct');assert.equal(run.triggering_actor.login,'vmtct');assert.equal(run.path,workflow);
 assert.equal(run.display_title,title+' #'+issue.number+' @ '+a.workflowHead);
 assert.equal(run.head_sha,a.workflowHead);if(!allowCleanupDrift)assert.equal(main,a.workflowHead);else assert.match(main,sha40);assert.equal(checkout.head,a.workflowHead);assert.equal(checkout.tree,a.workflowTree);assert.equal(checkout.clean,true);
 assert.match(seedSha256,sha64);const planHash=hash(plan);
 assert.equal(sourceReview.id,49093861994);assert.equal(sourceReview.head_sha,'ac0d2474e3f03d794aeb1d193d84f2beee635454');assert.equal(sourceReview.event,'issues');assert.equal(sourceReview.run_attempt,1);assert.equal(sourceReview.status,'completed');assert.equal(sourceReview.conclusion,'success');assert.equal(sourceReview.path,workflow);assert.equal(sourceReview.repository.full_name,repo);assert.equal(sourceReview.actor.login,'vmtct');
 assert.ok(Array.isArray(approvals));
 const matching=approvals.filter(r=>Array.isArray(r.environments)&&r.environments.some(e=>e.id===envId||e.name===environment));
 assert.equal(matching.length,1,'exact native review history required');
 const approval=matching[0];assert.equal(approval.state,'approved');assert.equal(approval.user.login,'vmtct');
 assert.deepEqual(approval.environments.map(e=>({id:e.id,name:e.name})),[{id:envId,name:environment}]);
 // Native issue comment is a separate exact-plan decision made only after
 // the current protected run prepares a fresh seed. No secret in comment.
 assert.ok(planApproval&&planApproval.user?.login==='vmtct'&&planApproval.user?.type==='User');
 assert.match(String(planApproval.id),id);assert.equal(planApproval.created_at,planApproval.updated_at);
 assert.ok(Number.isFinite(Date.parse(run.created_at))&&Date.parse(planApproval.created_at)>=Date.parse(run.created_at));
 assert.equal(planApproval.issue_url,'https://api.github.com/repos/'+repo+'/issues/'+issue.number);
 const expectedPlanBody=planPrefix+JSON.stringify({runId:plan.runId,workflowHead:a.workflowHead,issueBodySha256:bodySha256,planSha256:planHash,seedSha256,policySha256:credentialPolicySha256,releaseAuthorized:false},null,2);
 assert.equal(planApproval.body,expectedPlanBody,'exact run-specific Founder plan approval missing');
 const reviewDigest=hash({bodySha256,runId:plan.runId,environment,environmentId:envId,state:approval.state,reviewer:approval.user.login,workflowHead:a.workflowHead,planSha256:planHash,seedSha256,planApprovalId:String(planApproval.id),planApprovalBodySha256:createHash('sha256').update(expectedPlanBody).digest('hex')});
 return {kind:'M12_NATIVE_PROTECTED_CREDENTIAL_ADMISSION',repository:repo,workflowHead:a.workflowHead,runId:plan.runId,planHash,policySha256:credentialPolicySha256,environment,event:'issues',branch:'refs/heads/main',attempt:1,nativeReviewReadback:true,reviewState:'approved',reviewer:'vmtct',scopeAdmission:a.scopeAdmission,providerScope:draft.providerScope,namespaceScope:draft.namespaceScope,policyReadbackSource:'AUTHORIZED_ACCOUNT_POLICY_DETAILS',synthetic:false,releaseAuthorized:false,approvalReceiptSha256:reviewDigest};
}
/** Strict adapter for a subsequently admitted native runner. Does not
 * establish the missing native plan admission workflow by itself. */
export function createM12NativeAdmissionReader({env,event,plan,seedSha256,planApprovalId,checkout,fetchImpl=fetch}){
 exactResources(plan);assert.equal(env.GITHUB_REPOSITORY,repo);assert.equal(env.GITHUB_REF,'refs/heads/main');assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.equal(env.GITHUB_RUN_ID,plan.runId);assert.equal(env.GITHUB_ACTOR,'vmtct');assert.equal(env.GITHUB_TRIGGERING_ACTOR,'vmtct');assert.equal(env.PINO_M12_PROTECTED_ENVIRONMENT,environment);assert.match(env.GITHUB_SHA,sha40);
 assert.equal(typeof checkout,'function');assert.equal(typeof fetchImpl,'function');assert.ok(typeof env.GH_TOKEN==='string'&&env.GH_TOKEN.length>=24&&!/\s/.test(env.GH_TOKEN));assert.match(String(event.issue.number),id);assert.match(String(planApprovalId),id);
 const issuePath='/issues/'+event.issue.number,runPath='/actions/runs/'+plan.runId,commentPath='/issues/comments/'+planApprovalId,allowed=new Set([issuePath,runPath,runPath+'/approvals','/git/ref/heads/main','/actions/runs/49093861994',commentPath]);
 const get=async path=>{
  assert.ok(allowed.has(path));let r;try{r=await fetchImpl('https://api.github.com/repos/'+repo+path,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+env.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(30000)});}catch{throw Error('M12_NATIVE_ADMISSION_TRANSPORT_FAILED')}
  if(!r?.ok)throw Error('M12_NATIVE_ADMISSION_HTTP_'+(Number.isInteger(r?.status)?r.status:'UNKNOWN'));
  return r.json();
 };
 let admitted=null;
 return async purpose=>{
  assert.ok(['READ','CREATE','CLEANUP'].includes(purpose));const [issue,run,approvals,ref,sourceReview,local,planApproval]=await Promise.all([get(issuePath),get(runPath),get(runPath+'/approvals'),get('/git/ref/heads/main'),get('/actions/runs/49093861994'),checkout(),get(commentPath)]);
  assert.equal(ref.ref,'refs/heads/main');
  const allowCleanupDrift=admitted!==null&&purpose!=='CREATE';
  if(!allowCleanupDrift)assert.equal(ref.object.sha,env.GITHUB_SHA);
  const receipt=assertM12NativeHostedAdmission({event,issue,run,main:ref.object.sha,checkout:local,approvals,sourceReview,plan,seedSha256,planApproval,allowCleanupDrift});
  if(admitted===null)admitted=structuredClone(receipt);else assert.deepEqual(receipt,admitted,'native admission identity drift');
  return receipt;
 };
}
