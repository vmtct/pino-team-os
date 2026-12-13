// PAP-1017: one-shot, read-only authority bridge for the exact verified
// greenfield OPEN recovery. Not a release grant; no provider mutation.
// Keep legacy Core authority separate. A new Core release needs new review.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PIN = Object.freeze({
  core: '63eaab0c0c613908047c197d00ff9e6414d5ce5b',
  control: 'd19408beaf13deaa66b873160b38f27dbabd7eb2',
  manifest: 'c8732e7352b13641bc6090d5f0d2c4571aab31499dfbf6464d09a6b90d680186',
  issue: 2412, run: 48017446480, actor: 56582243,
  body: 'cf4f360172d08d911f50f145648313d57f788cadd3c460a26ea68a2292216053',
  artifact: 16150209355,
  archive: '7d8ffcdd6c6f2074ceedcacaa4aa7fb3dbb07df840e9efacad82ee86cf1765e8',
  armComment: 7510991271, armDigest: '30ddae031f34a68365aba49efdc5ac860f74fda5f7299abf7aa2185860458ac8',
  armBody: 'f9b12af104bcbf017f1b513a4d287df37ccce9dfbd03cdd774bf22ab665deb42',
  version: 'f38cb133-8201-47a3-8de1-3812314a762f',
  deployment: '0112c73b-d44b-46d1-99d2-12f7b6b36392',
  heldVersion: 'bb17ff97-cc38-48bb-a497-c954178ac7b6',
  heldDeployment: '6e5f474d-2ad3-4404-91c3-92e53836982e',
  marker: 'PINO_GREENFIELD_OPEN_PROMOTION:63eaab0c0c613908047c197d00ff9e6414d5ce5b:c8732e7352b13641bc6090d5f0d2c4571aab31499dfbf6464d09a6b90d680186:48017446480:6316dca9-6d11-4f80-863a-a85e4c21f398',
  db: 'b7c0f18c-afc2-4f2c-beed-949838d9bbfd',
  account: '952c3c8a236f8e4cbcf6ee10b86ad70c',
});
const repo = 'vmtct/pino-core';
const workflow = 'core-greenfield-production-release.yml';
const member = 'greenfield-protected-reopen.json';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const check = (ok, reason) => { if (!ok) throw Error('GREENFIELD_CORE_AUTHORITY_HOLD: ' + reason); };
const identity = x => x?.id === PIN.actor && x?.login === 'vmtct';
const exactVersion = (d, id) => d?.versions?.length === 1 && d.versions[0].version_id === id && d.versions[0].percentage === 100;
export function verifyRequest(args) {
  check(args.length === 4 && args[0] === PIN.core && args[1] === PIN.deployment && args[2] === String(PIN.issue) && args[3] === String(PIN.run), 'request pin mismatch');
}
export function verifyHostedEvidence({run, issue, jobs, artifact, arm, recent, active, archive}) {
  check(run?.id === PIN.run && run.repository?.full_name === repo &&
    run.path === '.github/workflows/' + workflow && run.head_sha === PIN.control &&
    run.event === 'issues' && run.run_attempt === 1 && run.status === 'completed' &&
    run.conclusion === 'success' && identity(run.actor) && identity(run.triggering_actor) &&
    run.display_title === 'Core greenfield production release #' + PIN.issue + ' @ ' + PIN.control, 'run identity');
  check(issue?.number === PIN.issue && issue.state === 'open' && identity(issue.user) &&
    issue.title === '[GPT] Core greenfield production reopen' && typeof issue.body === 'string' &&
    hash(issue.body) === PIN.body, 'exact issue authority');
  check(jobs?.total_count === 5 && jobs.jobs?.length === 5 &&
    jobs.jobs.filter(j => j.name === 'admission' && j.id === 147309862476 && j.status === 'completed' && j.conclusion === 'success').length === 1 &&
    jobs.jobs.filter(j => j.name === 'protected-reopen' && j.id === 147311145411 && j.status === 'completed' && j.conclusion === 'success').length === 1 &&
    jobs.jobs.filter(j => ['protected-cutover','protected-recovery','candidate-bootstrap'].includes(j.name) && j.status === 'completed' && j.conclusion === 'skipped').length === 3, 'job identity');
  check(artifact?.id === PIN.artifact && artifact.name === 'greenfield-protected-reopen-' + PIN.run + '-1' &&
    artifact.expired === false && artifact.digest === 'sha256:' + PIN.archive &&
    artifact.workflow_run?.id === PIN.run && artifact.workflow_run?.head_sha === PIN.control, 'artifact provenance');
  check(arm?.id === PIN.armComment && arm.user?.login === 'github-actions[bot]' && typeof arm.body === 'string' &&
    hash(arm.body) === PIN.armBody && arm.body.startsWith('PINO_GREENFIELD_OPEN_PROMOTION: **RECOVERY_ARMED**'), 'durable arm');
  check(Number.isInteger(recent?.total_count) && recent.total_count <= 100 &&
    recent.workflow_runs?.length === recent.total_count &&
    recent.workflow_runs.some(r => r.id === PIN.run) &&
    recent.workflow_runs.every(r => r.id === PIN.run || (r.status === 'completed' && r.conclusion === 'skipped')), 'new or uncertain greenfield execution');
  check(Array.isArray(active) && active.length === 5 && active.every(x=>x?.total_count===0 && x.workflow_runs?.length===0), 'active greenfield execution');
  check(Buffer.isBuffer(archive) && archive.length > 0 && archive.length < 16*1024*1024 && hash(archive) === PIN.archive, 'archive bytes');
}
export function readReceipt(archive) {
  const dir = mkdtempSync(join(tmpdir(), 'pino-team-core-authority-'));
  try {
    const zip = join(dir, 'receipt.zip');
    writeFileSync(zip, archive);
    const win = process.platform === 'win32';
    const tool = win ? 'tar.exe' : 'unzip';
    const names = execFileSync(tool, win ? ['-tf', zip] : ['-Z1', zip], {encoding:'utf8',timeout:10000,maxBuffer:65536}).trim().split(/\r?\n/);
    const expected = [member,...['postflight','preflight','promotion','recovery','upload'].map(x=>'greenfield-reopen-'+PIN.run+'-'+x+'.json')];
    check(names.length === expected.length && new Set(names).size === expected.length && expected.every(n=>names.includes(n)), 'archive inventory');
    return JSON.parse(execFileSync(tool, win ? ['-xOf',zip,member] : ['-p',zip,member],{encoding:'utf8',timeout:10000,maxBuffer:1024*1024}));
  } finally { rmSync(dir,{recursive:true,force:true}); }
}
export function verifyReceipt(r) {
  check(r?.kind === 'PINO_GREENFIELD_PROTECTED_REOPEN_V1' &&
    r.status === 'OPEN_SERVING_AWAITING_AUTHENTICATED_POSTFLIGHT' &&
    r.phase === 'postflight' && r.ingressState === 'OPEN_VERIFIED' &&
    r.productionHold === false && r.uploadAttempted === false && r.promotionAttempted === true &&
    r.knownVersion === PIN.version && r.knownDeployment === PIN.deployment, 'protected report');
  const p=r.promotion, a=p?.attempt, b=p?.readback;
  check(p?.status === 'SERVING_OPEN_VERSION_VERIFIED' && a?.kind === 'PINO_GREENFIELD_OPEN_PROMOTION_ATTEMPT_V1' &&
    a.coreSha === PIN.core && a.manifestSha256 === PIN.manifest && a.runId === PIN.run && a.issueNumber === PIN.issue &&
    a.authorizationBodySha256 === PIN.body && a.candidateVersion === PIN.version && a.ingressMode === 'OPEN' &&
    a.predecessor?.version === PIN.heldVersion && a.predecessor?.deployment === PIN.heldDeployment && a.marker === PIN.marker &&
    a.recoveryOf?.issueNumber === 2410 && a.recoveryOf?.runId === 47989876668, 'protected promotion attempt');
  check(p.armReceipt?.status === 'DURABLE_PROMOTION_ATTEMPT_VERIFIED' &&
    p.armReceipt?.attemptSha256 === PIN.armDigest && p.armReceipt?.issueNumber === PIN.issue &&
    p.armReceipt?.commentId === PIN.armComment && p.armReceipt?.bodySha256 === PIN.armBody, 'protected arm receipt');
  check(b?.status === 'SERVING_OPEN_VERSION_VERIFIED' && b.coreSha === PIN.core && b.manifestSha256 === PIN.manifest &&
    b.versionId === PIN.version && b.deploymentId === PIN.deployment && b.deploymentMarker === PIN.marker &&
    b.ingressMode === 'OPEN' && b.candidateTraffic === 100 && b.bindingsMatchHeldExceptIngress === true &&
    b.liveAndPreviewPerimeterObserved === true, 'protected serving readback');
  const f=r.postflight;
  check(f?.status === 'OPEN_PROVIDER_INTEGRITY_VERIFIED' && f.migrationCount === 219 &&
    f.quickCheck === 'ok' && f.foreignKeyViolations === 0 && f.temporaryRebuildTables === 0, 'provider integrity receipt');
  // The receipt deliberately does not prove end-user QA, or grant another release.
  check(r.authenticatedPostflightRequired === true && f.authenticatedPostflightVerified === false &&
    ['releaseAuthorized','reopenAuthorized','rollbackAuthorized','deleteAuthorized','deployable','releaseComplete'].every(k=>r[k]===false), 'unexpected authority escalation');
}
export function verifyProvider({deployments,version}) {
  const [current, previous] = deployments?.deployments ?? [];
  check(current?.id === PIN.deployment && exactVersion(current,PIN.version) &&
    current.annotations?.['workers/message'] === PIN.marker &&
    previous?.id === PIN.heldDeployment && exactVersion(previous,PIN.heldVersion), 'current serving deployment drift');
  const bindings = version?.resources?.bindings;
  check(version?.id === PIN.version && Array.isArray(bindings), 'version missing');
  function binding(name,type,property,value) {
    const b=bindings.filter(x=>x.name===name);
    return b.length===1 && b[0].type===type && b[0][property]===value;
  }
  check(binding('PINO_GREENFIELD_INGRESS_MODE','plain_text','text','OPEN') &&
    binding('DB','d1','database_id',PIN.db) &&
    binding('MEDIA','r2_bucket','bucket_name','pino-media') &&
    binding('MEMBER_MEDIA','r2_bucket','bucket_name','pino-member-media-cutover-pap1017') &&
    binding('STAFF_DOCUMENTS','r2_bucket','bucket_name','pino-staff-documents-cutover-pap1017'), 'live binding drift');
}
export function loadHostedEvidence(readJson,readBytes) {
  const base='repos/'+repo+'/';
  return {
    run:readJson(base+'actions/runs/'+PIN.run),
    issue:readJson(base+'issues/'+PIN.issue),
    jobs:readJson(base+'actions/runs/'+PIN.run+'/jobs?per_page=100'),
    artifact:readJson(base+'actions/artifacts/'+PIN.artifact),
    arm:readJson(base+'issues/comments/'+PIN.armComment),
    recent:readJson(base+'actions/workflows/'+workflow+'/runs?created=%3E%3D2026-12-08T08%3A00%3A00Z&per_page=100'),
    active:['queued','in_progress','requested','waiting','pending'].map(status=>readJson(base+'actions/workflows/'+workflow+'/runs?status='+status+'&per_page=100')),
    archive:readBytes(base+'actions/artifacts/'+PIN.artifact+'/zip'),
  };
}
async function main() {
  verifyRequest(process.argv.slice(2));
  check(process.env.CF_ACCOUNT_ID === PIN.account && !!process.env.CF_API_TOKEN && !!process.env.CORE_RELEASE_GH_TOKEN,'protected custody unavailable');
  const env={...process.env,GH_TOKEN:process.env.CORE_RELEASE_GH_TOKEN,GH_PROMPT_DISABLED:'1'};
  delete env.CF_API_TOKEN; delete env.CORE_RELEASE_GH_TOKEN;
  const bytes=path=>execFileSync('gh',['api',path],{env,timeout:45000,maxBuffer:16*1024*1024,stdio:['ignore','pipe','ignore']});
  const evidence=loadHostedEvidence(path=>JSON.parse(bytes(path).toString('utf8')),bytes);
  verifyHostedEvidence(evidence);
  verifyReceipt(readReceipt(evidence.archive));
  const cf=async suffix=>{
    const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+PIN.account+'/workers/scripts/pino-core/'+suffix,{
      method:'GET',headers:{Authorization:'Bearer '+process.env.CF_API_TOKEN},signal:AbortSignal.timeout(20000)
    });
    check(response.ok,'provider read failed');
    const json=await response.json();
    check(json.success===true,'provider rejected read');
    return json.result;
  };
  verifyProvider({deployments:await cf('deployments'),version:await cf('versions/'+PIN.version)});
  console.log('GREENFIELD_CORE_AUTHORITY_VERIFIED: exact current OPEN serving proof; no new release authority');
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) main().catch(e=>{
  console.error(e.message.startsWith('GREENFIELD_CORE_AUTHORITY_HOLD:')?e.message:'GREENFIELD_CORE_AUTHORITY_HOLD: evidence transport or parse failed');process.exitCode=1;
});
