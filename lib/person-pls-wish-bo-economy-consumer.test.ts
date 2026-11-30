import test from "node:test";
import assert from "node:assert/strict";
import {parseWishEconomyMode,nativeCatalogReader} from "./person-pls-wish-bo-economy-consumer";
import {parsePersonWishBoDetail} from "./person-pls-wish-bo-contract";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {BoWishEconomyReadOnlyCatalog} from "../app/bo/pinoria-wish/BoWishEconomyReadOnlyCatalog";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0"),center=id(1),event=id(2),person=id(3);
const response=(mode:string,epoch:number,centerId=center)=>({status:200,body:{data:{centerId,mode,epoch}}});
const state=parseWishEconomyMode(response("PERSON",3),center);
const signal=()=>new AbortController().signal;
const at="2026-11-30T00:00:00.000Z";
const row={eventId:event,personId:person,centerId:center,selfId:id(4),actorUserId:id(5),sourceType:"TIMEKEEPING_SESSION",sourceId:id(6),createdAt:at,count:1,unitCost:10,spent:10,balanceBefore:20,balanceAfter:10,policyRevisionId:id(7),bannerRevisionId:id(8),familyId:"qa",highestRarity:5,status:"COMMITTED",refundEventId:null,reversedAt:null,reversedBy:null,reversalReason:null,reversalDelta:null,personName:"QA",personGender:null,centerName:null,actorName:null,reversedByName:null,policyName:null,bannerName:null};
const detail={...row,outcomes:[{ordinal:1,item_id:id(10),item_revision:1,rarity:5,duplicate:0,grant_event_id:id(11),before4:0,before5:0,before_featured:0,after4:0,after5:0,after_featured:0,itemName:null,provenance:"WISH_DRAW"}]};
test("only exact current Core state is accepted",()=>{
 for(const [mode,epoch] of [["ABSENT",0],["LEGACY",1],["DRAIN",2],["PERSON",3]] as const)assert.deepEqual(parseWishEconomyMode(response(mode,epoch),center),{centerId:center,mode,epoch});
 for(const r of [response("PERSON",2),response("PERSON",3,id(99)),response("UNKNOWN",3),{...response("PERSON",3),status:403},{status:200,body:{data:{centerId:center,mode:"PERSON",epoch:3,extra:true}}}])assert.throws(()=>parseWishEconomyMode(r,center));
});
test("native reader verifies same mode and Center before and after, preserving wire detail",async()=>{
 const calls:string[]=[];
 const reader=nativeCatalogReader(state,async(s)=>{assert.equal(s.centerId,center);calls.push("mode");return response("PERSON",3);},async(request)=>{calls.push(request.path);assert.equal(request.resource.centerId,center);return {status:200,body:{data:request.path.endsWith(event)?detail:[row]}};});
 const raw=await reader.loadDetail({centerId:center,eventId:event},signal());
 assert.equal(raw,detail);assert.equal(parsePersonWishBoDetail(raw,{centerId:center},event).outcomes[0]?.itemId,id(10));
 assert.deepEqual(calls,["mode","pinoria/person-pls-wish/events/"+event,"mode"]);
 calls.length=0;assert.deepEqual(await reader.load({centerId:center,limit:50},signal()),[row]);assert.deepEqual(calls,["mode","pinoria/person-pls-wish/events","mode"]);
});
test("mode/epoch drift, foreign scope, aborted read and invalid readback fail closed",async()=>{
 for(const next of [response("DRAIN",2),response("PERSON",4),response("PERSON",3,id(99))]){
  let reads=0,modes=0;
  const reader=nativeCatalogReader(state,async()=>++modes===1?response("PERSON",3):next,async()=>{reads++;return {status:200,body:{data:detail}};});
  await assert.rejects(reader.loadDetail({centerId:center,eventId:event},signal()));assert.equal(reads,1);
 }
 let reads=0;
 const bad=nativeCatalogReader(state,async()=>response("LEGACY",1),async()=>{reads++;return {status:200,body:{data:detail}};});
 await assert.rejects(bad.load({centerId:center,limit:50},signal()));await assert.rejects(bad.load({centerId:id(99),limit:50},signal()));
 const c=new AbortController();c.abort();await assert.rejects(bad.load({centerId:center,limit:50},c.signal));assert.equal(reads,0);
 const foreign=nativeCatalogReader(state,async()=>response("PERSON",3),async()=>({status:200,body:{data:{...detail,centerId:id(99)}}}));
 await assert.rejects(foreign.loadDetail({centerId:center,eventId:event},signal()));
});
test("controlled existing catalog uses explicit provider modes, never legacy during drain or foreign Center",()=>{
 const readMode=async()=>response("PERSON",3),read=async()=>({status:200,body:{data:[]}});
 for(const [mode,epoch] of [["ABSENT",0],["LEGACY",1],["DRAIN",2],["PERSON",3]] as const){
  const s=parseWishEconomyMode(response(mode,epoch),center);
  const html=renderToStaticMarkup(createElement(BoWishEconomyReadOnlyCatalog,{centerId:center,state:s,readMode,read,legacy:createElement("span",null,"LEGACY FIXTURE")}));
  if(mode==="ABSENT"||mode==="LEGACY")assert.match(html,/LEGACY FIXTURE/);
  else{assert.doesNotMatch(html,/LEGACY FIXTURE/);assert.match(html,mode==="DRAIN"?/transition in progress/:/Wish Events/);}
 }
 const html=renderToStaticMarkup(createElement(BoWishEconomyReadOnlyCatalog,{centerId:id(99),state,readMode,read,legacy:"LEGACY FIXTURE"}));assert.match(html,/scope unavailable/);assert.doesNotMatch(html,/LEGACY FIXTURE/);
});
