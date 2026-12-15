import test from "node:test";
import assert from "node:assert/strict";
import {loadPersonAccountReview,loadPersonAccountReviewDetail,authorizedContact,type ReaderSession,type PickerPerson} from "../app/bo/afterschool-accounts/person-account-m1b-reader";
import {previewCreateAccount,hostedReviewState} from "../app/bo/afterschool-accounts/person-account-m1b-review";
import {PERSON_ACCOUNT_M1B_CENTER as C,type PersonAccountReadRow} from "./bo-person-account-read-contract";
const ACTOR="01912345-6789-7abc-8def-0123456789aa",P="01912345-6789-7abc-8def-0123456789ab",Q="01912345-6789-7abc-8def-0123456789ac",T="2026-12-15T00:00:00.000Z";
const account:PersonAccountReadRow={personId:P,personVersion:1,fullName:"Synthetic Parent",age:30,mobileLastFour:"0000",mobileDisplay:null,roles:["Parent"],account:{status:"ACTIVE",createdAt:T,createdBy:null,updatedAt:T,updatedBy:null,version:1,createdCenterId:C},loginReadiness:{ready:false,mobileVerified:false,credentialReady:false}};
const person:PickerPerson={personId:P,personVersion:1,fullName:"Synthetic Parent",age:30,mobileLastFour:"0000",mobileDisplay:"+84000000000",roles:["Parent"]};
const picker=(p:PickerPerson)=>({...p,displayName:p.fullName,roleEligibility:p.roles.some(x=>x!=="Staff")?"ELIGIBLE_ACTOR_LINK":"STAFF_ONLY",label:"synthetic"});
function fixture({accounts=[account],people=[picker(person),picker({...person,personId:Q,fullName:"Synthetic New Parent"})],pickerStatus=200,scope=C,actorAfter=ACTOR,create=true,view=true}:{
 accounts?:PersonAccountReadRow[];people?:unknown[];pickerStatus?:number;scope?:string;actorAfter?:string;create?:boolean;view?:boolean;
}={}){
 const paths:string[]=[];let checks=0;
 const s={origin:"https://bo.staging.pinohouse.art",scope:{surface:"BO",centerId:C},context:{authorize:(k:string)=>k==="team.bo.access"||k==="identity.person_account.view"&&view||k==="identity.person_account.create"&&create},refresh:async()=>({userId:++checks===1?ACTOR:actorAfter,permissionKeys:[]}),transport:async(input:RequestInfo|URL,init?:RequestInit)=>{
  assert.equal(init?.method,"GET");assert.equal(init?.cache,"no-store");const path=String(input);paths.push(path);const u=new URL(path,"https://bo.staging.pinohouse.art");assert.equal(u.searchParams.get("centerId"),C);
  if(u.pathname.endsWith("/person-accounts/"+P))return Response.json({data:{...accounts[0],scopeCenterId:C}});
  return u.pathname.endsWith("person-options")?Response.json({data:{scopeCenterId:scope,items:people,nextPersonId:null}},{status:pickerStatus}):Response.json({data:{scopeCenterId:C,items:accounts,nextPersonId:null}});
 }} as unknown as ReaderSession;
 return{s,paths};
}
test("read actual persisted accounts and exact separately supplied eligible QA Person; no mutations",async()=>{
 const {s,paths}=fixture();const r=await loadPersonAccountReview(s,ACTOR,Q,new AbortController().signal);
 assert.equal(r.accounts.length,1);assert.equal(r.accounts[0].mobileDisplay,person.mobileDisplay);
 assert.equal(r.candidates.length,1);assert.equal(r.candidates[0].personId,Q);assert.equal(r.canCreate,true);
 assert.equal(paths.length,2);assert.ok(paths.every(p=>!p.includes("/pin")));
});
test("empty canonical account directory stays empty; no inferred fixture or unauthorized create",async()=>{
 const {s}=fixture({accounts:[],create:false});const r=await loadPersonAccountReview(s,ACTOR,Q,new AbortController().signal);
 assert.deepEqual(r.accounts,[]);assert.deepEqual(r.candidates,[]);assert.equal(r.canCreate,false);
 const other=fixture({accounts:[]});assert.deepEqual((await loadPersonAccountReview(other.s,ACTOR,null,new AbortController().signal)).candidates,[]);
});
test("picker denial cannot synthesize a contact or a candidate",async()=>{
 const {s}=fixture({pickerStatus:403});const r=await loadPersonAccountReview(s,ACTOR,Q,new AbortController().signal);
 assert.equal(r.accounts[0].mobileDisplay,null);assert.equal(r.pickerAvailable,false);assert.equal(r.canCreate,false);
});
test("contact join requires exact Person version, current roles and canonical phone suffix",()=>{
 assert.equal(authorizedContact(account,person).mobileDisplay,person.mobileDisplay);
 for(const other of [{...person,personId:Q},{...person,personVersion:2},{...person,roles:["Guest"] as const},{...person,mobileLastFour:"1111"},{...person,fullName:"Other"}])assert.equal(authorizedContact(account,other as PickerPerson).mobileDisplay,null);
});
test("stale actor, wrong scope, missing view, malformed picker and abort fail closed",async()=>{
 for(const f of [fixture({actorAfter:Q}),fixture({scope:Q}),fixture({view:false}),fixture({people:[picker({...person,mobileDisplay:"+84000000001"})]})])await assert.rejects(()=>loadPersonAccountReview(f.s,ACTOR,Q,new AbortController().signal));
 const aborted=new AbortController();aborted.abort();await assert.rejects(()=>loadPersonAccountReview(fixture().s,ACTOR,Q,aborted.signal));
});

test("exact detail is re-read from the canonical endpoint, not inferred from the table",async()=>{
 const {s,paths}=fixture();const a=await loadPersonAccountReviewDetail(s,ACTOR,P,new AbortController().signal);
 assert.equal(a.personId,P);assert.equal(a.mobileDisplay,person.mobileDisplay);
 assert.equal(paths.length,2);assert.ok(paths[0].includes("/person-accounts/"+P+"?"));
 const wrong=fixture({accounts:[{...account,personId:Q}]});
 await assert.rejects(()=>loadPersonAccountReviewDetail(wrong.s,ACTOR,P,new AbortController().signal));
});
test("preview Create is transient ACTIVE, exact separately authorized QA Person, no invented audit or credentials",async()=>{
 const {s,paths}=fixture();const a=await previewCreateAccount(s,ACTOR,Q,{personId:Q,expectedPersonVersion:1},new AbortController().signal);
 assert.equal(a.status,"ACTIVE");assert.equal(a.simulated,true);assert.equal(a.createdAt,null);assert.equal(a.createdBy,null);
 assert.deepEqual(a.loginReadiness,{mobileVerified:false,credentialReady:false,ready:false});
 assert.ok(paths.every(x=>!x.includes("/pin")));assert.equal(paths.length,2);
 for(const [fixtureId,request] of [[null,{personId:Q,expectedPersonVersion:1}],[Q,{personId:P,expectedPersonVersion:1}],[Q,{personId:Q,expectedPersonVersion:2}],[P,{personId:P,expectedPersonVersion:1}]] as const){
  await assert.rejects(()=>previewCreateAccount(fixture().s,ACTOR,fixtureId,request,new AbortController().signal));
 }
 const read=await loadPersonAccountReview(fixture({accounts:[]}).s,ACTOR,Q,new AbortController().signal);
 assert.deepEqual(hostedReviewState(read).accounts,[]);
});
