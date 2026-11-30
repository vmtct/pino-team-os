import test from "node:test";
import assert from "node:assert/strict";
import {planPersonWishRead,decodePersonWishRead} from "./person-pls-wish-bo-read-contract";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const origin="https://bo.staging.pinohouse.art",root="/api/bo/pinoria/person-pls-wish/events",url=origin+root,center=id(1),person=id(2),event=id(3),at="2026-11-30T00:00:00.000Z",q="?centerId="+center;
const plan=(value:string,overrides:Partial<Parameters<typeof planPersonWishRead>[0]>={})=>planPersonWishRead({url:value,method:"GET",environment:"staging",mode:"PERSON",...overrides});
test("native list and detail exactly match Core read grammar",()=>{
 const p=plan(url+q+"&limit=7&personId="+person+"&beforeCreatedAt="+encodeURIComponent(at)+"&beforeEventId="+event);
 assert.deepEqual(p,{kind:"list",scope:{centerId:center,personId:person},request:{method:"GET",path:"pinoria/person-pls-wish/events",resource:{centerId:center},body:{limit:7,personId:person,before:{createdAt:at,eventId:event}}}});
 assert.deepEqual(plan(url+"/"+event+q),{kind:"detail",scope:{centerId:center},eventId:event,request:{method:"GET",path:"pinoria/person-pls-wish/events/"+event,resource:{centerId:center}}});
});
test("rejects legacy, cross-host, unsupported modes and verbs and noncanonical routes",()=>{
 for(const bad of [url.replace("person-pls-wish","pls-wish")+q,url.replace("bo.staging","ho.staging")+q,url.replace("bo.staging","bo")+q,url.replace("https:","http:")+q,url.replace(".art/",".art:443/")+q,url+"/../events"+q,url+"/"+event+"/invalidate"+q,url+"/"+event+"/reward-media/1"+q,url+"/"+event+"/"+q,url+q+"#x"])assert.throws(()=>plan(bad));
 for(const input of [{method:"POST"},{mode:"LEGACY"},{mode:"DRAIN"},{environment:"production"},{hasIdempotencyKey:true}])assert.throws(()=>plan(url+q,input));
});
test("rejects duplicate/legacy keys, wrong cursor and invalid detail scope",()=>{
 for(const bad of [url,url+"?centerId=bad",url+q+"&centerId="+center,url+q+"&learnerId="+person,url+q+"&limit=0",url+q+"&limit=101",url+q+"&limit=01",url+q+"&personId=bad",url+q+"&beforeEventId="+event,url+q+"&beforeEventId="+event+"&beforeCreatedAt=2026-11-30",url+"/"+event+q+"&personId="+person])assert.throws(()=>plan(bad));
});
const row={eventId:event,personId:person,centerId:center,selfId:id(4),actorUserId:id(5),sourceType:"STUDENT_VISIT",sourceId:id(6),createdAt:at,count:1,unitCost:10,spent:10,balanceBefore:20,balanceAfter:10,policyRevisionId:id(7),bannerRevisionId:id(8),familyId:"qa",highestRarity:5,status:"COMMITTED",refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,personName:"QA",personGender:null,centerName:null,actorName:null,reversedByName:null,policyName:null,bannerName:null};
const detail={...row,outcomes:[{ordinal:1,item_id:id(10),item_revision:1,rarity:5,duplicate:0,grant_event_id:id(11),before4:0,before5:0,before_featured:0,after4:0,after5:0,after_featured:0,itemName:null,provenance:"WISH_DRAW"}]};
test("readback uses exact native parser, never translates legacy or failed Core response",()=>{
 const list=plan(url+q+"&personId="+person),d=plan(url+"/"+event+q);
 assert.deepEqual(decodePersonWishRead(list,{status:200,body:{data:[row]}}),[row]);
 const decoded=decodePersonWishRead(d,{status:200,body:{data:detail}});assert.ok(!Array.isArray(decoded)&&decoded.eventId===event);
 for(const status of [401,403,404,409,503])assert.throws(()=>decodePersonWishRead(list,{status,body:{data:[row]}}));
 for(const data of [[{...row,personId:id(99)}],[{...row,centerId:id(99)}],[{...row,learnerId:person}],[row,row],null])assert.throws(()=>decodePersonWishRead(list,{status:200,body:{data}}));
 assert.throws(()=>decodePersonWishRead(d,{status:200,body:{data:{...detail,eventId:id(99)}}}));
});
