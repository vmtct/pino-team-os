/** PAP-2606: exact protected-run journal. All IO is supplied by the trusted
 * caller; no credentials are read or printed by this module. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {SCOPE,CONFIG_SHA} from './team-wave-contract.mjs';
import {GREENFIELD_RELEASE_MODE} from './team-wave-greenfield-evidence.mjs';
export const RELEASE_REPO='vmtct/pino-team-os';
export const RELEASE_TITLE='[GPT] Team wave guarded production release';
export const RELEASE_WORKFLOW='Team wave guarded production release';
export const RELEASE_PATH='.github/workflows/team-wave-guarded-production-release.yml';
export const ARM_PREFIX='PINO_TEAM_WAVE_PRODUCTION_RELEASE: **RECOVERY_ARMED**';
export const RESTORE_PREFIX='PINO_TEAM_WAVE_PRODUCTION_RELEASE: **RESTORE_ARMED**';
export const TERMINAL_PREFIX='TEAM_WAVE_GUARDED_PRODUCTION_RELEASE';
const id=/^[1-9][0-9]*$/,sha=/^[0-9a-f]{40}$/,digest=/^[0-9a-f]{64}$/,uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const hash=x=>createHash('sha256').update(x).digest('hex');
const exact=(o,ks)=>{assert.ok(o&&typeof o==='object'&&!Array.isArray(o));assert.deepEqual(Object.keys(o).sort(),[...ks].sort(),'unexpected receipt fields');};
const canonical=a=>JSON.stringify(a,null,2);
const runId=r=>{assert.match(String(r.id),id);return String(r.id);};
const issueId=i=>{assert.match(String(i.number),id);return String(i.number);};
const marker=(a,r)=>'PINO_TEAM_WAVE_PRODUCTION:'+a.source+':'+runId(r)+':1:'+a.candidateVersion;
const pin=(p,withSource)=>{exact(p,withSource?['source','version','deployment']:['version','deployment']);if(withSource)assert.match(p.source,sha);assert.match(p.version,uuid);assert.match(p.deployment,uuid);};
export function parseWaveReleaseAuthority(body){
 assert.equal(typeof body,'string');assert.ok(Buffer.byteLength(body)<16000,'oversize authorization');
 const a=JSON.parse(body);
 exact(a,['schemaVersion','mode','source','tree','configSha256','candidateVersion','candidateRun','candidateArtifact','candidateReceiptSha256','rehearsalRun','rehearsalArtifact','rehearsalReceiptSha256','core','evaluator','baseline','scope']);
 assert.equal(a.schemaVersion,1);assert.ok(['RELEASE_TEAM_WAVE_WORKFORCE_READ_V1_PRIVATE_REHEARSAL',GREENFIELD_RELEASE_MODE].includes(a.mode),'unknown release mode');
 assert.equal(a.scope,SCOPE);assert.equal(a.configSha256,CONFIG_SHA);
 for(const k of ['source','tree'])assert.match(a[k],sha);
 for(const k of ['candidateRun','candidateArtifact','rehearsalRun','rehearsalArtifact'])assert.match(a[k],id);
 for(const k of ['candidateReceiptSha256','rehearsalReceiptSha256'])assert.match(a[k],digest);
 assert.notEqual(a.candidateRun,a.rehearsalRun);assert.notEqual(a.candidateArtifact,a.rehearsalArtifact);
 assert.match(a.candidateVersion,uuid);pin(a.core,true);pin(a.evaluator,true);pin(a.baseline,false);
 assert.notEqual(a.candidateVersion,a.baseline.version);
 assert.equal(body,canonical(a),'noncanonical authorization body');
 return {authorization:a,bodySha256:hash(body)};
}
export function assertWaveRunIdentity({run,issue}){
 assert.equal(run.repository?.full_name,RELEASE_REPO);
 assert.equal(run.head_repository?.full_name,RELEASE_REPO);
 assert.equal(run.head_branch,'main');assert.equal(run.event,'issues');
 assert.equal(run.path,RELEASE_PATH);assert.ok([RELEASE_WORKFLOW,run.display_title].includes(run.name),'unexpected API run name');
 assert.equal(run.run_attempt,1);assert.equal(run.actor?.login,'vmtct');assert.equal(run.triggering_actor?.login,'vmtct');
 assert.match(run.head_sha,sha);runId(run);issueId(issue);
 assert.equal(issue.user?.login,'vmtct');
 assert.equal(run.display_title,RELEASE_WORKFLOW+' #'+issueId(issue)+' @ '+run.head_sha);
 assert.ok(Number.isFinite(Date.parse(run.created_at)),'run creation time');
}
export function assertWaveReleaseAdmission({event,issue,run,main,tree}){
 assertWaveRunIdentity({run,issue});
 assert.equal(event.action,'opened');assert.equal(event.repository?.full_name,RELEASE_REPO);
 assert.equal(event.issue?.number,issue.number);assert.equal(event.issue?.user?.login,'vmtct');
 assert.equal(event.issue?.title,RELEASE_TITLE);assert.equal(issue.title,RELEASE_TITLE);assert.equal(issue.state,'open');
 assert.equal(event.issue.body,issue.body,'live authority edited');
 assert.equal(run.status,'in_progress');
 const parsed=parseWaveReleaseAuthority(issue.body);
 assert.equal(parsed.authorization.source,run.head_sha);
 assert.equal(parsed.authorization.source,main,'main drift');assert.equal(parsed.authorization.tree,tree,'tree drift');
 return parsed;
}
function validateArm(arm,run){
 exact(arm,['schemaVersion','runId','attempt','authorization','oldDeployment','oldVersion','candidateVersion','marker']);
 assert.equal(arm.schemaVersion,1);assert.equal(arm.runId,runId(run));assert.equal(arm.attempt,1);
 const a=parseWaveReleaseAuthority(canonical(arm.authorization)).authorization;
 assert.equal(a.source,run.head_sha);assert.equal(arm.oldDeployment,a.baseline.deployment);assert.equal(arm.oldVersion,a.baseline.version);
 assert.equal(arm.candidateVersion,a.candidateVersion);assert.equal(arm.marker,marker(a,run));
 return a;
}
export function makeWaveRestoreIntent(arm,ownedDeployment){
 assert.match(ownedDeployment,uuid);assert.notEqual(ownedDeployment,arm.oldDeployment);
 return {schemaVersion:1,runId:arm.runId,attempt:1,marker:arm.marker,ownedDeployment,restoreMarker:arm.marker.replace('PINO_TEAM_WAVE_PRODUCTION:','PINO_TEAM_WAVE_RECOVERY:')};
}
function validateRestoreIntent(intent,arm){
 assert.ok(arm,'restore intent without durable promotion arm');
 assert.deepEqual(intent,makeWaveRestoreIntent(arm,intent?.ownedDeployment),'restore intent mismatch');
}
function validateTerminal(record,arm,intent){
 assert.ok(arm,'terminal without durable arm');
 const pass=record?.status==='GUARDED_PRODUCTION_POSTFLIGHT_PASS';
 assert.ok(pass||record?.status==='RECOVERED','nonterminal disposition');
 exact(record,pass?['status','runId','marker','deployment','version','productionAcceptance']:['status','runId','marker','deployment','productionAcceptance']);
 assert.equal(record.runId,arm.runId);assert.equal(record.marker,arm.marker);assert.match(record.deployment,uuid);
 assert.notEqual(record.deployment,arm.oldDeployment);assert.equal(record.productionAcceptance,pass);
 if(pass){assert.equal(intent,null,'restore intent already recorded');assert.equal(record.version,arm.candidateVersion);}
 else{validateRestoreIntent(intent,arm);assert.notEqual(record.deployment,intent.ownedDeployment);}
 return pass?'PASS':'RECOVERED';
}
function header(kind,run){
 const prefix=kind==='ARM'?ARM_PREFIX:kind==='RESTORE'?RESTORE_PREFIX:TERMINAL_PREFIX+': **'+kind+'**';
 return prefix+'\n\nWorkflow run: '+runId(run)+'\nWorkflow attempt: 1\n';
}
function encode(kind,receipt,run,issue,arm,intent){
 const a=kind==='ARM'?validateArm(receipt,run):validateArm(arm,run);
 if(kind==='RESTORE')validateRestoreIntent(receipt,arm);
 else if(kind!=='ARM')assert.equal(validateTerminal(receipt,arm,intent),kind);
 const envelope={schemaVersion:1,issue:issueId(issue),source:run.head_sha,bodySha256:hash(canonical(a)),receipt};
 return header(kind,run)+'Receipt: '+JSON.stringify(envelope);
}
function readRecords(comments,run,issue){
 assert.ok(Array.isArray(comments),'complete paginated comments required');
 const kinds=['ARM','RESTORE','PASS','RECOVERED'],records={};
 const ownRun='Workflow run: '+runId(run);
 for(const c of comments){
  if(c.user?.login!=='github-actions[bot]'||c.user?.type!=='Bot')continue;
  const body=c.body;
  if(typeof body!=='string')continue;
  const kind=kinds.find(k=>body.startsWith(k==='ARM'?ARM_PREFIX:k==='RESTORE'?RESTORE_PREFIX:TERMINAL_PREFIX+': **'+k+'**'));
  if(!kind)continue;
  assert.ok(body.split('\n').includes(ownRun),'trusted receipt run mismatch');
  assert.ok(!records[kind],'duplicate trusted '+kind+' receipt');
  assert.ok(Number.isFinite(Date.parse(c.created_at))&&Date.parse(c.created_at)>=Date.parse(run.created_at),'receipt predates run');
  assert.equal(c.created_at,c.updated_at,'edited recovery receipt');
  const prefix=header(kind,run)+'Receipt: ';
  assert.ok(body.startsWith(prefix),'malformed receipt');
  const envelope=JSON.parse(body.slice(prefix.length));
  exact(envelope,['schemaVersion','issue','source','bodySha256','receipt']);
  assert.equal(envelope.schemaVersion,1);assert.equal(envelope.issue,issueId(issue));assert.equal(envelope.source,run.head_sha);
  assert.match(envelope.bodySha256,digest);
  records[kind]={body,envelope,created:Date.parse(c.created_at)};
 }
 const arm=records.ARM?.envelope.receipt;
 if(arm)assert.equal(records.ARM.body,encode('ARM',arm,run,issue));
 const intent=records.RESTORE?.envelope.receipt??null;
 if(intent){
  assert.ok(records.ARM&&records.RESTORE.created>=records.ARM.created,'restore intent predates arm');
  assert.equal(records.RESTORE.body,encode('RESTORE',intent,run,issue,arm));
 }
 assert.ok(!(records.PASS&&records.RECOVERED),'conflicting terminal receipts');
 const kind=records.PASS?'PASS':records.RECOVERED?'RECOVERED':null;
 const terminal=kind?records[kind].envelope.receipt:null;
 if(kind){
  assert.ok(records.ARM&&records[kind].created>=records.ARM.created,'terminal predates arm');
  if(intent)assert.ok(records[kind].created>=records.RESTORE.created,'terminal predates restore intent');
  assert.equal(records[kind].body,encode(kind,terminal,run,issue,arm,intent));
 }
 return {arm:arm??null,intent,terminal};
}
// No retries of ambiguous writes. The caller verifies readback separately.
export function createWaveReleaseJournal({run,issue,admission,readComments,writeComment,recovery=false}){
 assertWaveRunIdentity({run,issue});
 assert.equal(typeof readComments,'function');assert.equal(typeof writeComment,'function');
 if(recovery){assert.equal(run.status,'completed');}
 else{
  assert.equal(run.status,'in_progress');assert.ok(admission);
  assert.deepEqual(admission,parseWaveReleaseAuthority(issue.body));
  assert.equal(admission.authorization.source,run.head_sha);
 }
 const read=async()=>readRecords(await readComments(),run,issue);
 return {
  readState:read,
  readArm:async()=> (await read()).arm,
  readTerminal:async()=> (await read()).terminal,
  readRestoreIntent:async()=> (await read()).intent,
  async armRestore(intent){
   const current=await read();assert.equal(current.intent,null,'restore already armed');assert.equal(current.terminal,null);
   validateRestoreIntent(intent,current.arm);
   await writeComment(encode('RESTORE',intent,run,issue,current.arm));
  },
  async arm(arm){
   assert.equal(recovery,false,'watchdog cannot arm a promotion');
   assert.deepEqual(validateArm(arm,run),admission.authorization);
   const current=await read();assert.equal(current.arm,null,'run already armed');assert.equal(current.terminal,null);
   await writeComment(encode('ARM',arm,run,issue));
  },
  async recordTerminal(terminal){
   const current=await read();assert.equal(current.terminal,null,'terminal already recorded');
   const kind=validateTerminal(terminal,current.arm,current.intent);
   if(recovery)assert.equal(kind,'RECOVERED','watchdog cannot certify product acceptance');
   await writeComment(encode(kind,terminal,run,issue,current.arm,current.intent));
  }
 };
}
