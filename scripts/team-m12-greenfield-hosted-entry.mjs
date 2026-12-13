/** PAP-2724 protected hosted entrypoint.
 * Preparation produces a sealed run-specific plan. The runner waits only
 * for a separate, exact Founder decision on that issue. No automatic
 * approval, retry, release promotion or credential changes. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {prepareM12NativeRunPlan} from './team-m12-greenfield-run-preparation.mjs';
import {createM12NativeExclusivity,assertM12NativeJobContract} from './team-m12-greenfield-native-exclusivity.mjs';
const repo='vmtct/pino-team-os',title='Team M12 Greenfield protected disposable cohort',job='m12-greenfield-disposable-cohort';
const sha=/^[a-f0-9]{64}$/,id=/^[1-9][0-9]{0,14}$/;
const digest=b=>createHash('sha256').update(b).digest('hex');
export function buildM12PreparedPlanComment(prepared){
 const p=prepared.proof;assert.equal(p.kind,'M12_PREPARED_PRIVATE_OPERATOR_SOURCE');assert.equal(p.nativeScopeReview,true);assert.equal(p.providerMutation,false);assert.equal(p.hostedAuthorized,false);assert.equal(p.releaseAuthorized,false);assert.equal(p.eligibleActionSafety,'NOT_RUN');assert.equal(p.artifactReadback,4);assert.equal(p.exactAssets,297);assert.equal(p.exactMigrations,219);
 assert.match(p.runId,id);assert.match(p.planSha256,sha);assert.match(p.seedSha256,sha);assert.match(p.planApprovalBodySha256,sha);assert.equal(digest(prepared.approvalBody),p.planApprovalBodySha256);
 return 'PINO_M12_PLAN_PREPARED_V1\n'+JSON.stringify({runId:p.runId,workflowHead:p.workflowHead,planSha256:p.planSha256,seedSha256:p.seedSha256,approvalBodySha256:p.planApprovalBodySha256,artifacts:4,migrations:219,assets:297,providerMutation:false,hostedAuthorized:false,releaseAuthorized:false})+'\n\nExact Founder decision required:\n'+prepared.approvalBody;
}
export function findM12ExactPlanDecision({comments,prepared,preparedComment}){
 const prefix='PAP-2724 M12 EXACT DISPOSABLE PLAN APPROVAL\n',runId=prepared.proof.runId;
 const matching=comments.filter(c=>typeof c.body==='string'&&c.body.startsWith(prefix));
 if(!matching.length)return null;
 assert.equal(matching.length,1,'ambiguous plan decisions');
 const c=matching[0];assert.equal(c.user.login,'vmtct');assert.equal(c.user.type,'User');assert.equal(c.created_at,c.updated_at);assert.ok(Date.parse(c.created_at)>=Date.parse(preparedComment.created_at));assert.ok(Number(c.id)>Number(preparedComment.id));
 assert.equal(c.issue_url,'https://api.github.com/repos/'+repo+'/issues/'+prepared.issue.number);assert.equal(c.body,prepared.approvalBody);
 assert.match(String(c.id),id);assert.match(runId,id);return String(c.id);
}
export function createM12PlanDecisionIO({env,event,fetchImpl=fetch}){
 assert.equal(env.GITHUB_REPOSITORY,repo);assert.equal(env.GITHUB_JOB,job);assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.equal(env.GITHUB_REF,'refs/heads/main');assert.equal(env.GITHUB_ACTOR,'vmtct');assert.equal(env.GITHUB_TRIGGERING_ACTOR,'vmtct');assert.equal(env.PINO_M12_PROTECTED_ENVIRONMENT,'g5-team-private-rehearsal');assert.equal(event.issue.title,title);assert.match(String(event.issue.number),id);
 assert.ok(typeof env.GH_TOKEN==='string'&&env.GH_TOKEN.length>=24&&!/\s/.test(env.GH_TOKEN));
 const base='https://api.github.com/repos/'+repo+'/issues/'+event.issue.number,root=base+'/comments';
 const request=async(method,url,body)=>{
  let r;try{r=await fetchImpl(url,{method,redirect:'error',headers:{Authorization:'Bearer '+env.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(method==='POST'?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify({body})}:{}),signal:AbortSignal.timeout(30000)});}catch{throw Error('M12_PLAN_DECISION_TRANSPORT_STOP')}
  if(!r?.ok)throw Error('M12_PLAN_DECISION_HTTP_'+(Number.isInteger(r?.status)?r.status:'UNKNOWN'));return r;
 };
 const readComments=async()=>{
  const out=[];
  for(let page=1;page<=10;page++){
   const r=await request('GET',root+'?per_page=100&page='+page),rows=await r.json();assert.ok(Array.isArray(rows)&&rows.length<=100);out.push(...rows);
   if(!/rel="next"/.test(r.headers.get('link')??'')){assert.equal(new Set(out.map(x=>String(x.id))).size,out.length);return out}
   assert.equal(rows.length,100);
  }
  throw Error('M12_PLAN_DECISION_CENSUS_INCOMPLETE');
 };
 let armed=false;
 const publish=async prepared=>{
  assert.equal(armed,false);assert.equal(prepared.issue.number,event.issue.number);assert.equal(prepared.proof.runId,env.GITHUB_RUN_ID);assert.equal(prepared.proof.workflowHead,env.GITHUB_SHA);
  const body=buildM12PreparedPlanComment(prepared),before=await readComments();assert.ok(!before.some(c=>typeof c.body==='string'&&(c.body.startsWith('PINO_M12_PLAN_PREPARED_V1')||c.body.startsWith('PAP-2724 M12 EXACT DISPOSABLE PLAN APPROVAL'))));
  armed=true;
  // One native POST, independent readback even if response is lost.
  try{await request('POST',root,body)}catch{}
  const after=await readComments(),matches=after.filter(c=>c.body===body);assert.equal(matches.length,1,'prepared plan publication unresolved');const c=matches[0];
  assert.equal(c.user.login,'github-actions[bot]');assert.equal(c.user.type,'Bot');assert.equal(c.created_at,c.updated_at);assert.match(String(c.id),id);assert.ok(!before.some(x=>x.id===c.id));return c;
 };
 const awaitDecision=async({prepared,preparedComment,clock=()=>Date.now(),sleep=delay,maxWaitMs=600000})=>{
  assert.equal(armed,true);assert.ok(Number.isInteger(maxWaitMs)&&maxWaitMs>=0&&maxWaitMs<=600000);
  const start=clock();let reads=0;
  while(reads++<61){
   const issue=await (await request('GET',base)).json();assert.equal(issue.state,'open');assert.equal(issue.title,event.issue.title);assert.equal(issue.user.login,'vmtct');assert.equal(issue.body,event.issue.body);
   const comments=await readComments();assert.ok(comments.some(c=>c.id===preparedComment.id&&c.body===preparedComment.body&&c.created_at===c.updated_at&&c.user.login==='github-actions[bot]'));
   const planApprovalId=findM12ExactPlanDecision({comments,prepared,preparedComment});
   if(planApprovalId)return planApprovalId;
   const remaining=maxWaitMs-(clock()-start);if(remaining<=0)break;await sleep(Math.min(10000,remaining));
  }
  throw Error('M12_EXACT_PLAN_APPROVAL_TIMEOUT');
 };
 return {publish,awaitDecision};
}
async function main(){
 const env=process.env,event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8')),root=process.cwd();
 assert.equal(env.GITHUB_JOB,job);assert.equal(event.issue.title,title);
 const workflowBytes=readFileSync(join(root,'.github/workflows/team-wave-qualified-private-rehearsal.yml'));assertM12NativeJobContract(workflowBytes);
 const checkout=async()=>{const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();return {head:git(['rev-parse','HEAD']),tree:git(['rev-parse','HEAD^{tree}']),clean:git(['status','--porcelain','--untracked-files=normal'])===''}};
 const temp=resolve(env.RUNNER_TEMP),st=lstatSync(temp);assert.ok(st.isDirectory()&&!st.isSymbolicLink());
 const output=join(temp,'pap2724-greenfield-hosted-receipts');mkdirSync(output);
 const prepared=await prepareM12NativeRunPlan({env,event,checkout,coreCheckout:join(temp,'pap2724-core-exact'),inputBytes:readFileSync(new URL('./fixtures/pap2724-greenfield-input-draft.json',import.meta.url))});
 const fence=createM12NativeExclusivity({env,proof:prepared.proof,workflowBytes,root});
 await fence({runId:prepared.proof.runId,planHash:prepared.proof.planSha256,purpose:'COHORT_PREFLIGHT',lane:'CREATE'});
 const decisions=createM12PlanDecisionIO({env,event});
 const c=await decisions.publish(prepared);
 writeFileSync(join(output,'prepared.json'),JSON.stringify({...prepared.proof,preparedCommentId:String(c.id)})+'\n',{flag:'wx',mode:0o600});
 const planApprovalId=await decisions.awaitDecision({prepared,preparedComment:c});
 // The exact operator performs independent native approval readback, policy,
 // serving and resource absence checks again before arming any effect.
 const result=await prepared.operator.execute({env,event,issue:prepared.issue,run:prepared.run,planApprovalId,checkout,assertExclusiveNativeExecution:fence,workRoot:temp});
 assert.equal(result.releaseAuthorized,false);assert.equal(result.productionAcceptance,false);assert.equal(result.providerAcceptance,false);
 writeFileSync(join(output,'terminal.json'),JSON.stringify(result)+'\n',{flag:'wx',mode:0o600});
 process.stdout.write(JSON.stringify(result)+'\n');
 if(result.outcome!=='NATIVE_OBSERVATIONS_COMPLETE'||result.eligibleActionSafety!=='PASS')process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{await main()}catch(e){const code=typeof e?.message==='string'&&/^M12_[A-Z0-9_]+$/.test(e.message)?e.message:'M12_HOSTED_EXECUTION_HOLD';process.stderr.write(code+'\n');process.exitCode=1;}
}
