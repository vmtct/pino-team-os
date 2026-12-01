import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGuestAttempt,reserveGuestAttempt,indexedGuestHouseJournal,type GuestHouseJournal} from "./reception-guest-journal";
import type {GuestHouseIntent} from "./reception-guest-intent";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const actor=id(1);
const a:GuestHouseIntent={actorId:actor,key:"entry-key",command:{centerId:id(2),personId:id(3),guestId:id(4),action:"CHECK_IN",expectedGuestVersion:1,expectedPersonVersion:2}};
test("strict journal shape, rejects tampering, extra PII and wrong actor",()=>{
 assert.deepEqual(parseGuestAttempt(a,actor),a);
 for(const bad of [{...a,actorId:id(9)},{...a,key:"bad key"},{...a,command:{...a.command,displayName:"Synthetic"}},{...a,command:{...a.command,expectedPersonVersion:0}},{...a,command:{...a.command,action:"CHECK_OUT",expectedVersion:1,expectedVisitId:id(5),verifiedAdultExit:true,reason:"free text"}}])assert.throws(()=>parseGuestAttempt(bad,actor));
 assert.throws(()=>parseGuestAttempt(a,id(9)));
});
test("send cannot start before durable reservation, reload reuses exact key, no other scope",async()=>{
 let stored:GuestHouseIntent|null=null,started=false,release:()=>void=()=>{};
 const gate=new Promise<void>(r=>{release=r;});
 const j:GuestHouseJournal={read:async()=>stored,reserve:async v=>{started=true;await gate;stored=v;},complete:async v=>{assert.deepEqual(v,stored);stored=null;}};
 let finished=false;const pending=reserveGuestAttempt(j,a).then(v=>{finished=true;return v;});
 await Promise.resolve();await Promise.resolve();assert.equal(started,true);assert.equal(finished,false);release();
 assert.deepEqual(await pending,a);
 assert.deepEqual(await reserveGuestAttempt(j,a),a);
 await assert.rejects(reserveGuestAttempt(j,{...a,key:"new-key"}),/ALREADY_PENDING/);
 await assert.rejects(reserveGuestAttempt(j,{...a,command:{...a.command,centerId:id(9)}}),/ALREADY_PENDING/);
 await j.complete(a);assert.equal(stored,null);
});
test("storage unavailable, lost reservation, and concurrent claim fail closed",async()=>{
 const j:GuestHouseJournal={read:async()=>null,reserve:async()=>{},complete:async()=>{}};
 await assert.rejects(reserveGuestAttempt(j,a),/NOT_DURABLE/);
 await assert.rejects(reserveGuestAttempt({...j,reserve:async()=>{throw Error("race");}},a),/race/);
 const blocked=indexedGuestHouseJournal(actor,{open(){throw Error("storage blocked");}} as unknown as IDBFactory);
 await assert.rejects(blocked.read(),/storage blocked/);
 await assert.rejects(blocked.reserve({...a,actorId:id(9)}),/INVALID_GUEST/);
 const src=readFileSync("lib/reception-guest-journal.ts","utf8");
 assert.match(src,/durability:"strict"/);assert.match(src,/t.oncomplete/);assert.match(src,/s.add\(a,actor\)/);assert.match(src,/s.delete\(actor\)/);
});
test("existing shared UI requires journal and verified actor before sending, preserves unresolved attempt",()=>{
 const src=readFileSync("app/components/tos-vnext/ReceptionHouseCheckIn.tsx","utf8");
 assert.match(src,/await reserveGuestAttempt\(guestJournal,current\)/);
 assert.ok(src.indexOf("await reserveGuestAttempt(guestJournal,current)")<src.indexOf("await guestApi.transition(current.command,current.key)"));
 assert.ok(src.indexOf("await guestApi.transition(current.command,current.key)")<src.indexOf("await guestJournal.complete(current)"));
 assert.match(src,/await guestHouse.verifyActor\(\)/);
 assert.match(src,/guestJournalBlocked/);
 assert.doesNotMatch(src,/if\(reason instanceof ReceptionHouseError&&reason.status===409\)\{\s*clearPending/);
});
