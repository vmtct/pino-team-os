import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// PAP-2609: committed BO public bundle must match the locked canonical generator.
// Never restore or accept stale bytes here: retain the regenerated file for diagnosis.
const asset = 'public/bo-ui-replica/bo-public-views.js';
function invoke(command, args, cwd) {
  const r = spawnSync(command, args, { cwd, encoding: 'utf8' });
  if (r.error || r.status !== 0) {
    throw new Error(r.error?.message ?? (command + ' exited ' + r.status));
  }
  return r.stdout.trim();
}
try {
  const root = invoke('git', ['rev-parse', '--show-toplevel'], process.cwd());
  const git = (...args) => invoke('git', args, root);
  git('ls-files', '--error-unmatch', '--', asset);
  const expected = git('rev-parse', 'HEAD:' + asset);
  if (!existsSync(join(root, asset)) || git('status', '--porcelain=v1', '--', asset)) {
    throw new Error('GENERATED_SOURCE_NOT_CLEAN_BEFORE_BUILD expected=' + expected);
  }
  const r = spawnSync(process.execPath, ['scripts/build-bo-public-views.mjs'], {
    cwd: root, stdio: 'inherit',
  });
  if (r.error || r.status !== 0) throw new Error('CANONICAL_GENERATOR_FAILED');
  if (!existsSync(join(root, asset))) throw new Error('GENERATED_ASSET_MISSING');
  const actual = git('hash-object', asset);
  if (actual !== expected || git('status', '--porcelain=v1', '--', asset)) {
    throw new Error('GENERATED_SOURCE_DRIFT ' + asset + ' expected=' + expected + ' actual=' + actual);
  }
  console.log('BO_GENERATED_SOURCE_REPRODUCIBLE ' + actual);
} catch (error) {
  console.error('BO_GENERATED_SOURCE_HOLD ' + error.message);
  process.exitCode = 1;
}
