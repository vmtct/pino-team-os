import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseVisual} from '../app/garden/visual.ts';
const input=readFileSync('app/garden/studio-v2.json','utf8');
test('i3 S8.1 frozen R01 and roundtrip',()=>{
 assert.equal(createHash('sha256').update(input).digest('hex'),'14fd2771e342ff873e02a6dc244b7894f0ba6c77d7634e17727ca1890ca538d4');
 assert.deepEqual(parseVisual(input),JSON.parse(input))
});
test('reject incompatible and untrusted fields',()=>{
 for(const change of [v=>v.harvest.rows=999,v=>v.harvest.columns=0,v=>v.renderer++,v=>v.region='OTHER',v=>v.lanes.pop(),v=>v.lanes[0].scale=0,v=>v.media.base='unknown',v=>v.harvest.title='url(x)',v=>v.title.student='x',v=>delete v.calibrationLab,v=>v.light41.presets['2'].layers.pop()]){
 const v=JSON.parse(input);change(v);assert.throws(()=>parseVisual(JSON.stringify(v)))}
 assert.throws(()=>parseVisual(' '.repeat(102401)+input))
});
import {bindVisual,baseline} from '../app/garden/visual.ts';
test('eight bound plants, five pots, independent TV and shared calibration',()=>{
 const draft=parseVisual(input);
 draft.harvest.dx0+=50;
 const first=Object.values(draft.calibrationLab.plants)[0];
 first.phases.mature.scale=1.25;
 const v=bindVisual(draft);
 assert.equal(v.rows[0].x,baseline.rows[0].x+50);
 assert.equal(v.pots.length,5);
 assert.equal(v.crops.length,8);
 assert.deepEqual(v.lanes,baseline.lanes);
 assert.ok(v.crops.some(p=>p[4].scale===1.25&&p[3].scale===1.125&&p[5].scale===1.25))
});
test('isolated publish, stale writer, invalid update, rollback as a new revision',()=>{
 const revisions=[input];
 function publish(raw,expected){
  assert.equal(expected,revisions.length);
  const canonical=JSON.stringify(parseVisual(raw));
  assert.ok(canonical.length<=65536);
  revisions.push(canonical);
 }
 const read=()=>bindVisual(parseVisual(revisions.at(-1)));
 const draft=parseVisual(input);
 draft.harvest.gardenX-=80;
 draft.harvest.gap-=12;
 assert.deepEqual(read(),baseline);
 publish(JSON.stringify(draft),1);
 assert.equal(read().rows[3].x,baseline.rows[3].x-80);
 assert.equal(read().rows[3].y,baseline.rows[3].y-36);
 assert.throws(()=>publish(input,1));
 assert.throws(()=>publish('{}',2));
 assert.equal(revisions.length,2);
 publish(revisions[0],2);
 assert.deepEqual(read(),baseline);
 assert.equal(revisions.length,3)
});
