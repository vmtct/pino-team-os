
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {credentialPolicySha256} from './team-m12-greenfield-credential-admission.mjs';
import {assertM12PreparationAdmission,exactM12PlanApprovalBody,prepareM12NativeRunPlan} from './team-m12-greenfield-run-preparation.mjs';
const repo='vmtct/pino-team-os',title='Team M12 Greenfield protected disposable cohort',head='a'.repeat(40),tree='b'.repeat(40),runId='999999999999991',envName='g5-team-private-rehearsal';
function fixture(){
 const env={GITHUB_REPOSITORY:repo,GITHUB_EVENT_NAME:'issues',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_ACTOR:'vmtct',GITHUB_TRIGGERING_ACTOR:'vmtct',PINO_M12_PROTECTED_ENVIRONMENT:envName,GITHUB_RUN_ID:runId,GITHUB_SHA:head,GH_TOKEN:'synthetic-native-gh-token-only'};
 const issue={number:9999,title,user:{login:'vmtct'},state:'open',body:JSON.stringify({schemaVersion:1,scope:'ho-bo-tos-mvp-v1',mode:'EXACT_DISPOSABLE_COHORT_ONLY',workflowHead:head,workflowTree:tree,inputSha256:'b2c573ed14a2405b228381bd02ca5e17b4c02f19949ca83e25f2b6887e7237fa',sourceReviewRun:49093861994,policySha256:credentialPolicySha256,scopeAdmission:'EXPLICIT_ACCOUNT_SCOPE_AND_DISPOSABLE_FENCE_APPROVED',topologyTemplateSha256:'6d7b2a29fdf6b83dbb08986a2b1223dd9a6f900a0645531685c5feee86f38b04',releaseAuthorized:false},null,2)};
 const run={id:Number(runId),repository:{full_name:repo},head_repository:{full_name:repo},event:'issues',run_attempt:1,status:'in_progress',head_branch:'main',head_sha:head,path:'.github/workflows/team-wave-qualified-private-rehearsal.yml',actor:{login:'vmtct'},triggering_actor:{login:'vmtct'},display_title:title+' #'+issue.number+' @ '+head};
 return {env,issue,run,event:{repository:{id:1330753990,full_name:repo},action:'opened',sender:{login:'vmtct'},issue:structuredClone(issue)},approvals:[{user:{login:'vmtct'},state:'approved',environments:[{id:30147725143,name:envName}]}],main:{ref:'refs/heads/main',object:{sha:head}},checkout:{head,tree,clean:true}};
}
test('preparation is distinct from exact-run plan approval and cannot admit release',()=>{
 const x=fixture(),a=assertM12PreparationAdmission(x),p={kind:'M12_PREPARED_PRIVATE_OPERATOR_SOURCE',runId,planSha256:'c'.repeat(64),seedSha256:'d'.repeat(64),hostedAuthorized:false,releaseAuthorized:false,nativePlanAdmission:'REQUIRED'};
 const body=exactM12PlanApprovalBody({admission:a,proof:p});const b=JSON.parse(body.split('\n').slice(1).join('\n'));assert.equal(b.issueBodySha256,createHash('sha256').update(x.issue.body).digest('hex'));assert.equal(b.runId,runId);assert.equal(b.releaseAuthorized,false);
 assert.throws(()=>exactM12PlanApprovalBody({admission:a,proof:{...p,releaseAuthorized:true}}));
});
test('missing review, source drift, wrong workflow or issue replay stop preparation',()=>{for(const mutate of [x=>x.approvals=[],x=>x.run.run_attempt=2,x=>x.main.object.sha='f'.repeat(40),x=>x.issue.body+=' ',x=>x.checkout.clean=false,x=>x.run.path='untrusted',x=>x.event.sender.login='other']){const x=fixture();mutate(x);assert.throws(()=>assertM12PreparationAdmission(x));}});
test('no native scope review prevents artifact transport and seed generation',async()=>{const x=fixture();let calls=0;await assert.rejects(()=>prepareM12NativeRunPlan({env:x.env,event:x.event,checkout:async()=>x.checkout,coreCheckout:'not-reached',inputBytes:Buffer.from('{}'),spawn:()=>{calls++;throw Error('unexpected subprocess')},fetchImpl:async(url,o)=>{assert.equal(o.method,'GET');if(url.endsWith('/approvals'))return Response.json([]);if(url.endsWith('/issues/9999'))return Response.json(x.issue);if(url.endsWith('/git/ref/heads/main'))return Response.json(x.main);return Response.json(x.run)}}));assert.equal(calls,0);});
