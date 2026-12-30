import test from 'node:test';
import assert from 'node:assert/strict';
import {waitCore} from './team-wait-core.mjs';
const head='a'.repeat(40);
const done={head_sha:head,head_branch:'main',event:'workflow_run',id:12,status:'completed',conclusion:'success'};
test('wait for immutable Core without redispatch',async()=>{
 let n=0;
 const run=(probe,h=8)=>waitCore(head,probe,async()=>{},()=>h);
 assert.equal(await run(()=>({head,runs:n++?[done]:[]})),12);
 n=0;
 assert.equal(await run(()=>{n++;return {head,runs:[]}}),null);
 assert.equal(n,7);
 await assert.rejects(run(()=>({head:'other',runs:[done]})));
 await assert.rejects(run(()=>({head,runs:[done,{...done,id:13,conclusion:'failure'}]})));
 await assert.rejects(run(()=>({head,runs:[done]}),10));
});
