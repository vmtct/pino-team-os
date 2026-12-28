import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {buildM12PreparedPlanComment,findM12ExactPlanDecision,createM12PlanDecisionIO} from './team-m12-greenfield-hosted-entry.mjs';
const repo='vmtct/pino-team-os',head='a'.repeat(40),runId='999999999999991',title='Team M12 Greenfield protected disposable cohort',issue={number:42,title,state:'open',user:{login:'vmtct'},body:'fixture scope'};
const approvalBody='PAP-2724 M12 EXACT DISPOSABLE PLAN APPROVAL\n'+JSON.stringify({runId,releaseAuthorized:false});
const prepared={issue,approvalBody,proof:{kind:'M12_PREPARED_PRIVATE_OPERATOR_SOURCE',runId,workflowHead:head,planSha256:'b'.repeat(64),seedSha256:'c'.repeat(64),planApprovalBodySha256:createHash('sha256').update(approvalBody).digest('hex'),nativeScopeReview:true,artifactReadback:4,exactAssets:297,exactMigrations:219,eligibleActionSafety:'NOT_RUN',providerMutation:false,hostedAuthorized:false,releaseAuthorized:false}};
const c={id:123,body:buildM12PreparedPlanComment(prepared),user:{login:'github-actions[bot]',type:'Bot'},created_at:'2026-12-13T11:00:00Z',updated_at:'2026-12-13T11:00:00Z'};
const approval={id:124,body:approvalBody,user:{login:'vmtct',type:'User'},created_at:'2026-12-13T11:01:00Z',updated_at:'2026-12-13T11:01:00Z',issue_url:'https://api.github.com/repos/'+repo+'/issues/42'};
test('only exact post-preparation Founder comment may admit execution',()=>{
 assert.equal(findM12ExactPlanDecision({comments:[c],prepared,preparedComment:c}),null);assert.equal(findM12ExactPlanDecision({comments:[c,approval],prepared,preparedComment:c}),'124');
 for(const x of [{...approval,body:approvalBody+' '},{...approval,user:{login:'github-actions[bot]',type:'Bot'}},{...approval,id:122},{...approval,updated_at:'2026-12-13T11:02:00Z'}])assert.throws(()=>findM12ExactPlanDecision({comments:[c,x],prepared,preparedComment:c}));
 assert.throws(()=>findM12ExactPlanDecision({comments:[c,approval,approval],prepared,preparedComment:c}));
});
test('one preparation comment, exact independent readback, bounded wait; no self approval',async()=>{
 const env={GITHUB_REPOSITORY:repo,GITHUB_JOB:'m12-greenfield-disposable-cohort',GITHUB_EVENT_NAME:'issues',GITHUB_RUN_ATTEMPT:'1',GITHUB_REF:'refs/heads/main',GITHUB_ACTOR:'vmtct',GITHUB_TRIGGERING_ACTOR:'vmtct',PINO_M12_PROTECTED_ENVIRONMENT:'g5-team-private-rehearsal',GITHUB_RUN_ID:runId,GITHUB_SHA:head,GH_TOKEN:'fixture-native-comment-token'};
 let rows=[],posts=0,clock=0;
 const io=createM12PlanDecisionIO({env,event:{issue},fetchImpl:async(url,o)=>{if(o.method==='POST'){posts++;assert.equal(JSON.parse(o.body).body,c.body);rows=[c];return new Response('',{status:201});}assert.equal(o.method,'GET');return Response.json(new URL(url).pathname.endsWith('/comments')?rows:issue)}});
 const out=await io.publish(prepared);assert.equal(out.id,123);await assert.rejects(()=>io.publish(prepared));assert.equal(posts,1);
 await assert.rejects(()=>io.awaitDecision({prepared,preparedComment:out,maxWaitMs:0,clock:()=>clock}),/M12_EXACT_PLAN_APPROVAL_TIMEOUT/);
 rows.push(approval);assert.equal(await io.awaitDecision({prepared,preparedComment:out,maxWaitMs:0,clock:()=>clock}),'124');assert.equal(posts,1);
});
