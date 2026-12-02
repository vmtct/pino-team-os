import test from "node:test";
import assert from "node:assert/strict";
import {createStaffTrainingParentCandidate} from "./tos-staff-training-parent-candidate";
import type {WorkforceContext} from "./workforce-api";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const proof={actorId:id(1),staffMemberId:id(2),centerId:id(3)};
const ctx:WorkforceContext={userId:proof.actorId,staffMemberId:proof.staffMemberId,founderMode:false,email:"qa@example.invalid",centers:[{id:proof.centerId,key:"QA",displayName:"QA",timeZone:"Asia/Ho_Chi_Minh"}],termWeeks:[]};
function fixture(){
 const paths:string[]=[];let context=ctx,center:string|null=proof.centerId,support={active:false,invalid:false},staff={authenticated:true,userId:proof.actorId,staffMemberId:proof.staffMemberId,passwordChangeRequired:false},qualificationStaff=proof.staffMemberId;
 const fetcher=(async(path:string,init?:RequestInit)=>{paths.push(path);assert.equal(init?.cache,"no-store");assert.equal(init?.redirect,"error");
  const data=path==="/api/support-session/status"?support:path==="/api/staff-auth/status"?staff:path==="/api/workforce/context"?context:path==="/api/workforce/training/self"?{qualifications:[{id:id(4),staffMemberId:qualificationStaff,sourceAssignmentId:id(5),qualificationCode:"HIST",status:"ACTIVE",grantedAt:"2026-12-02T00:00:00.000Z",expiresAt:null}]}:{items:[],nextCursor:null};return Response.json({data});}) as typeof fetch;
 return {paths,ports:{selectedCenter:()=>center,fetcher,factory:{} as IDBFactory},support:()=>{support={active:true,invalid:false};},staffDrift:()=>{staff={...staff,userId:id(8)};},centerDrift:()=>{center=id(9);},revokeCenter:()=>{context={...ctx,centers:[]};},foreignQualification:()=>{qualificationStaff=id(7);}};
}
const signal=()=>new AbortController().signal;
test("unadmitted, Founder, wrong staff or Center parent remains unmounted",()=>{
 const f=fixture();assert.equal(createStaffTrainingParentCandidate(null,ctx,f.ports),null);assert.equal(createStaffTrainingParentCandidate(proof,{...ctx,founderMode:true},f.ports),null);assert.equal(createStaffTrainingParentCandidate(proof,{...ctx,staffMemberId:id(8)},f.ports),null);f.centerDrift();assert.equal(createStaffTrainingParentCandidate(proof,ctx,f.ports),null);assert.deepEqual(f.paths,[]);
});
test("fresh direct Staff, no support, Core context and selected Center gate consumer",async()=>{
 const f=fixture(),h=createStaffTrainingParentCandidate(proof,ctx,f.ports)!;await h.reader.catalog(signal());assert.ok(f.paths.includes("/api/support-session/status"));assert.ok(f.paths.includes("/api/staff-auth/status"));assert.ok(f.paths.includes("/api/workforce/context"));assert.ok(f.paths.some(p=>p.startsWith("/api/tos-learning/learning/staff-mission-catalog?")));
 const a=h.nonce(),b=h.nonce();assert.match(a,/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);assert.notEqual(a,b);
});
test("support, identity drift, Center switch and revoked affiliation deny before Training",async()=>{
 for(const change of ["support","staffDrift","centerDrift","revokeCenter"] as const){const f=fixture(),h=createStaffTrainingParentCandidate(proof,ctx,f.ports)!;f[change]();await assert.rejects(h.reader.catalog(signal()));assert.ok(!f.paths.some(p=>p.startsWith("/api/tos-learning/")));}
});
test("historical qualifications keep own-staff scope and exact projection",async()=>{
 const f=fixture(),h=createStaffTrainingParentCandidate(proof,ctx,f.ports)!;assert.equal((await h.qualifications(signal()))[0]?.qualificationCode,"HIST");f.foreignQualification();await assert.rejects(h.qualifications(signal()));
});
