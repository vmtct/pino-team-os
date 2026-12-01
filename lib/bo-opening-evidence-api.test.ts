import {test} from "node:test";
import assert from "node:assert/strict";
import {parseEvidenceRow,parseEvidenceDetail,openingEvidenceApi,newReviewRequestKey,type OpeningEvidenceRow} from "./bo-opening-evidence-api";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const at="2026-11-14T01:00:00.000Z";
const row:OpeningEvidenceRow={subjectType:"CLASS",openingReceiptId:id(1),centerId:id(2),workDate:"2026-11-14",subjectLabel:"Art",
  openedAt:at,submittedByLegalFullName:null,status:"PENDING",latestRoundId:id(3),version:1,lastModifiedAt:at,lastModifiedByLegalFullName:null,canReview:true};
const detail={row,history:[{eventId:id(3),version:1,kind:"SUBMISSION",roundId:id(3),actorLegalFullName:null,occurredAt:at,privateAssetId:id(4),verdict:null,reason:null}]};
void test("PAP-764 BO read model validates exact Center, typed receipt and latest immutable history",()=>{
  assert.deepEqual(parseEvidenceRow(row,row.centerId),row);
  assert.deepEqual(parseEvidenceDetail(detail,row.centerId,row.subjectType,row.openingReceiptId),detail);
  assert.throws(()=>parseEvidenceRow(row,id(9)),/không hợp lệ/);
  assert.throws(()=>parseEvidenceRow({...row,status:"APPROVED"},row.centerId),/không hợp lệ/);
  assert.throws(()=>parseEvidenceDetail(detail,row.centerId,"RECEPTION",row.openingReceiptId),/phạm vi/);
  assert.throws(()=>parseEvidenceDetail({...detail,history:[]},row.centerId,row.subjectType,row.openingReceiptId),/phạm vi/);
  assert.throws(()=>parseEvidenceDetail({...detail,row:{...row,version:2},history:[...detail.history,{...detail.history[0],version:2}]},row.centerId,row.subjectType,row.openingReceiptId),/khớp|hợp lệ/);
});
void test("PAP-764 list and review use scoped Core payload, never optimistic or fabricated success",async t=>{
  const responses=[new Response(JSON.stringify({data:{rows:[row],total:1}})),
    new Response(JSON.stringify({data:{outcome:"CREATED",event:{version:2,round_id:row.latestRoundId,verdict:"APPROVED"}}})),
    new Response("{}",{status:409})];
  const calls:Array<{url:string;init?:RequestInit}>=[];
  t.mock.method(globalThis,"fetch",(url:string,init?:RequestInit)=>{
    calls.push({url,...(init?{init}:{})});return Promise.resolve(responses.shift()!);
  });
  assert.equal((await openingEvidenceApi.list({centerId:row.centerId,status:"PENDING",offset:0,limit:25})).rows.length,1);
  const key=newReviewRequestKey();
  assert.match(key,/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  await openingEvidenceApi.review(row,"APPROVED","",key);
  assert.deepEqual(JSON.parse(String(calls[1]?.init?.body)),{centerId:row.centerId,expectedVersion:1,roundId:row.latestRoundId,verdict:"APPROVED",reason:"",requestKey:key});
  await assert.rejects(openingEvidenceApi.review(row,"REJECTED","bad",key),/đủ điều kiện/);
  await assert.rejects(openingEvidenceApi.review(row,"REJECTED","Ảnh không đủ sáng",key),/đã thay đổi/);
  assert.equal(calls.length,3);
});

void test("PAP-764 preserves all private attachments and note in a single round",()=>{
 const multi={row,history:[{...detail.history[0],privateAssetIds:[id(4),id(5)],note:"Bổ sung ảnh quầy"}]};
 const p=parseEvidenceDetail(multi,row.centerId,row.subjectType,row.openingReceiptId);
 assert.deepEqual(p.history[0]?.privateAssetIds,[id(4),id(5)]);
 assert.equal(p.history[0]?.note,"Bổ sung ảnh quầy");
 assert.throws(()=>parseEvidenceDetail({...multi,history:[{...multi.history[0],privateAssetIds:[id(4),id(4)]}]},row.centerId,row.subjectType,row.openingReceiptId),/không hợp lệ/);
});

void test("PAP-764 date filter is inclusive, bounded, and rejects mismatched Core rows",async t=>{
 const calls:string[]=[];
 t.mock.method(globalThis,"fetch",(url:string)=>{calls.push(url);return Promise.resolve(new Response(JSON.stringify({data:{rows:[row],total:1}})));});
 const base={centerId:row.centerId,offset:0,limit:25};
 assert.equal((await openingEvidenceApi.list({...base,startDate:row.workDate,endDate:row.workDate})).total,1);
 assert.match(calls[0]!,/startDate=2026-11-14/);assert.match(calls[0]!,/endDate=2026-11-14/);
 await assert.rejects(openingEvidenceApi.list({...base,startDate:"2026-11-15"}),/không đúng bộ lọc/);
 await assert.rejects(openingEvidenceApi.list({...base,startDate:"2026-02-30"}),/Khoảng ngày không hợp lệ/);
 await assert.rejects(openingEvidenceApi.list({...base,startDate:"2026-11-15",endDate:"2026-11-14"}),/Khoảng ngày không hợp lệ/);
 assert.equal(calls.length,2);
});

void test("PAP-2439 BO zero-photo initial submission requires exact immutable CHECK-only proof",()=>{
 const first={...detail.history[0],privateAssetId:null,privateAssetIds:[]};
 const item={itemId:id(80),itemVersion:1,label:"Desk",mode:"CHECK",checked:true,privateAssetId:null};
 const original={kind:"CHECKLIST",openingReceiptId:row.openingReceiptId,centerId:row.centerId,runningClassId:id(81),localDate:row.workDate,openedAt:at,roundId:first.roundId,runningClassVersion:1,assignmentVersion:1,items:[item]};
 const checklist={kind:"CHECKLIST",original,version:1,history:[{eventId:first.eventId,roundId:first.roundId,version:1,kind:"SUBMISSION",occurredAt:at,staffId:id(82),userId:null,note:"",items:[]}]};
 const value={row,history:[first],checklist};
 assert.deepEqual(parseEvidenceDetail(value,row.centerId,"CLASS",row.openingReceiptId).history[0]?.privateAssetIds,[]);
 assert.equal(parseEvidenceDetail(value,row.centerId,"CLASS",row.openingReceiptId).row.canReview,true);
 assert.deepEqual(parseEvidenceDetail({...value,checklist:{...checklist,original:{...original,assignmentVersion:0,items:[]}}},row.centerId,"CLASS",row.openingReceiptId).history[0]?.privateAssetIds,[]);
 for(const bad of [null,{...checklist,version:2},{...checklist,original:{...original,centerId:id(90)}},{...checklist,original:{...original,roundId:id(90)}},{...checklist,original:{...original,items:[{...item,mode:"CHECK_PHOTO"}]}},{...checklist,original:{...original,items:[{...item,checked:false}]}},{...checklist,original:{...original,items:[item,item]}},{...checklist,history:[{...checklist.history[0],items:[{privateAssetId:id(92)}]}]}]){
  assert.throws(()=>parseEvidenceDetail({...value,checklist:bad},row.centerId,"CLASS",row.openingReceiptId),/không hợp lệ/);
 }
 assert.throws(()=>parseEvidenceDetail({...value,row:{...row,subjectType:"RECEPTION"}},row.centerId,"RECEPTION",row.openingReceiptId),/không hợp lệ/);
 const second={...first,eventId:id(91),roundId:id(91),version:2};
 assert.throws(()=>parseEvidenceDetail({...value,row:{...row,version:2,latestRoundId:second.roundId},history:[first,second],checklist:{...checklist,version:2,history:[...checklist.history,second]}},row.centerId,"CLASS",row.openingReceiptId),/không hợp lệ/);
});
