import test from "node:test";
import assert from "node:assert/strict";
import {createGuestHouseApi,decodeGuestHouseRow,type GuestHouseCommand} from "./reception-guest-house-api";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const centerId=id(1),personId=id(2),guestId=id(3),visitId=id(4),auditEventId=id(5),at="2026-12-01T00:00:00.000Z";
const scope={centerId,personId,guestId};
const row={kind:"ADULT_GUEST",guestProfileId:guestId,personId,centerId,displayName:"Synthetic guest",guestVersion:2,personVersion:3,entryEligible:true,adultEligibility:"CURRENT_VERIFIED",visitState:"ABSENT",openVisit:null,allowedAction:"CHECK_IN",welcome:"UNAVAILABLE"};
const entry={...scope,action:"CHECK_IN",expectedGuestVersion:2,expectedPersonVersion:3} as const;
const exit={...scope,action:"CHECK_OUT",expectedVisitId:visitId,expectedVersion:1,verifiedAdultExit:true,reason:"Verified departure"} as const;
function receipt(cmd:GuestHouseCommand){return {...scope,visitId,auditEventId,action:cmd.action,version:cmd.action==="CHECK_IN"?1:2,occurredAt:at,replayed:false}}
function api(data:unknown,status=200){const calls:{url:string;options:RequestInit|undefined}[]=[];const client=createGuestHouseApi((async(url,options)=>{calls.push({url:String(url),options});return Response.json({data},{status})}) as typeof fetch);return {calls,client}}
test("Guest decode keeps exact scope and historical checkout after correction",()=>{
 assert.deepEqual(decodeGuestHouseRow(row,centerId),row);
 const open={...row,entryEligible:false,adultEligibility:"ENTRY_VERIFIED",visitState:"OPEN",openVisit:{id:visitId,version:1,checkedInAt:at},allowedAction:"CHECK_OUT"};
 assert.deepEqual(decodeGuestHouseRow(open,centerId),open);
 for(const invalid of [{...row,centerId:id(9)},{...row,studentProfileId:id(9)},{...row,personVersion:0},{...row,entryEligible:false},{...row,adultEligibility:"VERIFIED"},{...row,allowedAction:"CHECK_OUT"},{...row,welcome:"AVAILABLE"},{...open,allowedAction:"CHECK_IN"},{...open,openVisit:{...open.openVisit,version:2}}])assert.equal(decodeGuestHouseRow(invalid,centerId),null);
});
test("read validates envelope, all rows, duplicates, and exact scope",async()=>{
 const x=api([row]);assert.deepEqual(await x.client.search(centerId," guest "),[row]);assert.match(x.calls[0]!.url,/\/guests\/search\?/);assert.deepEqual(await x.client.recent(centerId),[row]);
 for(const invalid of [[row,row],[{...row,centerId:id(9)}],null])await assert.rejects(api(invalid).client.recent(centerId));
 await assert.rejects(api([]).client.search(centerId,"x"));
});
test("entry and exit require authoritative matching receipt, preserve key",async()=>{
 const a=api(receipt(entry),201);assert.deepEqual(await a.client.transition(entry,"same-key"),receipt(entry));assert.equal(new Headers(a.calls[0]!.options?.headers).get("idempotency-key"),"same-key");
 assert.deepEqual(JSON.parse(String(a.calls[0]!.options?.body)),{...scope,expectedGuestVersion:2,expectedPersonVersion:3});
 const b=api(receipt(exit));assert.deepEqual(await b.client.transition(exit,"checkout-key"),receipt(exit));
 assert.deepEqual(JSON.parse(String(b.calls[0]!.options?.body)),{...scope,expectedVisitId:visitId,expectedVersion:1,verifiedAdultExit:true,reason:exit.reason});
 for(const invalid of [{...receipt(entry),personId:id(8)},{...receipt(entry),version:2},{...receipt(entry),replayed:undefined},{...receipt(entry),auditEventId:"x"},null])await assert.rejects(api(invalid).client.transition(entry,"same-key"));
 await assert.rejects(api({...receipt(exit),visitId:id(9)}).client.transition(exit,"checkout-key"));
});
test("no malformed confirmation, permission denial or unknown response becomes success",async()=>{
 const x=api(receipt(exit));await assert.rejects(x.client.transition({...exit,verifiedAdultExit:false} as unknown as GuestHouseCommand,"x"));assert.equal(x.calls.length,0);
 await assert.rejects(api(receipt(entry),403).client.transition(entry,"entry-key"));
 await assert.rejects(api(receipt(entry)).client.transition(entry,"bad key"));
});
