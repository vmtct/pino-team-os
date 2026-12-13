
/** PAP-2724 protected read-only credential qualification. No generic API
 * forwarder, token issuance, business data access or provider mutations.
 * Native environment approval and exact issue authority precede token GETs.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {credentialPolicyDraft,credentialPolicySha256,verifyCredentialPolicyEvidence} from './team-m12-greenfield-credential-admission.mjs';
import {createM12AccountPolicyReader} from './team-m12-greenfield-account-policy-reader.mjs';
const repo='vmtct/pino-team-os',repositoryId=1330753990,environment='g5-team-private-rehearsal',envId=30147725143;
const title='Team M12 Greenfield protected credential review',workflow='.github/workflows/team-wave-qualified-private-rehearsal.yml';
const scope='ho-bo-tos-mvp-v1',draft=credentialPolicyDraft(),lanes=['read','create','cleanup'],hex=/^[a-f0-9]{32}$/,sha40=/^[a-f0-9]{40}$/,id=/^[1-9][0-9]{0,14}$/;
const h=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function credentialReviewBody(head){
 assert.match(head,sha40);return ['scope: '+scope,'mode: greenfield-credential-review-only','workflow-head: '+head,'policy-sha256: '+credentialPolicySha256,'provider-mutation: false','release-authorized: false'].join('\n');
}
export function assertCredentialReviewAdmission({env,event,issue,run,approvals,main,checkout}){
 assert.equal(env.GITHUB_REPOSITORY,repo);assert.equal(env.GITHUB_REF,'refs/heads/main');assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.equal(env.GITHUB_ACTOR,'vmtct');assert.equal(env.GITHUB_TRIGGERING_ACTOR,'vmtct');assert.equal(env.PINO_M12_PROTECTED_ENVIRONMENT,environment);assert.match(env.GITHUB_SHA,sha40);assert.match(env.GITHUB_RUN_ID,id);
 assert.equal(event.action,'opened');assert.equal(event.repository.id,repositoryId);assert.equal(event.repository.full_name,repo);assert.equal(event.sender.login,'vmtct');
 assert.equal(event.issue.title,title);assert.equal(event.issue.user.login,'vmtct');assert.equal(event.issue.state,'open');assert.equal(event.issue.body,credentialReviewBody(env.GITHUB_SHA));
 assert.equal(issue.number,event.issue.number);assert.equal(issue.title,title);assert.equal(issue.user.login,'vmtct');assert.equal(issue.state,'open');assert.equal(issue.body,event.issue.body);
 assert.equal(String(run.id),env.GITHUB_RUN_ID);assert.equal(run.repository.full_name,repo);assert.equal(run.head_repository.full_name,repo);assert.equal(run.run_attempt,1);assert.equal(run.event,'issues');assert.equal(run.status,'in_progress');assert.equal(run.head_branch,'main');assert.equal(run.head_sha,env.GITHUB_SHA);assert.equal(run.path,workflow);assert.equal(run.actor.login,'vmtct');assert.equal(run.triggering_actor.login,'vmtct');
 assert.equal(run.display_title,title+' #'+issue.number+' @ '+env.GITHUB_SHA);
 assert.equal(main.ref,'refs/heads/main');assert.equal(main.object.sha,env.GITHUB_SHA);assert.equal(checkout,env.GITHUB_SHA);
 const matches=approvals.filter(a=>a.environments?.some(e=>e.id===envId||e.name===environment));assert.equal(matches.length,1);const a=matches[0];assert.equal(a.state,'approved');assert.equal(a.user.login,'vmtct');assert.deepEqual(a.environments.map(e=>({id:e.id,name:e.name})),[{id:envId,name:environment}]);
 return {kind:'M12_NATIVE_CREDENTIAL_REVIEW_ONLY',runId:env.GITHUB_RUN_ID,workflowHead:env.GITHUB_SHA,issue:issue.number,reviewer:'vmtct',policySha256:credentialPolicySha256,reviewReceiptSha256:h({issue:issue.number,body:issue.body,runId:env.GITHUB_RUN_ID,head:env.GITHUB_SHA,reviewer:'vmtct',environment:envId}),providerMutation:false,hostedAuthorized:false,releaseAuthorized:false};
}
export async function readM12CredentialReview({env,event,checkout,fetchImpl=fetch,now=()=>new Date().toISOString()}){
 assert.equal(typeof fetchImpl,'function');assert.equal(typeof now,'function');assert.equal(typeof checkout,'function');
 assert.match(String(event.issue?.number),id);assert.match(env.GITHUB_RUN_ID,id);assert.ok(typeof env.GH_TOKEN==='string'&&env.GH_TOKEN.length>=24&&!/\s/.test(env.GH_TOKEN));
 const get=async(url,token,service)=>{
  let r;try{r=await fetchImpl(url,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json',...(service==='GH'?{'X-GitHub-Api-Version':'2022-11-28'}:{})},signal:AbortSignal.timeout(30000)});}catch{throw Error('M12_CREDENTIAL_'+service+'_TRANSPORT_STOP')}
  if(!r?.ok)throw Error('M12_CREDENTIAL_'+service+'_HTTP_'+(Number.isInteger(r?.status)?r.status:'UNKNOWN'));
  const reader=r.body?.getReader();assert.ok(reader);const chunks=[];let size=0;try{for(;;){const c=await reader.read();if(c.done)break;size+=c.value.length;if(size>2*1024*1024){await reader.cancel();throw Error('M12_CREDENTIAL_RESPONSE_LIMIT')}chunks.push(Buffer.from(c.value));}}finally{reader.releaseLock();}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
 };
 const base='https://api.github.com/repos/'+repo,runPath='/actions/runs/'+env.GITHUB_RUN_ID;
 const gh=p=>get(base+p,env.GH_TOKEN,'GH');
 const readAdmission=async()=>{const [issue,run,approvals,main,head]=await Promise.all([gh('/issues/'+event.issue.number),gh(runPath),gh(runPath+'/approvals'),gh('/git/ref/heads/main'),checkout()]);return assertCredentialReviewAdmission({env,event,issue,run,approvals,main,checkout:head});};
 const admission=await readAdmission();
 const values=Object.fromEntries(lanes.map(k=>[k,env[draft.lanes[k].secret]])),policyToken=env.PINO_M12_ACCOUNT_POLICY_READER_TOKEN;
 const four=[...Object.values(values),policyToken];assert.ok(four.every(x=>typeof x==='string'&&x.length>=24&&x.length<=512&&!/\s/.test(x)));assert.equal(new Set(four).size,4);
 const policyRead=createM12AccountPolicyReader({token:policyToken,fetchImpl,now});
 const policyDetails={},tokenVerification={};
 for(const k of lanes){
  const raw=await get('https://api.cloudflare.com/client/v4/accounts/'+draft.accountId+'/tokens/verify',values[k],'CF');
  assert.ok(raw?.success===true&&Array.isArray(raw.errors)&&raw.errors.length===0);const v=raw.result;
  assert.match(v.id,hex);assert.equal(v.status,'active');
  policyDetails[k]=await policyRead(v.id);tokenVerification[k]={id:v.id,status:v.status,expires_on:v.expires_on,not_before:v.not_before};
 }
 const proof=verifyCredentialPolicyEvidence({policyDetails,tokenVerification,nowIso:now()});
 assert.deepEqual(await readAdmission(),admission,'native review changed during qualification');
 // No raw token, token identity, token prefix/suffix or raw API response.
 return {status:'PASS',...admission,kind:'M12_NATIVE_CREDENTIAL_POLICY_READBACK',accountPolicyReader:'ACTIVE_EXACT_READ_ONLY',independentCredentials:4,credentialRows:Object.fromEntries(lanes.map(k=>[k,{policyDigest:proof.rows[k].policyDigest,expiresOn:proof.rows[k].expiresOn}])),observedAt:proof.observedAt,providerScope:proof.providerScope,namespaceScope:proof.namespaceScope,scopeAdmissionRequired:true,providerMutation:false,hostedAuthorized:false,releaseAuthorized:false};
}
async function main(){
 const env=process.env;const event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 try{const r=await readM12CredentialReview({env,event,checkout:async()=>execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()});process.stdout.write(JSON.stringify(r)+'\n');}
 catch(e){const code=typeof e?.message==='string'&&/^M12_CREDENTIAL_(GH|CF)_(TRANSPORT_STOP|HTTP_[0-9]{3})$/.test(e.message)?e.message:'M12_NATIVE_CREDENTIAL_REVIEW_HOLD';process.stderr.write(code+'\n');process.exitCode=1;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
