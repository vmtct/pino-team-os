/** PAP-2606: trusted protected-run baseline reader. This adapter consumes
 * actual GitHub and Cloudflare GET evidence and existing canonical authority
 * scripts. It does not execute rehearsal, postflight or traffic promotion. */
import assert from 'node:assert/strict';
import {providerPerimeterSha256,sortProviderRecords} from './team-wave-provider-perimeter.mjs';
import {readSanitizedProviderEnvelope} from './team-wave-rehearsal-diagnostics.mjs';
import {parseCensusFailureMarker} from './team-wave-legacy-recovery-census.mjs';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {assertWaveReleaseAdmission,RELEASE_REPO} from './team-wave-production-journal.mjs';
import {assertActiveRehearsalAuthority} from './team-wave-rehearsal-authority.mjs';
import {preparePrivateRehearsalConfig} from './team-wave-private-provider-contract.mjs';
import {readTrustedQualifiedRehearsal} from './team-wave-release-rehearsal-evidence.mjs';
import {assertPromotionEvidence} from './team-wave-receipt-guard.mjs';
import {readTrustedCandidateEvidence,createProtectedCandidateEvidenceIO} from './team-wave-release-candidate-evidence.mjs';
import {assertServingPin,assertNoPreview,assertCandidateProvider} from './team-wave-protected-candidate-authority.mjs';
import {prepareCandidateConfig} from './team-wave-candidate-preflight.mjs';
const account='952c3c8a236f8e4cbcf6ee10b86ad70c',zone='48b2809afabf3d65d30f80f346126213';
const id=/^[1-9][0-9]*$/,sha=/^[0-9a-f]{40}$/,uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const base='/accounts/'+account+'/workers/';
const names=['pino-team-os','pino-core','pino-access-evaluator'];
const sort=sortProviderRecords;
const runPath=n=>{assert.match(String(n),id);return '/actions/runs/'+n;};
const issuePath=n=>{assert.match(String(n),id);return '/issues/'+n;};
async function admission({event,runId,io,rehearsal=false}){
 assert.match(String(runId),id);
 const [issue,run,mainRef,checkout]=await Promise.all([
  io.github(issuePath(event.issue?.number)),io.github(runPath(runId)),
  io.github('/git/ref/heads/main'),io.checkout()
 ]);
 assert.equal(String(run.id),String(runId));
 assert.equal(String(issue.number),String(event.issue.number));
 assert.equal(mainRef.ref,'refs/heads/main');
 const main=mainRef.object?.sha;assert.match(main,sha);
 assert.equal(checkout.head,main,'checkout differs from current main');assert.equal(checkout.clean,true,'dirty checkout');
 assert.match(checkout.tree,sha);
 return (rehearsal?assertActiveRehearsalAuthority:assertWaveReleaseAdmission)({event,issue,run,main,tree:checkout.tree});
}
function rejectPrivateIngress({scripts,domains,routes,rehearsalRun}){
 assert.ok(Array.isArray(scripts)&&Array.isArray(domains)&&Array.isArray(routes),'provider inventory unavailable');
 assert.ok(scripts.every(x=>typeof (x.id??x.name)==='string'),'incomplete script inventory');
 const privateName='pino-team-os-rehearsal-'+rehearsalRun;
 const privateNames=new Set([privateName,privateName+'-caller','pino-core','pino-access-evaluator']);
 assert.ok(!scripts.some(x=>(x.id??x.name).startsWith('pino-team-os-rehearsal-')),'private rehearsal resource remains; reconcile previous run first');
 assert.ok(domains.every(x=>typeof x.service==='string'&&typeof x.hostname==='string'),'incomplete domain inventory');
 assert.ok(!domains.some(x=>privateNames.has(x.service)),'unexpected private custom domain');
 assert.ok(!routes.some(x=>privateNames.has(x.script)),'unexpected private zone route');
 for(const host of ['bo.pinohouse.art','tos.pinohouse.art'])assert.equal(domains.filter(x=>x.hostname===host&&x.service===names[0]).length,1,'canonical Team domain drift');
}
async function snapshot(a,candidate,io,config,{rehearsalRun=a.rehearsalRun,configBody,onStage=()=>{},prefix='BASELINE_FIRST',servingTeam=a.baseline}={}){
 onStage(prefix+'_FETCH');
 const [team,core,evaluator,baseline,version,preview,scripts,domains,routes]=await Promise.all([
  ...names.map(n=>io.provider(base+'scripts/'+n+'/deployments')),
  io.provider(base+'scripts/'+names[0]+'/versions/'+a.baseline.version),
  io.provider(base+'scripts/'+names[0]+'/versions/'+a.candidateVersion),
  io.provider(base+'scripts/'+names[0]+'/subdomain'),
  io.provider(base+'scripts'),io.provider(base+'domains'),io.provider('/zones/'+zone+'/workers/routes')
 ]);
 onStage(prefix+'_PINS');
 assertServingPin(team,servingTeam);assertServingPin(core,a.core);assertServingPin(evaluator,a.evaluator);
 assertNoPreview(preview);assert.equal(baseline.id,a.baseline.version);
 onStage(prefix+'_BINDINGS');
 const bindingInventory=sort(assertCandidateProvider({candidate:version,baseline,config,version:a.candidateVersion,tag:candidate.tag,message:candidate.message}));
 assert.deepEqual(sort(bindingInventory),sort(candidate.bindingInventory),'receipt binding inventory drift');
 onStage(prefix+'_INGRESS');rejectPrivateIngress({scripts,domains,routes,rehearsalRun});
 const requiredFlags=new Set(['APP_ENV','BO_PRODUCTION_NATIVE_READS','HO_PRODUCTION_ADMISSION','HO_PRODUCTION_FOUNDER_USER_IDS']);
 const safeVersion={id:version.id,annotations:{'workers/tag':version.annotations?.['workers/tag'],'workers/message':version.annotations?.['workers/message']},resources:{bindings:sort(version.resources.bindings.map(b=>b.type==='service'?{name:b.name,type:b.type,service:b.service,entrypoint:b.entrypoint}:b.type==='plain_text'&&requiredFlags.has(b.name)?{name:b.name,type:b.type,text:b.text}:{name:b.name,type:b.type}))}};
 onStage(prefix+'_CONFIG');
 const prepared=configBody===undefined?undefined:preparePrivateRehearsalConfig({run:rehearsalRun,source:a.source,configBytes:Buffer.from(configBody),candidateVersion:version,candidateReceipt:candidate});
 // Only sanitized pins and a perimeter digest escape the observation adapter.
 // Binding values are used solely for checking, not serialized into evidence.
 return {main:a.source,team:servingTeam,core:a.core,evaluator:a.evaluator,candidateVersion:a.candidateVersion,
  privateResourcesAbsent:true,providerPerimeterVerified:true,perimeterSha256:providerPerimeterSha256({domains,routes,preview}),bindingInventory,version:safeVersion,...(prepared?{prepared}:{})};
}
export async function readProtectedReleaseBaseline({event,runId,io,evidenceIO}){
 for(const f of [io?.github,io?.checkout,io?.canonicalAuthority,io?.provider,io?.config])assert.equal(typeof f,'function','trusted adapter required');
 const first=await admission({event,runId,io});
 const a=first.authorization;
 const evidence=await readTrustedCandidateEvidence({authorization:a,io:evidenceIO});
 const config=JSON.parse(prepareCandidateConfig(await io.config()).body);
 const observed=await snapshot(a,evidence.candidate,io,config);
 // The candidate authority supplies the original exact Core/Evaluator receipts.
 // Do not select arbitrary newer or "latest" runs from the release issue.
 await io.canonicalAuthority(a,evidence.candidateAuthority);
 const last=await admission({event,runId,io});assert.deepEqual(last,first,'release authority drift during observation');
 const refreshed=await snapshot(a,evidence.candidate,io,config);assert.deepEqual(refreshed,observed,'provider perimeter drift');
 return {status:'EXACT_RELEASE_BASELINE_VERIFIED',authorization:a,bodySha256:first.bodySha256,evidence,
  observed:refreshed,providerRehearsal:'NOT_RUN',guardedPostflight:'NOT_RUN',promotionAuthorized:false,productionAcceptance:false};
}
/** Revalidate the exact live issue/main/run while the two admitted private scripts exist. */
export async function refreshProtectedRehearsalAdmission({event,runId,io}){
 return admission({event,runId,io,rehearsal:true});
}
export async function readProtectedRehearsalBaseline({event,runId,io,evidenceIO,onStage=()=>{}}){
 for(const f of [io?.github,io?.checkout,io?.canonicalAuthority,io?.provider,io?.config])assert.equal(typeof f,'function','trusted adapter required');
 onStage('BASELINE_INITIAL_ADMISSION');
 const first=await admission({event,runId,io,rehearsal:true}),a=first.authorization;
 onStage('BASELINE_CANDIDATE_EVIDENCE');
 const evidence=await readTrustedCandidateEvidence({authorization:a,io:evidenceIO});
 const configBody=prepareCandidateConfig(await io.config()).body,config=JSON.parse(configBody);
 const options={rehearsalRun:runId,configBody,onStage};
 const initial=await snapshot(a,evidence.candidate,io,config,{...options,prefix:'BASELINE_FIRST'});
 await io.canonicalAuthority(a,evidence.candidateAuthority,onStage);
 onStage('BASELINE_RECHECK_ADMISSION');
 assert.deepEqual(await admission({event,runId,io,rehearsal:true}),first,'rehearsal authority drift');
 const refreshed=await snapshot(a,evidence.candidate,io,config,{...options,prefix:'BASELINE_RECHECK'});
 onStage('BASELINE_COMPARE');assert.deepEqual(refreshed,initial,'private rehearsal perimeter drift');
 // Prepared private config is in-process only: do not retain or print it.
 return {status:'EXACT_REHEARSAL_BASELINE_VERIFIED',authorization:a,bodySha256:first.bodySha256,evidence,observed:refreshed,releaseAuthorized:false,productionAcceptance:false};
}
/** PAP-2644: read the live, exact promoted version using the same perimeter guard; the original candidate/rollback pin remains immutable. */
export async function observeProtectedServingWave({authorization:a,candidate,ownedDeployment,io}){
 assert.match(ownedDeployment,uuid);assert.notEqual(ownedDeployment,a.baseline.deployment);
 const config=JSON.parse(prepareCandidateConfig(await io.config()).body);
 return snapshot(a,candidate,io,config,{servingTeam:{version:a.candidateVersion,deployment:ownedDeployment}});
}
export async function readProtectedPromotionEvidence({event,runId,io,evidenceIO,verifyCapabilities}){
 assert.equal(typeof verifyCapabilities,'function','independent protected recovery/postflight capability verification required');
 const initial=await readProtectedReleaseBaseline({event,runId,io,evidenceIO}),a=initial.authorization,e=initial.evidence;
 const q=await readTrustedQualifiedRehearsal({authorization:a,candidate:e.candidate,packageProof:e.packageProof,isolatedRoleProof:e.isolatedRoleProof,io:evidenceIO});
 // Capability verification belongs to the independently admitted protected
 // caller, never to a raw issue/artifact assertion or a local synthetic result.
 const capability=await verifyCapabilities({authorization:structuredClone(a),runId});
 assert.equal(capability.source,a.source);assert.equal(capability.run,runId);
 assert.equal(capability.recoveryArmedCapabilityVerified,true);assert.equal(capability.guardedPostflightCapabilityVerified,true);
 const live=await readProtectedReleaseBaseline({event,runId,io,evidenceIO});
 assert.deepEqual(live,initial,'release baseline or candidate receipt drift');
 const observed={...live.observed,...e.provenance,...q.provenance,candidateTrusted:true,rehearsalTrusted:q.rehearsalTrusted,isolatedRoleProof:e.isolatedRoleProof,authorizationLive:true,oneShot:true,unresolvedRecovery:false,privateRehearsalProvenanceVerified:q.rehearsalTrusted,qualifiedPrivateWorker:q.rehearsal.privateWorker,recoveryArmedCapabilityVerified:capability.recoveryArmedCapabilityVerified,guardedPostflightCapabilityVerified:capability.guardedPostflightCapabilityVerified};
 const evidence={authorization:a,candidate:e.candidate,candidateBytes:e.candidateBytes,localProof:e.localProof,manifest:e.manifest,packageProof:e.packageProof,rehearsal:q.rehearsal,rehearsalBytes:q.rehearsalBytes,observed};
 assertPromotionEvidence(evidence);
 return evidence;
}

/** Real protected-run adapters, no CLI entry point. Only the admitted workflow
 * may call them; source-only tests inject mock transport. */
export function createProtectedReleaseBaselineIO({env=process.env,spawn=spawnSync,fetchImpl=fetch,readConfig=()=>readFileSync('wrangler.jsonc','utf8')}={}){
 assert.equal(env.GITHUB_REPOSITORY,RELEASE_REPO);assert.equal(env.GITHUB_REF,'refs/heads/main');
 assert.equal(env.GITHUB_EVENT_NAME,'issues');assert.equal(env.GITHUB_RUN_ATTEMPT,'1');assert.match(env.GITHUB_RUN_ID,id);
 assert.equal(env.CF_ACCOUNT_ID,account);assert.ok(env.GH_TOKEN&&env.CORE_RELEASE_GH_TOKEN&&env.CF_API_TOKEN);
 const execute=(cmd,args,childEnv)=>{
  const r=spawn(cmd,args,{env:childEnv,encoding:'utf8',timeout:180000,maxBuffer:64*1024*1024});
  if(r.status!==0&&cmd==='bash'&&args[0]==='scripts/assert-no-unresolved-recovery.sh'){
   const safe=parseCensusFailureMarker(r.stderr);if(safe)throw safe;
  }
  assert.equal(r.status,0,'canonical observation failed');return r.stdout.trim();
 };
 const scrubbed={...env};for(const k of Object.keys(scrubbed))if(/(TOKEN|SECRET|PASSWORD|CF_|CLOUDFLARE_|CREDENTIAL|API_KEY)/i.test(k))delete scrubbed[k];
 const github=path=>{assert.match(path,/^(?:\/issues\/[1-9][0-9]*|\/actions\/runs\/[1-9][0-9]*|\/git\/ref\/heads\/main)$/);
  return JSON.parse(execute('gh',['api','-X','GET','/repos/'+RELEASE_REPO+path],{...scrubbed,GH_TOKEN:env.GH_TOKEN,GH_PROMPT_DISABLED:'1'}));};
 const git=(...args)=>execute('git',args,scrubbed);
 const checkout=()=>({head:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),clean:git('status','--porcelain')===''});
 const canonicalAuthority=(a,ca,onStage=()=>{})=>{
  const shell=(script,args=[])=>execute('bash',['scripts/'+script,...args],env);
  onStage('CANONICAL_MAIN');shell('assert-main-validation.sh',[RELEASE_REPO,a.source]);
  onStage('CANONICAL_CORE');const core=shell('assert-team-core-authority.sh',['GREENFIELD_OPEN_20261208',a.core.source,a.core.deployment,ca.coreReleaseIssue,ca.coreReleaseRun]);
  assert.equal(core,'GREENFIELD_CORE_AUTHORITY_VERIFIED: exact current OPEN serving proof; no new release authority');
  onStage('CANONICAL_EVALUATOR');const e=JSON.parse(shell('assert-evaluator-provider-authority.sh',[ca.evaluatorIssue,ca.evaluatorRun]));
  assert.equal(e.teamSha,a.source);assert.deepEqual({source:e.evaluatorSha,version:e.version,deployment:e.deployment},a.evaluator);
  onStage('CANONICAL_CORE_RECOVERY');shell('assert-no-core-verification-in-flight.sh');onStage('CANONICAL_TEAM_RECOVERY');shell('assert-no-unresolved-recovery.sh');
 };
 const provider=async path=>{
  const allowed=[base+'scripts',base+'domains','/zones/'+zone+'/workers/routes',...names.map(n=>base+'scripts/'+n+'/deployments'),base+'scripts/'+names[0]+'/subdomain'];
  const vPrefix=base+'scripts/'+names[0]+'/versions/';
  assert.ok(allowed.includes(path)||(path.startsWith(vPrefix)&&uuid.test(path.slice(vPrefix.length))),'unexpected provider path');
  const endpoint=path===base+'scripts'?'SCRIPT_INVENTORY':path===base+'domains'?'DOMAIN_INVENTORY':path.endsWith('/workers/routes')?'ROUTE_INVENTORY':path===base+'scripts/'+names[0]+'/subdomain'?'TEAM_SUBDOMAIN':path.startsWith(vPrefix)?'TEAM_VERSION':path===base+'scripts/'+names[0]+'/deployments'?'TEAM_DEPLOYMENTS':path===base+'scripts/'+names[1]+'/deployments'?'CORE_DEPLOYMENTS':'EVALUATOR_DEPLOYMENTS';
  const body=await readSanitizedProviderEnvelope(endpoint,()=>fetchImpl('https://api.cloudflare.com/client/v4'+path,{method:'GET',headers:{Authorization:'Bearer '+env.CF_API_TOKEN},signal:AbortSignal.timeout(20000)}));return body.result;
 };
 return {github,checkout,canonicalAuthority,provider,config:readConfig};
}
export function createProtectedReleaseBaselineReader({env=process.env,spawn=spawnSync,fetchImpl=fetch,readConfig,event}={}){
 const io=createProtectedReleaseBaselineIO({env,spawn,fetchImpl,readConfig});
 const evidenceIO=createProtectedCandidateEvidenceIO({env,spawn});
 assert.ok(event&&event.action==='opened');
 return ()=>readProtectedReleaseBaseline({event,runId:env.GITHUB_RUN_ID,io,evidenceIO});
}
