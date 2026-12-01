import {test} from "node:test";
import assert from "node:assert/strict";
import {createPersonReader,decodePerson,decodePersonPage,decodeUnlinkedCounts,PersonReadError} from "./person-read-client";
const uid=(n:number)=>"019d2170-0000-7000-8000-"+String(n).padStart(12,"0");
const base={id:uid(1),displayName:null,roles:[],avatar:{id:null,status:"SELF_MISSING",selfStatus:null,nickname:null},createdAt:"2026-11-18T12:00:00Z",updatedAt:"2026-11-18T12:00:00Z",createdBy:null,updatedBy:null,version:1};
test("PAP-2180 explicit canonical roles including Parent and nullable display name",()=>{
 const dto=decodePerson({...base,roles:[{kind:"STUDENT",id:uid(2),displayName:"QA Student",status:"ACTIVE"}]});
 assert.equal(dto.displayName,null);assert.equal(dto.roles.length,1);
 const parent=decodePerson({...base,roles:[{kind:"PARENT",id:uid(3),displayName:"QA Parent",status:"ACTIVE"}]});assert.equal(parent.roles[0]?.kind,"PARENT");
 assert.throws(()=>decodePerson({...base,roles:[{kind:"UNKNOWN",id:uid(4),displayName:"Unknown",status:null}]}));
 assert.throws(()=>decodePerson({...base,avatar:{...base.avatar,status:"READY"}}));
 assert.throws(()=>decodePerson({...base,id:"legacy-id"}));
});
test("PAP-2180 strict page cursor, duplicate and diagnostic counts",()=>{
 assert.deepEqual(decodePersonPage({items:[base],nextAfter:base.id}).nextAfter,base.id);
 assert.throws(()=>decodePersonPage({items:[base,base],nextAfter:null}));
 assert.throws(()=>decodePersonPage({items:[base],nextAfter:uid(2)}));
 assert.throws(()=>decodePersonPage({items:[{...base,id:uid(2)},base],nextAfter:null}));
 assert.deepEqual(decodeUnlinkedCounts({students:0,staff:2}),{students:0,staff:2});
 assert.deepEqual(decodeUnlinkedCounts({students:0,staff:2,parents:3}),{students:0,staff:2,parents:3});
 assert.throws(()=>decodeUnlinkedCounts({students:-1,staff:2,parents:0}));
 assert.throws(()=>decodeUnlinkedCounts({students:0,staff:2,parents:-1}));
});
test("PAP-2180 GET only, same origin, no-store, abort propagation and malformed denial",async()=>{
 const calls:{url:string;init?:RequestInit}[]=[];const controller=new AbortController();
 const reader=createPersonReader(async(input,init)=>{calls.push({url:String(input),init});return Response.json({data:{items:[base],nextAfter:null}});});
 await reader.page("QA & Name",null,controller.signal);
 assert.equal(calls[0]?.url,"/api/ho/identity/persons?limit=100&q=QA+%26+Name");
 assert.equal(calls[0]?.init?.method,"GET");assert.equal(calls[0]?.init?.cache,"no-store");assert.equal(calls[0]?.init?.signal,controller.signal);
 await assert.rejects(reader.page("",uid(2)),/Invalid Person/);
 await assert.rejects(createPersonReader(async()=>new Response(null,{status:403})).page(),e=>e instanceof PersonReadError&&e.status===403);
 await assert.rejects(createPersonReader(async()=>Response.json({data:{...base,id:uid(2)}})).detail(base.id),/Invalid Person/);
});
test("PAP-2170 optional exact Person demographics, no inferred dates or unknown fields",()=>{
 const demographics={fullName:"QA Synthetic Person",mobile:"+84900000001",gender:"FEMALE",birthYear:1995,birthMonth:5,birthDay:null,birthPrecision:"YEAR_MONTH"};
 assert.deepEqual(decodePerson({...base,demographics}).demographics,demographics);
 assert.equal(decodePerson(base).demographics,undefined);
 for(const invalid of [{...demographics,mobile:"***"},{...demographics,mobile:"0900000001"},{...demographics,gender:"OTHER"},{...demographics,birthDay:1},{...demographics,birthYear:null},{...demographics,birthYear:2023,birthMonth:2,birthDay:29,birthPrecision:"FULL_DATE"},{...demographics,password:"forbidden"},null])assert.throws(()=>decodePerson({...base,demographics:invalid}));
 assert.equal(decodePerson({...base,demographics:{...demographics,birthYear:2024,birthMonth:2,birthDay:29,birthPrecision:"FULL_DATE"}}).demographics?.birthDay,29);
});
