import assert from "node:assert/strict";
import test from "node:test";
import graphData from "../app/pinoria-tv/ambient-house-motion-graph.saved.json";
import {reconcileAmbientAgents,stepAmbientAgents,ambientMinimumVisibleSeparation,ambientAgentIsInsideGraph,type AmbientMotionGraph} from "../app/pinoria-tv/ambient-house-motion";
import {eligible,houseKeys,pruneTiles,type HouseLook} from "../app/pinoria-tv/house-gpu";
const graph=graphData as AmbientMotionGraph;
test("50 actors fit the real mesh without an extra lane",()=>{
 const ids=Array.from({length:50},(_,i)=>"demo"+i);
 let actors=reconcileAmbientAgents([],ids,graph);
 assert.equal(actors.length,44);
 for(let i=0;i<60;i++){
  assert.ok(ambientMinimumVisibleSeparation(actors)>=72);
  assert.ok(actors.every(a=>ambientAgentIsInsideGraph(a,graph)));
  actors=stepAmbientAgents(actors,graph,50);
 }
});
test("over-capacity graph stays collision-safe and renders without crashing",()=>{
 const actors=reconcileAmbientAgents([],Array.from({length:100},(_,i)=>"demo"+i),graph);
 assert.ok(actors.length>=40&&actors.length<100);
 assert.ok(ambientMinimumVisibleSeparation(actors)>=72);
});
test("only authorized static or paired blink layers qualify; revision evicts old tiles",()=>{
 const src="data:image/png;base64,AA==";
 const frame={fingerprint:"v1",layers:[{slot:"FACE",src,closeEyeSrc:src}]} as HouseLook["frame"];
 assert.ok(eligible(frame));
 assert.deepEqual(houseKeys([{id:"a",frame}]),[{open:"v1:open",closed:"v1:closed"}]);
 for(const slot of ["AURA_BACK","BACK"])assert.ok(!eligible({fingerprint:"v2",layers:[{slot,src}]} as HouseLook["frame"]));
 assert.ok(!eligible({...frame,layers:[{...frame.layers[0],src:"https://example.org/no"}]}));
 const tile={width:254,height:254} as HTMLCanvasElement;
 const cache=new Map([["v1:open",tile]]);
 pruneTiles(cache,new Set(["v2:open"]));assert.equal(tile.width,0);assert.equal(cache.size,0);
});