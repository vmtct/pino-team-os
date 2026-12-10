/** PAP-2606 — protected GitHub Actions entrypoint. Founder credential is
 * supplied by a designated protected environment, never by issue JSON,
 * staging, a browser profile, or a repository file. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {assertRehearsalStage,makeRehearsalFailureReceipt} from './team-wave-rehearsal-diagnostics.mjs';
import {resolve,join} from 'node:path';
import {createProtectedReleaseBaselineIO} from './team-wave-release-baseline.mjs';
import {createProtectedCandidateEvidenceIO} from './team-wave-release-candidate-evidence.mjs';
import {runProtectedPrivateRehearsal} from './team-wave-private-lifecycle.mjs';
import {takeFounderOnlyD1ReadToken} from './team-wave-founder-only-inventory.mjs';
import {RELEASE_REPO} from './team-wave-production-journal.mjs';
const account='952c3c8a236f8e4cbcf6ee10b86ad70c';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const digits=/^[1-9][0-9]*$/;
let stage='PROTECTED_CONTEXT';
const onStage=s=>{stage=assertRehearsalStage(s);};
async function main(){
 const env=process.env;
 assert.ok(env.GITHUB_REPOSITORY===RELEASE_REPO&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='issues'&&env.GITHUB_RUN_ATTEMPT==='1'&&digits.test(env.GITHUB_RUN_ID??''),'protected workflow only');
 onStage('PROVIDER_CUSTODY');assert.ok(env.CF_ACCOUNT_ID===account&&env.CLOUDFLARE_ACCOUNT_ID===account&&env.CF_API_TOKEN&&env.CF_API_TOKEN===env.CLOUDFLARE_API_TOKEN,'protected provider custody unavailable');
 const d1ReadToken=takeFounderOnlyD1ReadToken(env,env.CF_API_TOKEN);
 onStage('FOUNDER_CUSTODY');const email=env.PINO_GREENFIELD_FOUNDER_EMAIL,password=env.PINO_GREENFIELD_FOUNDER_PASSWORD,userId=env.PINO_GREENFIELD_FOUNDER_USER_ID,staffMemberId=env.PINO_GREENFIELD_FOUNDER_STAFF_MEMBER_ID||null,databaseId=env.PINO_GREENFIELD_D1_ID;
 // Keep Founder values out of child environment, including canonical shell checks.
 for(const k of Object.keys(env))if(k.startsWith('PINO_GREENFIELD_'))delete env[k];
 assert.ok(typeof email==='string'&&/^[^@\s]+@[^@\s]+$/.test(email)&&email===email.trim().toLowerCase()&&typeof password==='string'&&password.length>0&&uuid.test(userId??'')&&(staffMemberId===null||uuid.test(staffMemberId))&&uuid.test(databaseId??''),'designated Founder protected custody incomplete');
 onStage('ISSUE_CONTEXT');const event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 assert.ok(digits.test(String(event.issue?.number))&&event.issue?.user?.login==='vmtct','unexpected issue');
 onStage('ADAPTER_SETUP');const baselineIO=createProtectedReleaseBaselineIO({env}),evidenceIO=createProtectedCandidateEvidenceIO({env});
 const persistLifecycle=async o=>{
  assert.equal(o.run,env.GITHUB_RUN_ID);
  const body='PINO_TEAM_WAVE_PRIVATE_LIFECYCLE: '+o.stage+'\n\nWorkflow run: '+o.run+'\nWorkflow attempt: 1\nReceipt: '+JSON.stringify(o);
  const root='https://api.github.com/repos/'+RELEASE_REPO+'/issues/';
  const headers={Authorization:'Bearer '+env.GH_TOKEN,'Content-Type':'application/json',Accept:'application/vnd.github+json'};
  const r=await fetch(root+event.issue.number+'/comments',{method:'POST',headers,redirect:'error',body:JSON.stringify({body}),signal:AbortSignal.timeout(20000)});
  assert.equal(r.status,201,'private lifecycle journal write failed');
  const c=await r.json();assert.ok(digits.test(String(c.id)));assert.equal(c.body,body);assert.equal(c.user?.login,'github-actions[bot]');
  const check=await fetch(root+'comments/'+c.id,{headers,redirect:'error',signal:AbortSignal.timeout(20000)});
  assert.equal(check.status,200);const back=await check.json();assert.equal(back.id,c.id);assert.equal(back.body,body);assert.equal(back.user?.login,'github-actions[bot]');assert.equal(back.created_at,back.updated_at);
 };
 const output=join(resolve(env.RUNNER_TEMP),'team-wave-private-rehearsal');
 const result=await runProtectedPrivateRehearsal({event,run:env.GITHUB_RUN_ID,baselineIO,evidenceIO,workRoot:resolve(env.RUNNER_TEMP),output,token:env.CF_API_TOKEN,d1ReadToken,founderIdentity:{email,userId,staffMemberId},databaseId,persistLifecycle,onStage,secretFor:async role=>{assert.equal(role,'founder');return password;}});
 console.log(JSON.stringify(result));
}
try{await main();}
catch(error){
 const env=process.env,receipt=makeRehearsalFailureReceipt({stage,error,run:env.GITHUB_RUN_ID,source:env.GITHUB_SHA});
 console.error('PRIVATE_REHEARSAL_HOLD: '+JSON.stringify(receipt));
 if(env.GITHUB_REPOSITORY===RELEASE_REPO&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='issues'&&env.GITHUB_RUN_ATTEMPT==='1'&&receipt.run&&receipt.source&&env.RUNNER_TEMP){
  try{const output=join(resolve(env.RUNNER_TEMP),'team-wave-private-rehearsal');mkdirSync(output,{recursive:true});writeFileSync(join(output,'failure.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx',mode:0o600});}catch{console.error('PRIVATE_REHEARSAL_FAILURE_RECEIPT_WRITE_HOLD');}
 }
 process.exitCode=1;
}
