// PAP-3182: exact reviewed Staff extra-time strict validation transition, Core #2569.
// Validates extra-time requests against effective assigned work window and
// effective corrected closed attendance, plus 2 updated test fixtures.
// ACL, bindings, migrations, API contracts and shared release tooling are unchanged.
// All old/new blobs and modes must match, even for otherwise excluded paths.
import assert from 'node:assert/strict';

export const extraTimeSource='024e2096e92e377d72650471d471d200f2962fa0';
export const extraTimeTransition=Object.freeze({
  'src/modules/workforce/application/staff-extra-time-service.ts':['1cf3eebf3aa26bcda5a8c7bd3dfacd0872a31d8f','c340a75480fb216b478f1d1fe3937ba8b1faf33e'],
  'test/bo-learner-delivery-control-plane.test.ts':['c9c6c4209adc331970b500f53d7d07dabe416222','9af0877e7a252aaa766b530727abbedc8e018a97'],
  'test/payroll-extra-time-tos.test.ts':['da73f85508a9d3028339af31440abdb8df0bf25a','57ed7b0ec7e6d7b8d58dd8970c6bec34f181d145'],
});
const paths=Object.entries(extraTimeTransition);
const matches=(rows,hash)=>rows.length===1&&rows[0].type==='blob'&&rows[0].mode==='100644'&&rows[0].sha===hash;

export function projectReviewedExtraTimeTransition(source,prior,live) {
  const present=source===extraTimeSource||paths.some(([path,[,after]])=>
    live.some(x=>x.path===path&&x.sha===after));
  if(!present)return live;
  for(const [path,[before,after]] of paths){
    assert(matches(prior.filter(x=>x.path===path),before),'Reviewed Extra-Time baseline mismatch');
    assert(matches(live.filter(x=>x.path===path),after),'Reviewed Extra-Time transition mismatch');
  }
  return [...live.filter(x=>!Object.hasOwn(extraTimeTransition,x.path)),
    ...prior.filter(x=>Object.hasOwn(extraTimeTransition,x.path))];
}
