/** PAP-2644. Protected issue-only promotion and actual Founder-only postflight.
 * This CLI cannot start from a branch, an unapproved environment, or a rerun.
 * Credentials and authentication session values are process-local. */
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createRunnerGithubIO} from './team-wave-production-trusted-io.mjs';
import {createProtectedReleaseBaselineIO,readProtectedPromotionEvidence,observeProtectedServingWave} from './team-wave-release-baseline.mjs';
import {createProtectedCandidateEvidenceIO} from './team-wave-release-candidate-evidence.mjs';
import {executeProtectedJournaledTeamWaveRelease} from './team-wave-production-orchestration.mjs';
import {createWaveRecoveryProvider,classifyWaveRecovery} from './team-wave-production-recovery.mjs';
import {createFounderOnlyInventoryIO,readFounderOnlyInventory,takeFounderOnlyD1ReadToken} from './team-wave-founder-only-inventory.mjs';
import {createPublicServingReadTransport,liveTeamBoundaryConfig,withLiveTeamBoundary,assertLiveTeamTransportReady,executeFounderServingPostflight} from './team-wave-production-postflight.mjs';
import {RELEASE_REPO,RELEASE_WORKFLOW,RELEASE_TITLE,parseWaveReleaseAuthority} from './team-wave-production-journal.mjs';
import {GREENFIELD_RELEASE_MODE,GREENFIELD_POLICY} from './team-wave-greenfield-evidence.mjs';
const account='952c3c8a236f8e4cbcf6ee10b86ad70c',envName='g5-team-wave-production',uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,digits=/^[1-9][0-9]*$/;
const marker=(a,r)=>'PINO_TEAM_WAVE_PRODUCTION:'+a.source+':'+r+':1:'+a.candidateVersion;
const recovery=(a,r)=>({oldDeployment:a.baseline.deployment,oldVersion:a.baseline.version,candidateVersion:a.candidateVersion,marker:marker(a,r)});
let stage='PROTECTED_CONTEXT';
function cleanChildEnv(env){
 const out={...env};for(const k of Object.keys(out))if(/(TOKEN|SECRET|PASSWORD|CREDENTIAL|API_KEY|CF_|CLOUDFLARE_|PINO_GREENFIELD_)/i.test(k))delete out[k];return out;
}
export function assertProductionReview({environment,branches,approvals,watchdog}){
 assert.equal(environment?.name,envName);assert.ok(Number.isSafeInteger(environment.id)&&environment.id>0);
 assert.equal(environment.can_admins_bypass,false);
 assert.deepEqual(environment.deployment_branch_policy,{protected_branches:false,custom_branch_policies:true});
 const rules=environment.protection_rules;assert.ok(Array.isArray(rules));
 const reviewers=rules.filter(r=>r.type==='required_reviewers');
 assert.equal(reviewers.length,1);assert.equal(reviewers[0].prevent_self_review,false);
 assert.equal(reviewers[0].reviewers.length,1);assert.equal(reviewers[0].reviewers[0].type,'User');assert.equal(reviewers[0].reviewers[0].reviewer.login,'vmtct');
 assert.equal(branches.total_count,1);assert.equal(branches.branch_policies.length,1);assert.equal(branches.branch_policies[0].type,'branch');assert.equal(branches.branch_policies[0].name,'main');
 const reviews=approvals.filter(x=>x.environments?.some(e=>e.id===environment.id&&e.name===envName));
 assert.equal(reviews.length,1);assert.equal(reviews[0].state,'approved');assert.equal(reviews[0].user?.login,'vmtct');
 assert.equal(watchdog.path,'.github/workflows/production-release-recovery-watchdog.yml');assert.equal(watchdog.state,'active');
 return true;
}
async function main(){
 const env=process.env,runId=env.GITHUB_RUN_ID;
 assert.equal(env.GITHUB_REPOSITORY,RELEASE_REPO);assert.equal(env.GITHUB_REF,'refs/heads/main');assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_WORKFLOW,RELEASE_WORKFLOW);assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.match(runId??'',digits);
 stage='PROVIDER_CUSTODY';assert.ok(env.CF_ACCOUNT_ID===account&&env.CLOUDFLARE_ACCOUNT_ID===account&&env.CF_API_TOKEN&&env.CF_API_TOKEN===env.CLOUDFLARE_API_TOKEN&&env.GH_TOKEN&&env.CORE_RELEASE_GH_TOKEN);
 const d1ReadToken=takeFounderOnlyD1ReadToken(env,env.CF_API_TOKEN);
 stage='FOUNDER_CUSTODY';
 const email=env.PINO_GREENFIELD_FOUNDER_EMAIL,password=env.PINO_GREENFIELD_FOUNDER_PASSWORD,userId=env.PINO_GREENFIELD_FOUNDER_USER_ID,staffMemberId=env.PINO_GREENFIELD_FOUNDER_STAFF_MEMBER_ID||null,databaseId=env.PINO_GREENFIELD_D1_ID;
 for(const k of Object.keys(env))if(k.startsWith('PINO_GREENFIELD_'))delete env[k];
 assert.ok(typeof email==='string'&&email===email.trim().toLowerCase()&&/^[^@\s]+@[^@\s]+$/.test(email)&&typeof password==='string'&&password.length>0&&uuid.test(userId??'')&&(staffMemberId===null||uuid.test(staffMemberId))&&uuid.test(databaseId??''));
 const identity={email,userId,staffMemberId};
 stage='ISSUE_CONTEXT';const event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8'));assert.equal(event.issue?.title,RELEASE_TITLE);assert.equal(event.issue?.user?.login,'vmtct');assert.equal(event.action,'opened');
 const a=parseWaveReleaseAuthority(event.issue.body).authorization;assert.equal(a.mode,GREENFIELD_RELEASE_MODE);
 const gh=path=>{
  assert.ok(['/environments/'+envName,'/environments/'+envName+'/deployment-branch-policies','/actions/runs/'+runId+'/approvals','/actions/workflows/production-release-recovery-watchdog.yml'].includes(path));
  const r=spawnSync('gh',['api','-X','GET','/repos/'+RELEASE_REPO+path],{env:{...cleanChildEnv(env),GH_TOKEN:env.GH_TOKEN,GH_PROMPT_DISABLED:'1'},encoding:'utf8',timeout:30000,maxBuffer:8*1024*1024});assert.equal(r.status,0);return JSON.parse(r.stdout);
 };
 const review=()=>assertProductionReview({environment:gh('/environments/'+envName),branches:gh('/environments/'+envName+'/deployment-branch-policies'),approvals:gh('/actions/runs/'+runId+'/approvals'),watchdog:gh('/actions/workflows/production-release-recovery-watchdog.yml')});
 stage='PRODUCTION_REVIEW';review();
 const githubIO=createRunnerGithubIO(),baselineIO=createProtectedReleaseBaselineIO({env}),evidenceIO=createProtectedCandidateEvidenceIO({env});
 const rawProvider=createWaveRecoveryProvider({accountId:account,token:env.CF_API_TOKEN});
 const r=recovery(a,runId),expectedPromotion={strategy:'percentage',versions:[{version_id:a.candidateVersion,percentage:100}],annotations:{'workers/message':r.marker}},expectedRestore={strategy:'percentage',versions:[{version_id:a.baseline.version,percentage:100}],annotations:{'workers/message':r.marker.replace('PINO_TEAM_WAVE_PRODUCTION:','PINO_TEAM_WAVE_RECOVERY:')}};
 let promoted=false,restored=false;
 const provider={read:rawProvider.read,promote:async body=>{assert.deepEqual(body,expectedPromotion);assert.equal(promoted,false);assert.equal(classifyWaveRecovery(r,await rawProvider.read()).action,'NOOP_BASELINE');promoted=true;return rawProvider.restore(body);},restore:async body=>{assert.deepEqual(body,expectedRestore);assert.equal(restored,false);assert.equal(classifyWaveRecovery(r,await rawProvider.read()).action,'RESTORE');restored=true;return rawProvider.restore(body);}};
 const inventoryIO=createFounderOnlyInventoryIO({core:a.core,databaseId,token:env.CF_API_TOKEN,d1ReadToken});
 const observeInventory=()=>readFounderOnlyInventory({core:a.core,databaseId,io:inventoryIO});
 const secretFor=async role=>{assert.equal(role,'founder');return password;};
 const tmp=mkdtempSync(join(resolve(env.RUNNER_TEMP),'team-wave-production-control-'));
 const output=join(resolve(env.RUNNER_TEMP),'team-wave-production-receipts');mkdirSync(output);
 const cfg=join(tmp,'wrangler.jsonc');writeFileSync(cfg,JSON.stringify(liveTeamBoundaryConfig(),null,2),{flag:'wx',mode:0o600});
 try{
  const {chromium}=await import('@playwright/test');let evidence,plan,postflightReceipt;
  const capabilities=async({authorization,runId:exactRun})=>{
   assert.deepEqual(authorization,a);assert.equal(exactRun,runId);
   stage='PRODUCTION_REVIEW';review();
   stage='RECOVERY_CENSUS';assert.equal((await githubIO.audit()).status,'WAVE_RECOVERY_CENSUS_PASS');
   stage='INVENTORY';const i=await observeInventory();assert.equal(i.founderUserId,userId);
   const next={identity,centerId:i.activeCenterIds[0],core:a.core,databaseId};
   if(plan)assert.deepEqual(plan,next);else plan=next;
   stage='BOUNDARY_TRANSPORT_PREFLIGHT';await withLiveTeamBoundary({configPath:cfg,execute:assertLiveTeamTransportReady});
   stage='BROWSER_PREFLIGHT';const b=await chromium.launch({headless:true});try{assert.equal(b.isConnected(),true);const c=await b.newContext({serviceWorkers:'block'});try{assert.deepEqual(c.serviceWorkers(),[]);}finally{await c.close();}}finally{await b.close();}
   stage='PROTECTED_EVIDENCE';return {source:a.source,run:runId,recoveryArmedCapabilityVerified:true,guardedPostflightCapabilityVerified:true};
  };
  const preflight=async()=>{stage='PROTECTED_EVIDENCE';const fresh=await readProtectedPromotionEvidence({event,runId,io:baselineIO,evidenceIO,verifyCapabilities:capabilities});assert.deepEqual(fresh.authorization,a);assert.ok(fresh.packageProof?.files?.length>0);if(evidence)assert.deepEqual(fresh,evidence);evidence=fresh;stage='EXACT_PROMOTION_ARM';return fresh;};
  const postflight=async args=>{
   stage='ACTUAL_SERVING_POSTFLIGHT';assert.ok(evidence&&plan);
   const active=await githubIO.loadActive(runId,{event});assert.deepEqual(active.admission.authorization,a);
   const arm=await active.journal.readArm();assert.deepEqual(arm.authorization,a);assert.equal(arm.runId,runId);assert.equal(arm.marker,r.marker);
   const refreshAuthority=async()=>assert.deepEqual(await active.refresh(),active.admission);
   const b=await chromium.launch({headless:true});
   let observed;
   try{observed=await withLiveTeamBoundary({configPath:cfg,execute:boundaryTransport=>executeFounderServingPostflight({...args,evidence,provider,observeServing:ownedDeployment=>observeProtectedServingWave({authorization:a,candidate:evidence.candidate,ownedDeployment,io:baselineIO}),observeInventory,plan,secretFor,publicTransport:createPublicServingReadTransport({packageProof:evidence.packageProof}),boundaryTransport,browser:b,refreshAuthority})});}
   finally{await b.close();}
   postflightReceipt={schemaVersion:1,kind:'TEAM_WAVE_ACTUAL_SERVING_POSTFLIGHT',source:a.source,run:runId,version:observed.actualVersion,deployment:observed.current.id,previousDeployment:observed.previous.id,core:a.core,evaluator:a.evaluator,identityPolicy:GREENFIELD_POLICY,checks:observed.checks,assetsVerified:evidence.packageProof.assetsCount,founderEmptyStateBrowserAcceptance:observed.founderEmptyStateBrowserAcceptance,productionBusinessWrites:false,productionAcceptance:false};
   writeFileSync(join(output,'postflight-observation.json'),JSON.stringify(postflightReceipt,null,2)+'\n',{flag:'wx',mode:0o600});
   assert.deepEqual(JSON.parse(readFileSync(join(output,'postflight-observation.json'),'utf8')),postflightReceipt);
   return observed;
  };
  const recoveryPreflight=async args=>{
   stage='EXACT_RECOVERY';assert.deepEqual(args.authorization,a);assert.equal(args.arm.runId,runId);assert.equal(args.arm.marker,r.marker);
   const core=spawnSync('bash',['scripts/assert-no-core-verification-in-flight.sh'],{env,encoding:'utf8',timeout:180000,maxBuffer:16*1024*1024});
   return core.status===0;
  };
  const result=await executeProtectedJournaledTeamWaveRelease({runId,event,githubIO,preflight,provider,postflight,recoveryPreflight});
  stage='TERMINAL_READBACK';
  writeFileSync(join(output,'terminal.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({status:result.status,runId,productionAcceptance:result.productionAcceptance===true}));
  if(result.status!=='GUARDED_PRODUCTION_POSTFLIGHT_PASS')process.exitCode=2;
 }finally{rmSync(tmp,{recursive:true,force:true});}
}
import {pathToFileURL} from 'node:url';
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{await main();}catch{console.error('GUARDED_TEAM_WAVE_HOLD: '+stage);process.exitCode=2;}
}
