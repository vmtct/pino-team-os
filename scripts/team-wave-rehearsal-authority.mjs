/** PAP-2606: distinct candidate-bound authority for the isolated rehearsal.
 * No release/traffic authority; future rehearsal run/artifact IDs are never
 * fabricated to satisfy the promotion parser. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CONFIG_SHA,SCOPE} from './team-wave-contract.mjs';
import {RELEASE_REPO,parseWaveReleaseAuthority} from './team-wave-production-journal.mjs';
import {GREENFIELD_REHEARSAL_MODE,GREENFIELD_RELEASE_MODE} from './team-wave-greenfield-evidence.mjs';
export const REHEARSAL_MODE='REHEARSE_TEAM_WAVE_WORKFORCE_READ_V1_PRIVATE_ONLY';
export const REHEARSAL_TITLE='[GPT] Team wave qualified private rehearsal';
export const REHEARSAL_WORKFLOW='Team wave qualified private rehearsal';
export const REHEARSAL_PATH='.github/workflows/team-wave-qualified-private-rehearsal.yml';
export const REHEARSAL_ARTIFACT='team-wave-qualified-private-rehearsal-receipt';
const sha=/^[0-9a-f]{40}$/,digest=/^[0-9a-f]{64}$/,id=/^[1-9][0-9]*$/,uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const keys=['schemaVersion','mode','source','tree','configSha256','candidateVersion','candidateRun','candidateArtifact','candidateReceiptSha256','core','evaluator','baseline','scope'];
const exact=(o,ks)=>{assert.ok(o&&typeof o==='object'&&!Array.isArray(o));assert.deepEqual(Object.keys(o).sort(),[...ks].sort(),'unexpected rehearsal authority fields');};
const hash=b=>createHash('sha256').update(b).digest('hex');
function pin(p,source){exact(p,source?['source','version','deployment']:['version','deployment']);if(source)assert.match(p.source,sha);assert.match(p.version,uuid);assert.match(p.deployment,uuid);}
export function parseWaveRehearsalAuthority(body){
 assert.equal(typeof body,'string');assert.ok(Buffer.byteLength(body)<16000);
 const a=JSON.parse(body);exact(a,keys);
 assert.equal(a.schemaVersion,1);assert.ok([REHEARSAL_MODE,GREENFIELD_REHEARSAL_MODE].includes(a.mode),'unknown rehearsal mode');assert.equal(a.scope,SCOPE);assert.equal(a.configSha256,CONFIG_SHA);
 for(const k of ['source','tree'])assert.match(a[k],sha);
 for(const k of ['candidateRun','candidateArtifact'])assert.match(a[k],id);
 assert.match(a.candidateReceiptSha256,digest);assert.match(a.candidateVersion,uuid);
 pin(a.core,true);pin(a.evaluator,true);pin(a.baseline,false);assert.notEqual(a.candidateVersion,a.baseline.version);
 assert.equal(body,JSON.stringify(a,null,2),'noncanonical rehearsal authority');
 return {authorization:a,bodySha256:hash(body)};
}
export function parseCandidateEvidenceReference(a){
 const body=JSON.stringify(a,null,2);
 return ([REHEARSAL_MODE,GREENFIELD_REHEARSAL_MODE].includes(a?.mode)?parseWaveRehearsalAuthority(body):parseWaveReleaseAuthority(body)).authorization;
}
export function rehearsalRefFromRelease(a){
 const release=parseWaveReleaseAuthority(JSON.stringify(a,null,2)).authorization;
 return {...Object.fromEntries(keys.map(k=>[k,release[k]])),mode:release.mode===GREENFIELD_RELEASE_MODE?GREENFIELD_REHEARSAL_MODE:REHEARSAL_MODE};
}
function identity({run,issue}){
 assert.equal(run.repository?.full_name,RELEASE_REPO);assert.equal(run.head_repository?.full_name,RELEASE_REPO);
 assert.equal(run.head_branch,'main');assert.equal(run.event,'issues');assert.equal(run.path,REHEARSAL_PATH);assert.ok([REHEARSAL_WORKFLOW,run.display_title].includes(run.name),'unexpected API run name');
 assert.equal(run.run_attempt,1);assert.equal(run.actor?.login,'vmtct');assert.equal(run.triggering_actor?.login,'vmtct');
 assert.match(String(run.id),id);assert.match(run.head_sha,sha);assert.match(String(issue.number),id);
 assert.equal(issue.title,REHEARSAL_TITLE);assert.equal(issue.user?.login,'vmtct');
 assert.equal(run.display_title,REHEARSAL_WORKFLOW+' #'+issue.number+' @ '+run.head_sha);
 const parsed=parseWaveRehearsalAuthority(issue.body);
 assert.equal(parsed.authorization.source,run.head_sha);
 assert.notEqual(parsed.authorization.candidateRun,String(run.id));
 return parsed;
}
export function assertActiveRehearsalAuthority({event,run,issue,main,tree}){
 const p=identity({run,issue});assert.equal(run.status,'in_progress');
 assert.equal(event.action,'opened');assert.equal(event.repository?.full_name,RELEASE_REPO);
 assert.equal(event.issue?.number,issue.number);assert.equal(event.issue?.title,REHEARSAL_TITLE);assert.equal(event.issue?.user?.login,'vmtct');
 assert.equal(issue.state,'open');assert.equal(event.issue.body,issue.body,'live rehearsal authority changed');
 assert.equal(p.authorization.source,main);assert.equal(p.authorization.tree,tree);
 return p;
}
export function assertCompletedRehearsalAuthority({run,issue,release}){
 const p=identity({run,issue});
 assert.equal(run.status,'completed');assert.equal(run.conclusion,'success');assert.equal(String(run.id),release.rehearsalRun);
 assert.ok(['open','closed'].includes(issue.state));
 assert.deepEqual(p.authorization,rehearsalRefFromRelease(release),'rehearsal differs from exact release tuple');
 return p;
}
