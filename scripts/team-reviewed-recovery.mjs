// PAP-3172: narrow Staging recovery after the Founder-approved rollback.
// This review is bound to exact historical input and reviewed Core identities.
// Descendants must prove the same reviewed delta and an unchanged protected tree.
// All other suppliers still use the original strict compatibility proof.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const recovery = Object.freeze({
  anchor: '43bb1ab4-1401-4589-948b-fbefeb8d73cc',
  live: 'dec38a02-ed0d-42cf-8509-85bbd8d1e7af',
  before: 'f1f243ceb163347fadf2bafb7663d1ff010f2281',
  after: '95d2964293e9e6c52b261a0ae3318bb4523f7cd4',
  beforeRun: '52316742657',
  afterRun: '52637014210',
});
// Actual guarded inputs retain the last manually pinned Core version; a prior
// generated configuration is not evidence that those inputs were rotated.
// These are exact historical Staging CD receipts whose three protected blob
// changes to the verified rollback anchor were already reviewed in PAP-3151.
const historicalAnchors = Object.freeze({
  '9e7ad060-e909-444f-9850-e70b72dfc534': Object.freeze({ source:'0c567215e9532920ccc450dc8aff732406217776', run:'52265475000' }),
  '62426e19-4788-4a37-991c-7c166f596481': Object.freeze({ source:'ba6d4f003828c744827e8939dbda16b5fc825be0', run:'52284902277' }),
});
const historicalBefore = Object.freeze({
  'package.json':'ddd30be63194e52c76fd838ad8d3864adcac990f',
  'scripts/staging-cd-guard.mjs':'3ead26c4c66974fe5923970cc4c3ab45a7ddf8d4',
  'scripts/staging-cd-guard.node-test.mjs':'f513b2ce934c0aeee85bbb914358911b9760b8c0',
});
const reviewedPairs = Object.freeze({
  '.github/workflows/candidate-staging-deploy.yml': ['8706e5a9590851b05a7735225569de5d07dc0fa1','86068a8251362aec4dd7631cf723dd2290378373'],
  'package.json': ['8e2c7e861ed771c65ddfff4499684faa6e6bebdd','f344297101acd961e3619de8b41411586942bdf2'],
  'scripts/staging-cd-guard.mjs': ['3f997a3e023505bb0029d45a6f92fceaaa59e383','6769d2e17e72814832baa5bafe2fb2cfc7536a21'],
  'scripts/staging-cd-guard.node-test.mjs': ['e2fe6d174f19303d484b907f093a08c02c21a5a6','2423a03ef38250e72c06f552e56ca3264ca3bd7d'],
  'src/modules/delivery/application/opening-checklist-configuration-store.ts': ['edb52e7b4175f3e9ea6ddffd5bf6307b99654a5d','f14d075a68c9e02ea202a5a5e80b634c1aa2bd18'],
  'src/transport/bo/checklist-configuration-transport.ts': ['08aeaf4b0ce799bebfa4b1358934216d01691589','16a869962469554ee79c1b93dd364014da8b3de1'],
});
function reviewedAnchorKind(anchor, old) {
  if (anchor === recovery.anchor && old.source === recovery.before && old.run === recovery.beforeRun) return 'ROLLBACK_ANCHOR';
  const prior = Object.hasOwn(historicalAnchors, anchor) ? historicalAnchors[anchor] : undefined;
  if (prior && old.source === prior.source && old.run === prior.run) return 'HISTORICAL_ANCHOR';
  return null;
}

export function reviewedRecoveryKind(anchor, live, old, now) {
  if (live !== recovery.live || now.source !== recovery.after || now.run !== recovery.afterRun) return null;
  return reviewedAnchorKind(anchor, old);
}

// The approved immutable source is the bridge, not a mutable "last deployed" pin.
// A different deployment of the SAME source is not a descendant review.
// This only identifies a proof candidate; qualify() must verify ancestry,
// the reviewed cumulative binding delta, both protected trees, and live CI/CD.
export function reviewedRecoveryDescendant(anchor, live, old, now) {
  if (live === recovery.live || now.source === recovery.after) return null;
  const kind = reviewedAnchorKind(anchor, old);
  return kind ? { kind, source: recovery.after } : null;
}

// Only the exact unrelated TV Ads Staging binding addition is allowed;
// every other normalized binding (including secret names/types) must be identical.
export function assertReviewedRecoveryBindings(before, after) {
  const name = 'TV_ADS_PILOT_CENTERS';
  assert(!before.some(b=>b.name===name) && after.length===before.length+1,
    'Reviewed recovery requires exactly one known binding addition');
  const extra=after.find(b=>b.name===name);
  assert(extra?.type==='plain_text' &&
    createHash('sha256').update(JSON.stringify(extra)).digest('hex')===
      '9b30e595fcb65692df88fcb436608ae16251266bb67abb3c198fa91a63c3c0b0',
    'Reviewed recovery binding identity mismatch');
  assert.deepEqual(after.filter(b=>b.name!==name),before,'Unreviewed Core binding drift');
}

export function assertReviewedRecoveryTree(before, after, kind) {
  assert(kind==='ROLLBACK_ANCHOR' || kind==='HISTORICAL_ANCHOR','Unreviewed recovery kind');
  const paths=new Set([...Object.keys(before),...Object.keys(after)]);
  const changed=[...paths].filter(p=>before[p]!==after[p]);
  assert.equal(changed.length,Object.keys(reviewedPairs).length,'Unreviewed Core protected tree drift');
  for (const path of changed) {
    const pair=Object.hasOwn(reviewedPairs,path)?reviewedPairs[path]:undefined;
    const expectedBefore = kind==='HISTORICAL_ANCHOR' && Object.hasOwn(historicalBefore,path) ? historicalBefore[path] : pair?.[0];
    assert(pair && before[path]===expectedBefore && after[path]===pair[1],
      'Reviewed recovery protected blob mismatch');
  }
}
