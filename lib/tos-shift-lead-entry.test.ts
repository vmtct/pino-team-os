import assert from "node:assert/strict";
import test from "node:test";
import {resolveShiftLeadEntry,resolveShiftLeadWorkspaceAccess,matchesWorkspaceAccess} from "./tos-shift-lead-entry";
const id=(n:number)=>"01800000-0000-7000-8000-"+String(n).padStart(12,"0");
const date="2026-12-28";
function fixture(off=0){
 const x=(n:number)=>id(n+off);
 const actor={userId:x(1),staffMemberId:x(2),founderMode:false,centers:[{id:x(3)}]};
 const session={id:x(4),staffMemberId:x(2),centerId:x(3),assignmentId:x(5),workDate:date,status:"OPEN"};
 const handoff={eligible:true,ready:false,receipt:null as null|{sessionId:string}};
 let fresh={...session},calls:Array<{path:string;body:unknown}>=[];
 return {actor,session,handoff,calls,centerId:x(3),setFresh:(p:Partial<typeof session>)=>{fresh={...session,...p}},read:async(path:string,body?:unknown)=>{
  calls.push({path,body});switch(path){case "/context":return actor;case "/timekeeping/current":return calls.filter(c=>c.path===path).length===1?session:fresh;case "/duty/leader-handoff":return handoff;default:throw Error("unexpected")}
 }};
}
test("entry parity across two Centers; handoff readiness does not grant entry or quote actions",async()=>{for(const off of [0,20]){const f=fixture(off),p=await resolveShiftLeadEntry(f.read,f.centerId);assert(p);assert.equal(p.centerId,f.centerId);assert.equal(p.handoffReady,false);assert.equal(p.handoffRecorded,false);assert.deepEqual(f.calls[2],{path:"/duty/leader-handoff",body:{centerId:f.centerId,workDate:date,sessionId:id(4+off)}});assert.equal("quotePermission" in p,false)}});
test("cross-center request denied before timekeeping read",async()=>{const f=fixture();assert.equal(await resolveShiftLeadEntry(f.read,id(23)),null);assert.equal(f.calls.length,1)});
test("Founder browsing does not become staff shift lead",async()=>{const f=fixture();f.actor.founderMode=true;assert.equal(await resolveShiftLeadEntry(f.read,f.centerId),null)});
test("no assignment, closed or wrong-center current session denied",async()=>{for(const patch of [{assignmentId:""},{status:"CLOSED"},{centerId:id(23)},{staffMemberId:id(22)}]){const f=fixture();Object.assign(f.session,patch);assert.equal(await resolveShiftLeadEntry(f.read,f.centerId),null)}});
test("leadership not eligible denied regardless of readiness",async()=>{const f=fixture();f.handoff.eligible=false;f.handoff.ready=true;assert.equal(await resolveShiftLeadEntry(f.read,f.centerId),null)});
test("mismatched handoff receipt denied",async()=>{const f=fixture();f.handoff.receipt={sessionId:id(24)};assert.equal(await resolveShiftLeadEntry(f.read,f.centerId),null)});
test("session changed during proof cannot enter",async()=>{for(const patch of [{status:"CLOSED"},{id:id(8)},{assignmentId:id(9)},{workDate:"2026-12-29"}]){const f=fixture();f.setFresh(patch);assert.equal(await resolveShiftLeadEntry(f.read,f.centerId),null)}});
test("incomplete or unavailable Core context denied",async()=>{assert.equal(await resolveShiftLeadEntry(async()=>{throw Error("outage")},id(3)),null);assert.equal(await resolveShiftLeadEntry(async()=>null,id(3)),null);assert.equal(await resolveShiftLeadEntry(async()=>true,"invalid"),null)});

test("workspace role proof has no session dependency and cannot confer operational proof",async()=>{
 const f=fixture(),calls:string[]=[];
 const access=await resolveShiftLeadWorkspaceAccess(async(path,body)=>{calls.push(path);assert.deepEqual(body,{centerId:f.centerId});return {...f.actor,centerId:f.centerId,workDate:date}},f.centerId);
 assert(access);assert.deepEqual(calls,["/duty/station-shift/admission"]);assert(!("sessionId" in access));
 f.session.status="CLOSED";assert.equal(await resolveShiftLeadEntry(f.read,f.centerId),null);
});
test("deny workspace on denied permission, bad grant or wrong Center; active proof must match actor",async()=>{
 const f=fixture(),grant={userId:f.actor.userId,staffMemberId:f.actor.staffMemberId,centerId:f.centerId,workDate:date};
 assert.equal(await resolveShiftLeadWorkspaceAccess(async()=>{throw Error("forbidden")},f.centerId),null);
 for(const patch of [{centerId:id(32)},{staffMemberId:""},{workDate:"today"}])assert.equal(await resolveShiftLeadWorkspaceAccess(async()=>({...grant,...patch}),f.centerId),null);
 const active=await resolveShiftLeadEntry(f.read,f.centerId);assert(active);assert(matchesWorkspaceAccess(grant,active));assert(!matchesWorkspaceAccess({...grant,userId:id(32)},active));
});
