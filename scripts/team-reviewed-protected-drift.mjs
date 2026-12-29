// PAP-3151 / PAP-3165 · Reviewed protected Core change set (2026-12-29).
// From Core ba6d4f00 to 595a5001: Companion node-test + exact additive migrations
// 0254 (Companion V2), 0255 (Sky Garden Station), and 0256 (BO Bản tin news briefings).
// Only these exact before/after Git blob pairs may differ; all other
// protected paths, ancestry, bindings, successful receipt and CI remain required.
import assert from 'node:assert/strict';

const reviewed = Object.freeze({
  'package.json': Object.freeze(['ddd30be63194e52c76fd838ad8d3864adcac990f', '8e2c7e861ed771c65ddfff4499684faa6e6bebdd']),
  'scripts/staging-cd-guard.mjs': Object.freeze(['3ead26c4c66974fe5923970cc4c3ab45a7ddf8d4', '6769d2e17e72814832baa5bafe2fb2cfc7536a21']),
  'scripts/staging-cd-guard.node-test.mjs': Object.freeze(['f513b2ce934c0aeee85bbb914358911b9760b8c0', '2423a03ef38250e72c06f552e56ca3264ca3bd7d']),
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
