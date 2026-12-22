import assert from "node:assert/strict";
import test from "node:test";
import {baseline,portraitPlacement,parseVisual,bindVisual} from "../app/garden/visual.ts";
import {readFileSync} from "node:fs";
const raw=readFileSync("app/garden/studio-v2.json","utf8");
test("portrait: every expert stands on its own pedestal after sorting",()=>{
 const {lanes,v}=bindVisual(parseVisual(raw));
 for(const [i,l] of lanes.entries()){
  const foot=i%2?1488/1920:1467/1920;
  const {base,expert}=portraitPlacement(v,l,foot);
  assert.equal(expert.x,base.x);
  assert.equal(expert.anchorY,foot);
  assert.ok(Math.abs(expert.y-(base.y-.05*base.width))<1e-8);
 }
 assert.deepEqual(v,baseline.v);
});
test("portrait honors a new offset without altering the frozen reference",()=>{
 const v=parseVisual(raw),l=v.lanes[1];
 const before=portraitPlacement(v,l,.775);
 l.expert.y+=1;
 assert.ok(Math.abs(portraitPlacement(v,l,.775).expert.y-before.expert.y-l.scale)<1e-8);
 assert.deepEqual(baseline.v,JSON.parse(raw));
});
