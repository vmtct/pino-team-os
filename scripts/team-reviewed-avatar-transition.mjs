// PAP-3180: exact reviewed PAP-3181 Avatar bootstrap transition, Core #2567.
// Workforce GET /context, /timekeeping/current, /duty/leader-handoff and
// /duty/board, ACL, version guard, and migrations are unchanged. The shared
// transport adds an optional waitUntil callback and post-success check-in hook;
// other exact edits are bootstrap lifecycle hooks, scheduled audit and tests.
// Never infer compatibility from a ticket, epoch, or a new receipt alone.
// All old/new blobs and modes must match, even for otherwise excluded paths.
// The caller still checks the actual receipt, full remaining tree, bindings,
// ancestry, CI, release receipt, 100% traffic and exact downstream CAS.
import assert from 'node:assert/strict';

export const avatarSource='b09b506d65e977d3b350ff9cb88bf865c18d3559';
export const avatarTransition=Object.freeze({
  '.pino/contract-epochs.json':['853918b24328e4e7769c30e21decb36ca5bf4f4e','13d7e3ddb5f40671aecafe7fe762f517027516e5'],
  'docs/features/approved/pinoria-wardrobe-loadout.md':['c13eb197abde356eebca86e07de640c8179378cb','82ddc30cae19eb076673ec1b647b8f21798458ad'],
  'src/app/scheduled-maintenance.ts':['5415aebefc6d9d772e98c52fa3add60d37fda1d3','71d1cc2f5af97625ca2dfc44e37360690c4f3c4c'],
  'src/index.ts':['187d8892f28ccd8a3e67a5a463930baeef628d9c','f9a5e211ac97b54158ba2c9bd21d40b93d25c2ea'],
  'src/modules/pinoria/application/pinoria-avatar-bootstrap.ts':[null,'1a2bed3f95a97ccb022e779f2c04d12536b81a4f'],
  'src/modules/pinoria/application/pinoria-avatar-readiness-audit.ts':[null,'5e793bd7442e7d9610f9887a884b694e3ed3ec6e'],
  'src/transport/bo/access-admin-control-plane.ts':['e0b7ba5f10822d075da9aba233e5b4fcbaf7251c','ab4c9dc8a577045b8e6905976613fe2c9e66ca35'],
  'src/transport/bo/bo-transport.ts':['03726b7a1d2e6e84b93c049be7ba5be40bea2dde','d830a3f7398c6d7e677af719045b611b9cfde5f6'],
  'src/transport/bo/learner-lifecycle-transport.ts':['5bb5cb6a9fcac787390cf6d7c95d2015e6765cae','18f8242ef8f1855fad9494c7ccd1bcff1a278723'],
  'src/transport/bo/staff-onboarding-transport.ts':['c15bd9188002fecb809e41cb0adf6fa4874ce929','b24e7122b4c66cba9c73214ebdc4690cf58a3f72'],
  'src/transport/tos/tos-transport.ts':['c24d82ac2b3fa61e11be54cd5ac27c8886b4c7eb','d67d1b69bfe015ad1c16552480a69d95d3535359'],
  'src/transport/workforce/workforce-transport.ts':['655a0f1660f0b687a7e10ee465a3ee0b74f223d3','740563a4b240828e117210451937ef296aae3e3c'],
  'test/pap3181-avatar-bootstrap.test.ts':[null,'fdfadc5f9aadc3da241c2c2a87b8d8924b35e6c8'],
});
const paths=Object.entries(avatarTransition);
const matches=(rows,hash)=>hash===null?rows.length===0:
  rows.length===1&&rows[0].type==='blob'&&rows[0].mode==='100644'&&rows[0].sha===hash;

export function projectReviewedAvatarTransition(source,prior,live) {
  // Any of the newly introduced files or exact new hashes identifies the
  // transition on a descendant. Partial, modified, or mixed transitions fail.
  const present=source===avatarSource||paths.some(([path,[before,after]])=>
    live.some(x=>x.path===path&&(before===null||x.sha===after)));
  if(!present)return live;
  for(const [path,[before,after]] of paths){
    assert(matches(prior.filter(x=>x.path===path),before),'Reviewed Avatar baseline mismatch');
    assert(matches(live.filter(x=>x.path===path),after),'Reviewed Avatar transition mismatch');
  }
  return [...live.filter(x=>!Object.hasOwn(avatarTransition,x.path)),
    ...prior.filter(x=>Object.hasOwn(avatarTransition,x.path))];
}
