import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { M12_CORE_CONTROL_SOURCE, M12_CORE_CONTROL_HOP_COUNT, verifyM12CoreControlChain } from './team-m12-core-control-chain.mjs';

const [evidenceDir, coreRepo, inputPath, ...extra] = process.argv.slice(2);
assert.ok(evidenceDir && coreRepo && inputPath && extra.length === 0,
  'Usage: node scripts/team-m12-core-control-readback.mjs <evidence-dir> <core-git-dir> <sealed-input-json>');

function loadEvidence(meta) {
  assert.ok(Number.isSafeInteger(meta?.artifact?.id) && meta.artifact.id > 0);
  const directory = join(evidenceDir, String(meta.artifact.id));
  return {
    ...meta,
    archiveBytes: readFileSync(join(directory, 'artifact.zip')),
    releaseBytes: readFileSync(join(directory, 'staging-release-receipt.json')),
    migrationBytes: readFileSync(join(directory, 'staging-migration-receipt.json')),
    beforeBytes: readFileSync(join(directory, 'migration-before.json')),
    afterBytes: readFileSync(join(directory, 'migration-after.json')),
  };
}

const native = JSON.parse(readFileSync(join(evidenceDir, 'native.json'), 'utf8'));
assert.equal(native.currentMainSha, M12_CORE_CONTROL_SOURCE);
assert.ok(Array.isArray(native.successors) && native.successors.length === M12_CORE_CONTROL_HOP_COUNT);
const qualification = verifyM12CoreControlChain({
  first: {
    historical: { ...loadEvidence(native.historical), inputBytes: readFileSync(inputPath) },
    successor: loadEvidence(native.first),
    nativeCommit: native.first.nativeCommit,
    currentMainSha: native.first.nativeCommit.sha,
    coreRepo,
  },
  successors: native.successors.map(loadEvidence),
  coreRepos: native.successors.map(() => coreRepo),
  currentMainSha: native.currentMainSha,
});
process.stdout.write(`${JSON.stringify(qualification)}\n`);
