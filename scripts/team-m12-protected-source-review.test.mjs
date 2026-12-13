import assert from 'node:assert/strict';
import test from 'node:test';
import { assertM12SourceReviewEvent, verifyM12SourcePackage } from './team-m12-protected-source-review.mjs';

const workflowHead = 'a'.repeat(40);
const teamSource = 'ce922500bf1a3643056724ec532de23beb2a26e7';
const repo = { id: 1330753990, full_name: 'vmtct/pino-team-os' };
const founder = { login: 'vmtct' };
const body = [
  'scope: ho-bo-tos-mvp-v1',
  'mode: source-review-only',
  `workflow-head: ${workflowHead}`,
  `team-source: ${teamSource}`,
  'team-artifact: 16608921188',
  'core-control-source: ffe0671d37aee7f5c4a205e01e12ff3d5519eeff',
].join('\n');
const event = {
  action: 'opened', repository: repo, sender: founder,
  issue: { number: 1, user: founder, state: 'open', title: 'Team M12 protected source review', body },
};
const runtime = {
  event: 'issues', actor: 'vmtct', triggeringActor: 'vmtct',
  attempt: '1', ref: 'refs/heads/main', sha: workflowHead, checkout: workflowHead,
};

test('exact Founder source review allows native issue newline formats', () => {
  assert.doesNotThrow(() => assertM12SourceReviewEvent(event, runtime));
  const windows = { ...event, issue: { ...event.issue, body: `${body.replaceAll('\n', '\r\n')}\r\n` } };
  assert.doesNotThrow(() => assertM12SourceReviewEvent(windows, runtime));
});

test('source review rejects pilot authority, hosted approval claims and non-native operations', () => {
  for (const candidate of [
    { action: 'edited' },
    { sender: { login: 'different-actor' } },
    { repository: { ...repo, id: repo.id + 1 } },
    { issue: { ...event.issue, title: '[GPT] Team wave qualified private rehearsal' } },
    { issue: { ...event.issue, title: '[GPT] Team M12 protected source review' } },
    { issue: { ...event.issue, body: body.replace('ho-bo-tos-mvp-v1', 'workforce-read-v1') } },
    { issue: { ...event.issue, body: body.replace('source-review-only', 'hosted') } },
    { issue: { ...event.issue, body: body.replace('ffe0671d37aee7f5c4a205e01e12ff3d5519eeff', '4ff8d6f6fbd2ee72533cfb155a7dc6c77e80525b') } },
    { issue: { ...event.issue, body: body.replace('ffe0671d37aee7f5c4a205e01e12ff3d5519eeff', 'd48dc7f8c5055f6171eb525c26993e4cdf03c0da') } },
    { issue: { ...event.issue, body: `${body}\nrelease-authorized: true` } },
  ]) {
    assert.throws(() => assertM12SourceReviewEvent({ ...event, ...candidate }, runtime));
  }
  for (const candidate of [{ attempt: '2' }, { triggeringActor: 'different-actor' }, { checkout: 'b'.repeat(40) }]) {
    assert.throws(() => assertM12SourceReviewEvent(event, { ...runtime, ...candidate }));
  }
});

test('native metadata alone cannot qualify substituted or missing candidate bytes', () => {
  const run = {
    id: 48954478168, workflow_id: 338354422, event: 'workflow_dispatch',
    path: '.github/workflows/pr-validation.yml', head_sha: teamSource,
    head_branch: 'rt-20261211-tw-01-m12-team-core-repin', actor: founder, triggering_actor: founder,
    run_attempt: 1, status: 'completed', conclusion: 'success', repository: repo, head_repository: repo,
  };
  const artifact = {
    id: 16608921188, name: 'pap2724-m12-core-repin-package', expired: false, size_in_bytes: 6638938,
    digest: 'sha256:85736f39bf8456e76e8eb30d99904a0a50c79c82d28e4a581949382cda45730d',
    workflow_run: {
      id: run.id, repository_id: repo.id, head_repository_id: repo.id,
      head_branch: run.head_branch, head_sha: run.head_sha,
    },
  };
  const commit = { sha: teamSource, tree: { sha: '94040b36b89c491851f4a3d0b068ad2a7cc869a8' } };
  assert.throws(() => verifyM12SourcePackage({ run, artifact, commit }));
  assert.throws(() => verifyM12SourcePackage({ run, artifact, commit, archive: Buffer.alloc(artifact.size_in_bytes) }));
});
