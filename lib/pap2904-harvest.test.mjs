import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeScene,paths} from '../app/garden/harvest.mjs';
const v=JSON.parse(readFileSync('app/garden/studio-v2.json','utf8'));
test('S8.1 row order, all plots, matching pots, inventory and no hidden credit',()=>{
 const snapshot=structuredClone(v);
 const s=makeScene(v,[],{},true,false);
 const pots=Object.keys(v.calibrationLab.pots);
 assert.equal(s.entries.length,20);
 assert.deepEqual(s.entries.map(x=>x.pot),Array(4).fill(pots).flat());
 assert.deepEqual(s.entries.map(x=>x.crop.slice(6)),['03','01','07','09','08','23','02','03','01','07','09','08','18','23','02','01','07','09','08','18']);
 assert.ok(s.entries.every(x=>paths[x.k]&&paths[x.pot]&&paths[x.crop]));
 assert.deepEqual(s.inventory,[6,3,4,2,2,1,8,5]);
 assert.deepEqual(s.flights,[]);
 assert.deepEqual(v,snapshot);
});
test('operational slots and posted amounts stay independent of preview',()=>{
 const slot={key:Object.keys(v.calibrationLab.plants)[0],phase:'regrowing',pot:Object.keys(v.calibrationLab.pots)[0]};
 const bag={'crop.B01':9,'crop.B02':4};
 const s=makeScene(v,[slot,slot],bag,false,false,true);
 assert.equal(s.entries.length,2);
 assert.equal(s.flights.length,1);
 assert.equal(s.flights[0].n,9);
 assert.equal(s.inventory.reduce((a,b)=>a+b,0),4);
 assert.equal(bag['crop.B01'],9);
});
