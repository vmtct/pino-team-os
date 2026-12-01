import {test} from "node:test";
import assert from "node:assert/strict";
import {parseEvidenceDetail,type OpeningEvidenceRow,type EvidenceEvent} from "./bo-opening-evidence-api";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const at="2026-11-30T01:30:00.000Z",later="2026-11-30T02:30:00.000Z",correction="2026-11-30T03:30:00.000Z";
const row:OpeningEvidenceRow={subjectType:"CLASS",openingReceiptId:id(1),centerId:id(2),workDate:"2026-11-30",subjectLabel:"Synthetic class",openedAt:at,submittedByLegalFullName:null,status:"PENDING",latestRoundId:id(8),version:3,lastModifiedAt:correction,lastModifiedByLegalFullName:null,canReview:true};
const first:EvidenceEvent={eventId:id(3),roundId:id(3),version:1,kind:"SUBMISSION",occurredAt:at,actorLegalFullName:null,privateAssetId:id(4),privateAssetIds:[id(4),id(5)],verdict:null,reason:null,note:""};
const review:EvidenceEvent={eventId:id(6),roundId:id(3),version:2,kind:"REVIEW",occurredAt:later,actorLegalFullName:null,privateAssetId:null,privateAssetIds:[],verdict:"REJECTED",reason:"Synthetic correction",note:""};
const third:EvidenceEvent={eventId:id(8),roundId:id(8),version:3,kind:"SUBMISSION",occurredAt:correction,actorLegalFullName:null,privateAssetId:id(9),privateAssetIds:[id(9)],verdict:null,reason:null,note:"Synthetic retry"};
const check={itemId:id(10),itemVersion:1,label:"Desk",mode:"CHECK",checked:true,privateAssetId:null};
const photoA={itemId:id(11),itemVersion:2,label:"Board",mode:"CHECK_PHOTO",checked:true,privateAssetId:id(4)};
const photoB={itemId:id(12),itemVersion:1,label:"Materials",mode:"CHECK_PHOTO",checked:true,privateAssetId:id(5)};
const original={kind:"CHECKLIST",centerId:row.centerId,openingReceiptId:row.openingReceiptId,runningClassId:id(13),localDate:row.workDate,openedAt:at,roundId:id(3),runningClassVersion:2,assignmentVersion:1,items:[check,photoA,photoB]};
const event=(e:EvidenceEvent)=>({eventId:e.eventId,roundId:e.roundId,version:e.version,occurredAt:e.occurredAt,kind:e.kind});
const media=(item:typeof photoA,asset:string)=>({itemId:item.itemId,itemVersion:item.itemVersion,privateAssetId:asset});
const firstRound={...event(first),staffId:id(20),userId:null,note:"",items:[media(photoA,id(4)),media(photoB,id(5))]};
const reviewRound={...event(review),staffId:id(21),userId:id(22),verdict:"REJECTED",reason:review.reason};
const correctionRound={...event(third),staffId:id(20),userId:null,note:third.note,items:[media(photoB,id(9))]};
const snapshot={kind:"CHECKLIST",original,version:3,history:[firstRound,reviewRound,correctionRound]};
const detail=()=>({row:{...row},history:structuredClone([first,review,third]),checklist:structuredClone(snapshot)});
const parse=(data:unknown)=>parseEvidenceDetail(data,row.centerId,"CLASS",row.openingReceiptId);
void test("retains immutable initial item mapping and distinct correction mapping",()=>{
 const result=parse(detail());assert.deepEqual(result.checklist?.original.items,original.items);
 const last=result.checklist?.history[2];assert.equal(last?.kind,"SUBMISSION");assert.deepEqual(last?.kind==="SUBMISSION"?last.items:null,[media(photoB,id(9))]);
 assert.equal(result.checklist?.original.items[2]?.privateAssetId,id(5));
 assert.equal(Object.isFrozen(result.checklist?.original.items),true);
});
void test("omitted or null legacy snapshot does not fabricate Checklist",()=>{
 const d=detail();assert.equal(parse({...d,checklist:null}).checklist,undefined);assert.equal(parse({row:d.row,history:d.history}).checklist,undefined);
});
void test("wrong Center, receipt, date, class, version, or first round rejects",()=>{
 for(const patch of [{centerId:id(31)},{openingReceiptId:id(32)},{localDate:"2026-12-01"},{runningClassId:"bad"},{assignmentVersion:0},{roundId:id(33)}]){
  const d=detail();assert.throws(()=>parse({...d,checklist:{...d.checklist,original:{...original,...patch}}}),/không hợp lệ/);
 }
 const d=detail();assert.throws(()=>parse({...d,checklist:{...d.checklist,version:2}}),/không hợp lệ/);
});
void test("invalid or duplicate original items, unchecked or unbound images reject",()=>{
 for(const items of [[check,check],[check,{...photoA,checked:false},photoB],[check,{...photoA,privateAssetId:null},photoB],[check,photoA,{...photoB,privateAssetId:id(4)}],[{...check,privateAssetId:id(14)},photoA,photoB]]){
  const d=detail();assert.throws(()=>parse({...d,checklist:{...d.checklist,original:{...original,items}}}),/không hợp lệ/);
 }
});
void test("wrong initial media order, correction item/version, or asset mismatch rejects",()=>{
 for(const history of [[{...firstRound,items:[media(photoB,id(4)),media(photoA,id(5))]},reviewRound,correctionRound],[firstRound,reviewRound,{...correctionRound,items:[media(photoA,id(5))]}],[firstRound,reviewRound,{...correctionRound,items:[{...media(photoB,id(9)),itemVersion:2}]}],[firstRound,reviewRound,{...correctionRound,items:[{...media(photoB,id(9)),itemId:check.itemId}]}]]){
  const d=detail();assert.throws(()=>parse({...d,checklist:{...d.checklist,history}}),/không hợp lệ/);
 }
});
void test("history event, version, review reason, actor or verdict mismatch rejects",()=>{
 for(const patch of [{eventId:id(32)},{version:3},{reason:"Different reason"},{staffId:id(20)},{verdict:"APPROVED"},{occurredAt:at}]){
  const d=detail();assert.throws(()=>parse({...d,checklist:{...d.checklist,history:[firstRound,{...reviewRound,...patch},correctionRound]}}),/không hợp lệ/);
 }
});
void test("RECEPTION cannot carry a class Checklist projection",()=>{
 const d=detail();assert.throws(()=>parseEvidenceDetail({...d,row:{...d.row,subjectType:"RECEPTION"}},row.centerId,"RECEPTION",row.openingReceiptId),/không hợp lệ/);
});
void test("CHECK-only and empty snapshots retain zero-photo proof",()=>{
 const r={...row,version:1,latestRoundId:first.roundId,lastModifiedAt:at};
 const e={...first,privateAssetId:null,privateAssetIds:[]};
 for(const items of [[check],[]]){
  const d={row:r,history:[structuredClone(e)],checklist:{...snapshot,version:1,original:{...original,items,assignmentVersion:items.length?1:0},history:[{...firstRound,items:[]}]}};
  assert.deepEqual(parse(d).checklist?.original.items,items);
 }
});
