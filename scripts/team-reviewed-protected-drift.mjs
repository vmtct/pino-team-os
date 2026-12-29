// PAP-3151 · Reviewed protected Core change set (2026-12-29).
// From Core ba6d4f00 to f1f243ce: one additional Companion node-test,
// exact additive migration 0254 guard and companion guard tests.
// Only these exact before/after Git blob pairs may differ; all other
// protected paths, ancestry, bindings, successful receipt and CI remain required.
import assert from 'node:assert/strict';

const reviewed = Object.freeze({
  'package.json': Object.freeze(['ddd30be63194e52c76fd838ad8d3864adcac990f', '8e2c7e861ed771c65ddfff4499684faa6e6bebdd']),
  'scripts/staging-cd-guard.mjs': Object.freeze(['3ead26c4c66974fe5923970cc4c3ab45a7ddf8d4', '3f997a3e023505bb0029d45a6f92fceaaa59e383']),
  'scripts/staging-cd-guard.node-test.mjs': Object.freeze(['f513b2ce934c0aeee85bbb914358911b9760b8c0', 'e2fe6d174f19303d484b907f093a08c02c21a5a6']),
});

export function assertReviewedProtectedTree(before, after) {
  const paths = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changed = [...paths].filter(path => before[path] !== after[path]);
  if (!changed.length) return;
  assert.equal(changed.length, Object.keys(reviewed).length, 'Core protected contract/test drift requires explicit review');
  for (const path of changed) {
    const pair = Object.hasOwn(reviewed, path) ? reviewed[path] : undefined;
    assert(pair && before[path] === pair[0] && after[path] === pair[1],
      'Core protected contract/test drift requires explicit review');
  }
}
