import test from "node:test";
import assert from "node:assert/strict";
import {TosAuditQueue} from "./tos-action-audit-queue";
import type {TosActionIntent} from "./tos-action-intent";
const scope={actorId:"actor-a",centerId:"center-a"};
const event=(n:number):TosActionIntent=>({id:"00000000-0000-4000-8000-"+String(n).padStart(12,"0"),action:"STAFF_CHECK_IN",outcome:"PENDING",at:"2026-12-28T00:00:00.000Z"});
function storage(){const map=new Map<string,string>();return {get length(){return map.size},key:(i:number)=>[...map.keys()][i]??null,getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v)},removeItem:(k:string)=>{map.delete(k)}}}
test("batch is bounded, exact acknowledgements remove only delivered events",async()=>{
 const calls:number[]=[];const q=new TosAuditQueue(scope,storage(),async(s,events)=>{assert.deepEqual(s,scope);calls.push(events.length);return events.map(e=>e.id)});
 for(let n=1;n<=29;n++)assert.ok(q.record(event(n)));
 await q.flush();assert.equal(q.pending,4);await q.flush();assert.equal(q.pending,0);assert.deepEqual(calls,[25,4]);
});
test("offline failure and partial ack retain exact IDs with bounded retry",async()=>{
 let now=0,calls=0;
 const q=new TosAuditQueue(scope,storage(),async(_,events)=>{calls++;if(calls===1)throw Error("offline");if(calls===2)return [];return events.map(e=>e.id)},()=>now);
 q.record(event(1));await q.flush();assert.equal(q.pending,1);await q.flush();assert.equal(calls,1);now=1000;await q.flush();assert.equal(q.pending,1);now=3000;await q.flush();assert.equal(q.pending,0);
});
test("closed tab restores same actor and Center without replay across changed scope",async()=>{
 const s=storage();const q=new TosAuditQueue(scope,s,async()=>[]);q.record(event(1));q.stop();
 const changed=new TosAuditQueue({...scope,actorId:"actor-b"},s,async()=>{throw Error("must not send")});assert.equal(changed.pending,0);
 const otherCenter=new TosAuditQueue({...scope,centerId:"center-b"},s,async()=>{throw Error("must not send")});assert.equal(otherCenter.pending,0);
 const same=new TosAuditQueue(scope,s,async(_,events)=>events.map(e=>e.id));assert.equal(same.pending,1);await same.flush();assert.equal(same.pending,0);
});
test("late ack from stopped instance cannot overwrite newly persisted records",async()=>{
 const s=storage();let acknowledge:(ids:string[])=>void=()=>{};
 const q=new TosAuditQueue(scope,s,()=>new Promise(resolve=>{acknowledge=resolve}));q.record(event(1));const pending=q.flush();q.stop();
 const next=new TosAuditQueue(scope,s,async(_,e)=>e.map(x=>x.id));next.record(event(2));acknowledge([event(1).id]);await pending;
 const restored=new TosAuditQueue(scope,s,async(_,e)=>e.map(x=>x.id));assert.equal(restored.pending,2);
});
test("capacity is explicit, rejects payload fields and does not evict existing observations",()=>{
 const q=new TosAuditQueue(scope,storage(),async()=>[]);for(let i=1;i<=500;i++)assert.ok(q.record(event(i)));
 assert.equal(q.record(event(501)),false);assert.equal(q.pending,500);assert.ok(q.record(event(1)));assert.equal(q.record({...event(2),message:"PII"} as TosActionIntent),false);
});

test("cross-tab delivery does not overwrite observations added while another tab is in flight",async()=>{
 const s=storage();let acknowledge:(ids:string[])=>void=()=>{};
 const a=new TosAuditQueue(scope,s,()=>new Promise(resolve=>{acknowledge=resolve}));a.record(event(1));const inFlight=a.flush();
 const b=new TosAuditQueue(scope,s,async(_,e)=>e.map(x=>x.id));b.record(event(2));acknowledge([event(1).id]);await inFlight;
 const restored=new TosAuditQueue(scope,s,async(_,e)=>e.map(x=>x.id));assert.equal(restored.pending,1);
 await restored.flush();assert.equal(s.length,0);
});
test("storage failure reports no durable queue but retains memory for immediate delivery",async()=>{
 const q=new TosAuditQueue(scope,null,async(_,e)=>e.map(x=>x.id));assert.equal(q.record(event(1)),false);assert.equal(q.pending,1);
 await q.flush();assert.equal(q.pending,0);
});