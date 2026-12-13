import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {PassThrough} from "node:stream";
import {createElement} from "react";
import {renderToPipeableStream} from "react-dom/server";
import {parseEvidenceDetail,type EvidenceEvent,type OpeningEvidenceRow} from "./bo-opening-evidence-api";

// Node-only SSR: style identifiers are inert; actual React component and data-grid render.
// Browser layout and authenticated private-media read are deliberately not claimed.
const requireForTest=createRequire(import.meta.url);
const priorCss=requireForTest.extensions[".css"];
requireForTest.extensions[".css"]=(module)=>{module.exports={__esModule:true,default:new Proxy({}, {get:(_target,key)=>typeof key==="string"?key:undefined})};};
const loadTab=()=>import("../app/bo/opening-evidence/OpeningEvidenceChecklistTab");

const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const at="2026-11-30T01:30:00.000Z",later="2026-11-30T02:30:00.000Z",correction="2026-11-30T03:30:00.000Z";
const row:OpeningEvidenceRow={subjectType:"CLASS",openingReceiptId:id(1),centerId:id(2),workDate:"2026-11-30",subjectLabel:"Synthetic class",openedAt:at,submittedByLegalFullName:null,status:"PENDING",latestRoundId:id(8),version:3,lastModifiedAt:correction,lastModifiedByLegalFullName:null,canReview:true};
const first:EvidenceEvent={eventId:id(3),roundId:id(3),version:1,kind:"SUBMISSION",occurredAt:at,actorLegalFullName:null,privateAssetId:id(4),privateAssetIds:[id(4),id(5)],verdict:null,reason:null,note:""};
const review:EvidenceEvent={eventId:id(6),roundId:id(3),version:2,kind:"REVIEW",occurredAt:later,actorLegalFullName:null,privateAssetId:null,privateAssetIds:[],verdict:"REJECTED",reason:"Synthetic correction",note:""};
const third:EvidenceEvent={eventId:id(8),roundId:id(8),version:3,kind:"SUBMISSION",occurredAt:correction,actorLegalFullName:null,privateAssetId:id(9),privateAssetIds:[id(9)],verdict:null,reason:null,note:"Synthetic retry"};
const check={itemId:id(10),itemVersion:1,label:"Desk synthetic",mode:"CHECK",checked:true,privateAssetId:null};
const photoA={itemId:id(11),itemVersion:2,label:"Board synthetic",mode:"CHECK_PHOTO",checked:true,privateAssetId:id(4)};
const photoB={itemId:id(12),itemVersion:1,label:"Materials synthetic",mode:"CHECK_PHOTO",checked:true,privateAssetId:id(5)};
const original={kind:"CHECKLIST",centerId:row.centerId,openingReceiptId:row.openingReceiptId,runningClassId:id(13),localDate:row.workDate,openedAt:at,roundId:id(3),runningClassVersion:2,assignmentVersion:1,items:[check,photoA,photoB]};
const event=(e:EvidenceEvent)=>({eventId:e.eventId,roundId:e.roundId,version:e.version,occurredAt:e.occurredAt,kind:e.kind});
const media=(item:typeof photoA,asset:string)=>({itemId:item.itemId,itemVersion:item.itemVersion,privateAssetId:asset});
const firstRound={...event(first),staffId:id(20),userId:null,note:"",items:[media(photoA,id(4)),media(photoB,id(5))]};
const reviewRound={...event(review),staffId:id(21),userId:id(22),verdict:"REJECTED",reason:review.reason};
const correctionRound={...event(third),staffId:id(20),userId:null,note:third.note,items:[media(photoB,id(9))]};
async function render(value:unknown):Promise<string>{
 const {RuntimeOpeningEvidenceChecklistTab}=await loadTab();
 const data=parseEvidenceDetail(value,row.centerId,"CLASS",row.openingReceiptId);
 assert.ok(data.checklist);
 return new Promise((resolve,reject)=>{
  const stream=new PassThrough();const chunks:Buffer[]=[];
  stream.on("data",(chunk:Buffer)=>chunks.push(chunk));
  stream.on("end",()=>resolve(Buffer.concat(chunks).toString("utf8")));
  stream.on("error",reject);
  const output=renderToPipeableStream(createElement(RuntimeOpeningEvidenceChecklistTab,{data,checklist:data.checklist!,formatTime:v=>v}),{
   onAllReady(){output.pipe(stream);},onError(error){reject(error);},onShellError(error){reject(error);}
  });
 });
}
void test("native SSR renders immutable original and correction subset in actual grid",async()=>{
 const html=await render({row:{...row},history:structuredClone([first,review,third]),checklist:{kind:"CHECKLIST",original,version:3,history:[firstRound,reviewRound,correctionRound]}});
 assert.ok(html.indexOf("Desk synthetic")>=0);
 assert.ok(html.indexOf("Desk synthetic")<html.indexOf("Board synthetic"));
 assert.ok(html.indexOf("Board synthetic")<html.indexOf("Materials synthetic"));
 assert.equal((html.match(/Desk synthetic/g)??[]).length,1);
 assert.equal((html.match(/Board synthetic/g)??[]).length,1);
 assert.equal((html.match(/Materials synthetic/g)??[]).length,2);
 assert.match(html,/Bổ sung ảnh/);
 assert.match(html,/Synthetic retry/);
 assert.doesNotMatch(html,/M1 ·|dữ liệu mẫu|data:image|Ảnh setup lịch sử/);
});
void test("native SSR shows CHECK-only or empty without requesting private media",async()=>{
 const r={...row,version:1,latestRoundId:first.roundId,lastModifiedAt:at};
 const e={...first,privateAssetId:null,privateAssetIds:[]};
 for(const items of [[check],[]]){
  const html=await render({row:r,history:[structuredClone(e)],checklist:{kind:"CHECKLIST",version:1,original:{...original,items,assignmentVersion:items.length?1:0},history:[{...firstRound,items:[]}]}});
  assert.match(html,/Checklist đã thực hiện/);
  if(items.length)assert.match(html,/Desk synthetic/);else assert.match(html,/Không có mục checklist/);
  assert.doesNotMatch(html,/Đang tải ảnh…|M1 ·|dữ liệu mẫu|data:image|Ảnh setup lịch sử/);
 }
});
void test.after(()=>{if(priorCss)requireForTest.extensions[".css"]=priorCss;else delete requireForTest.extensions[".css"];});
