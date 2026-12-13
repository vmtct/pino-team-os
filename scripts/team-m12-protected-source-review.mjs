import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { M12_CORE_CONTROL_SOURCE } from './team-m12-core-control-chain.mjs';

const REPOSITORY = 'vmtct/pino-team-os';
const REPOSITORY_ID = 1330753990;
const TITLE = '[GPT] Team M12 protected source review';
const SCOPE = 'ho-bo-tos-mvp-v1';
const CANDIDATE = Object.freeze({
  source: 'ce922500bf1a3643056724ec532de23beb2a26e7',
  tree: '94040b36b89c491851f4a3d0b068ad2a7cc869a8',
  branch: 'rt-20261211-tw-01-m12-team-core-repin',
  run: 48954478168,
  workflow: 338354422,
  artifact: 16608921188,
  artifactName: 'pap2724-m12-core-repin-package',
  archiveBytes: 6638938,
  archiveSha256: '85736f39bf8456e76e8eb30d99904a0a50c79c82d28e4a581949382cda45730d',
});

export function assertM12SourceReviewEvent(event, runtime) {
  assert.equal(runtime.event, 'issues');
  assert.equal(runtime.actor, 'vmtct');
  assert.equal(runtime.triggeringActor, 'vmtct');
  assert.equal(runtime.attempt, '1');
  assert.equal(runtime.ref, 'refs/heads/main');
  assert.match(runtime.sha, /^[a-f0-9]{40}$/);
  assert.equal(runtime.checkout, runtime.sha);
  assert.equal(event.action, 'opened');
  assert.equal(event.repository?.id, REPOSITORY_ID);
  assert.equal(event.repository?.full_name, REPOSITORY);
  assert.equal(event.sender?.login, 'vmtct');
  assert.equal(event.issue?.user?.login, 'vmtct');
  assert.equal(event.issue?.state, 'open');
  assert.equal(event.issue?.title, TITLE);
  assert.ok(Number.isSafeInteger(event.issue?.number) && event.issue.number > 0);
  const expected = [
    `scope: ${SCOPE}`,
    'mode: source-review-only',
    `workflow-head: ${runtime.sha}`,
    `team-source: ${CANDIDATE.source}`,
    `team-artifact: ${CANDIDATE.artifact}`,
    `core-control-source: ${M12_CORE_CONTROL_SOURCE}`,
  ].join('\n');
  assert.ok(typeof event.issue.body === 'string' && event.issue.body.length <= 512);
  const body = event.issue.body.replaceAll('\r\n', '\n').replace(/\n$/, '');
  assert.ok(body === expected, 'M12 source review request does not match the exact pins');
}

export function verifyM12SourcePackage({ run, artifact, commit, archive }) {
  assert.equal(run.id, CANDIDATE.run);
  assert.equal(run.workflow_id, CANDIDATE.workflow);
  assert.equal(run.event, 'workflow_dispatch');
  assert.equal(run.path, '.github/workflows/pr-validation.yml');
  assert.equal(run.head_sha, CANDIDATE.source);
  assert.equal(run.head_branch, CANDIDATE.branch);
  assert.equal(run.actor?.login, 'vmtct');
  assert.equal(run.triggering_actor?.login, 'vmtct');
  assert.equal(run.run_attempt, 1);
  assert.equal(run.status, 'completed');
  assert.equal(run.conclusion, 'success');
  for (const repo of [run.repository, run.head_repository]) {
    assert.equal(repo?.id, REPOSITORY_ID);
    assert.equal(repo?.full_name, REPOSITORY);
  }
  assert.equal(commit.sha, CANDIDATE.source);
  assert.equal(commit.tree?.sha, CANDIDATE.tree);
  assert.equal(artifact.id, CANDIDATE.artifact);
  assert.equal(artifact.name, CANDIDATE.artifactName);
  assert.equal(artifact.expired, false);
  assert.equal(artifact.size_in_bytes, CANDIDATE.archiveBytes);
  assert.equal(artifact.digest, `sha256:${CANDIDATE.archiveSha256}`);
  assert.deepEqual(artifact.workflow_run, {
    id: CANDIDATE.run,
    repository_id: REPOSITORY_ID,
    head_repository_id: REPOSITORY_ID,
    head_branch: CANDIDATE.branch,
    head_sha: CANDIDATE.source,
  });
  assert.ok(Buffer.isBuffer(archive) && archive.length === CANDIDATE.archiveBytes);
  assert.equal(createHash('sha256').update(archive).digest('hex'), CANDIDATE.archiveSha256);
  return {
    kind: 'M12_PROTECTED_SOURCE_PACKAGE_READBACK',
    schemaVersion: 1,
    scope: SCOPE,
    teamSource: CANDIDATE.source,
    teamTree: CANDIDATE.tree,
    teamCiRun: CANDIDATE.run,
    teamArtifact: CANDIDATE.artifact,
    archiveSha256: CANDIDATE.archiveSha256,
    coreControlSourcePin: M12_CORE_CONTROL_SOURCE,
    coreProductionCompatibilityVerified: false,
    protectedSmoke: 'NOT_RUN',
    sourceOnly: true,
    providerQualification: false,
    hostedAuthorized: false,
    productionAcceptance: false,
    releaseAuthorized: false,
    sendable: false,
  };
}

function runSourceReview() {
  const env = process.env;
  const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
  assertM12SourceReviewEvent(event, {
    event: env.GITHUB_EVENT_NAME,
    actor: env.GITHUB_ACTOR,
    triggeringActor: env.GITHUB_TRIGGERING_ACTOR,
    attempt: env.GITHUB_RUN_ATTEMPT,
    ref: env.GITHUB_REF,
    sha: env.GITHUB_SHA,
    checkout: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  });

  const repo = `repos/${REPOSITORY}`;
  const artifactPath = `${repo}/actions/artifacts/${CANDIDATE.artifact}`;
  const get = (path, maxBuffer = 512 * 1024) => execFileSync('gh', ['api', '--hostname', 'github.com', '--method', 'GET', path], {
    maxBuffer,
    timeout: 60_000,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const readJson = path => JSON.parse(get(path));
  const run = readJson(`${repo}/actions/runs/${CANDIDATE.run}`);
  const artifact = readJson(artifactPath);
  const commit = readJson(`${repo}/git/commits/${CANDIDATE.source}`);
  const archive = get(`${artifactPath}/zip`, CANDIDATE.archiveBytes + 1024);
  const result = verifyM12SourcePackage({ run, artifact, commit, archive });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSourceReview();
}
