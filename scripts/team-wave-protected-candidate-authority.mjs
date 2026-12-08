/** PAP-2606: exact non-promoting candidate authority and provider perimeter.
 * Pure checks; callers must obtain independent live GitHub and provider records.
 * This does not authorize traffic promotion or prove authenticated provider QA. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CONFIG_SHA,SCOPE} from './team-wave-candidate-preflight.mjs';
import {assertProviderPerimeter} from './team-wave-receipt-guard.mjs';
export const TITLE='[GPT] Team wave non-promoting candidate';
export const MODE='UPLOAD_TEAM_WAVE_WORKFORCE_READ_V1_ONLY';
export const TEAM_REPO='vmtct/pino-team-os';
const sha40=/^[0-9a-f]{40}$/,sha64=/^[0-9a-f]{64}$/,id=/^[1-9][0-9]*$/,uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const hash=x=>createHash('sha256').update(x).digest('hex');
function exact(o,keys){assert.ok(o&&typeof o==='object'&&!Array.isArray(o));assert.deepEqual(Object.keys(o).sort(),[...keys].sort(),'authority fields');}
function pin(p,withSource){exact(p,withSource?['source','version','deployment']:['version','deployment']);if(withSource)assert.match(p.source,sha40);assert.match(p.version,uuid);assert.match(p.deployment,uuid);}
export function parseCandidateAuthority(body){
 assert.equal(typeof body,'string');assert.ok(Buffer.byteLength(body)<16000);
 const a=JSON.parse(body);
 exact(a,['schemaVersion','mode','scope','source','tree','configSha256','proof','core','evaluator','baseline','coreReleaseIssue','coreReleaseRun','evaluatorIssue','evaluatorRun']);
 assert.equal(a.schemaVersion,1);assert.equal(a.mode,MODE);assert.equal(a.scope,SCOPE);assert.equal(a.configSha256,CONFIG_SHA);
 assert.match(a.source,sha40);assert.match(a.tree,sha40);
 for(const k of ['coreReleaseIssue','coreReleaseRun','evaluatorIssue','evaluatorRun'])assert.match(a[k],id);
 pin(a.core,true);pin(a.evaluator,true);pin(a.baseline,false);
 exact(a.proof,['proofHead','run','packageArtifact','receiptArtifact','sealSha256','archiveSha256','packageManifestSha256','workerSha256','coreTree']);
 assert.match(a.proof.proofHead,sha40);assert.match(a.proof.coreTree,sha40);assert.match(a.proof.run,id);
 for(const k of ['sealSha256','archiveSha256','packageManifestSha256','workerSha256'])assert.match(a.proof[k],sha64);
 for(const k of ['packageArtifact','receiptArtifact']){exact(a.proof[k],['id','sha256']);assert.match(a.proof[k].id,id);assert.match(a.proof[k].sha256,sha64);}
 assert.notEqual(a.proof.packageArtifact.id,a.proof.receiptArtifact.id);
 // Canonical JSON body eliminates duplicate fields, unknown fields and parser ambiguity.
 assert.equal(body,JSON.stringify(a,null,2),'noncanonical authority body');
 return {authorization:a,bodySha256:hash(body)};
}
export function assertIssueAuthority({event,live,run,main,tree}){
 assert.equal(event.action,'opened');
 assert.equal(event.repository.full_name,TEAM_REPO);
 assert.equal(event.issue.title,TITLE);
 assert.equal(event.issue.user.login,'vmtct');
 assert.equal(live.title,TITLE);assert.equal(live.user.login,'vmtct');assert.equal(live.state,'open');
 assert.equal(live.number,event.issue.number);
 assert.equal(live.body,event.issue.body,'authority edited');
 const {authorization:a,bodySha256}=parseCandidateAuthority(live.body);
 assert.equal(run.repository.full_name,TEAM_REPO);assert.equal(run.head_repository.full_name,TEAM_REPO);
 assert.equal(run.event,'issues');assert.equal(run.head_branch,'main');assert.equal(run.run_attempt,1);
 assert.equal(run.actor.login,'vmtct');assert.equal(run.triggering_actor.login,'vmtct');
 assert.equal(run.path,'.github/workflows/team-wave-protected-candidate.yml');
 assert.equal(run.head_sha,a.source);
 assert.equal(run.display_title,'Team wave non-promoting candidate #'+live.number+' @ '+a.source);
 assert.equal(main,a.source,'main drift');assert.equal(tree,a.tree,'tree drift');
 return {authorization:a,bodySha256};
}
export function assertServingPin(deployments,pin){
 const d=deployments?.deployments?.[0];assert.ok(d,'serving deployment missing');
 assert.equal(d.id,pin.deployment,'deployment drift');
 assert.equal(d.versions?.length,1,'nonexclusive traffic');
 assert.equal(d.versions[0].version_id,pin.version,'serving version drift');
 assert.equal(d.versions[0].percentage,100);
}
export function assertNoPreview(state){
 assert.equal(state.enabled,false,'workers.dev enabled');
 assert.equal(state.previews_enabled,false,'version previews enabled');
}
const additions=Object.freeze({APP_ENV:'production',BO_PRODUCTION_NATIVE_READS:SCOPE,HO_PRODUCTION_ADMISSION:'disabled',HO_PRODUCTION_FOUNDER_USER_IDS:''});
const denied=/FIXTURE|STAGE_REVIEW|STAGING_BYPASS|M1_REVIEW|STAGING_FIXTURE|^BO_UI_ONLY$/i;
export function expectedCandidateBindings(baselineVersion,config){
 const b=baselineVersion.resources.bindings;
 assert.ok(Array.isArray(b)&&b.length>0);
 assert.equal(new Set(b.map(x=>x.name)).size,b.length);
 assert.ok(b.every(x=>!denied.test(x.name)&&!['d1','d1_database'].includes(x.type)),'baseline forbidden binding');
 for(const [k,v] of Object.entries(config.vars)){
  if(Object.hasOwn(additions,k)){assert.equal(v,additions[k],k);continue;}
  const old=b.find(x=>x.name===k);assert.ok(old?.type==='plain_text'&&old.text===v,'unapproved variable change: '+k);
 }
 for(const [k,v] of Object.entries(additions)){
  assert.equal(config.vars[k],v,k);
  const old=b.find(x=>x.name===k);
  if(old)assert.ok(old.type==='plain_text'&&old.text===v,'baseline flag mismatch: '+k);
 }
 return [...b.map(x=>[x.name,x.type]),...Object.keys(additions).filter(k=>!b.some(x=>x.name===k)).map(k=>[k,'plain_text'])];
}
export function assertCandidateProvider({candidate,baseline,config,version,tag,message}){
 const bindingInventory=expectedCandidateBindings(baseline,config);
 assertProviderPerimeter(candidate,{version,tag,message,bindingInventory});
 for(const old of baseline.resources.bindings){
  const got=candidate.resources.bindings.find(x=>x.name===old.name);
  assert.ok(got&&got.type===old.type,'retained binding missing');
  if(old.type==='plain_text'&&!Object.hasOwn(additions,old.name))assert.ok(got.text===old.text,'retained variable drift: '+old.name);
  if(old.type==='send_email')assert.deepEqual(got,old,'email perimeter drift');
 }
 return bindingInventory;
}