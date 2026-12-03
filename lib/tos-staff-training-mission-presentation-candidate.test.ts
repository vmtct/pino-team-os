import test from "node:test";
import assert from "node:assert/strict";
import {renderV4,buttons} from "./test-support/v4-render";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
const at="2026-12-02T00:00:00.000Z";
const m={id:id(1),code:"TRAIN",name:"QA Training",version:1,plsValue:30,reconciliation:"READY",prerequisiteMissionId:null};
const a={id:id(2),missionId:m.id,missionCode:m.code,missionName:m.name,plsValueSnapshot:30,status:"ASSIGNED",version:1,assignedAt:at,updatedAt:at,staffMemberId:id(3),staffDisplayLabel:"QA",cancelWindowOpen:true};
const noop=()=>{};
const props={tab:"progress",onTab:noop,search:"",onSearch:noop,filter:"Tất cả",onFilter:noop,missions:[m],assignments:[],certificates:[],selected:{kind:"mission",id:m.id},onSelect:noop,busy:false,error:"",certError:"",certBusy:false,pending:null,commandReady:true,sending:false,onRetry:noop,onCertRetry:noop,onRegister:noop,onCancel:noop,onReconcile:noop};
const render=(over:Record<string,unknown>={})=>renderV4("TosStaffTrainingCandidate",{...props,...over});
test("canonical two tabs and PLS; no fictitious legacy hour or eligibility",async()=>{
 const html=await render();assert.match(html,/Training Library/);assert.match(html,/Chứng Nhận/);assert.match(html,/30 PLS/);assert.doesNotMatch(html,/Giờ đã làm tối thiểu|Đủ điều kiện/);assert.doesNotMatch(buttons(html,"Đăng ký").at(-1)!,/disabled/);
});
test("server cancellation window, unadmitted host and pending command lock fresh actions",async()=>{
 for(const over of [{assignments:[{...a,cancelWindowOpen:false}]},{assignments:[a],commandReady:false},{assignments:[a],pending:{key:"pending"}}]){
  assert.match(buttons(await render(over),"Hủy đăng ký").at(-1)!,/disabled/);
 }
 const h=await render({pending:{key:"pending"}});assert.match(buttons(h,"Đăng ký").at(-1)!,/disabled/);assert.doesNotMatch(buttons(h,"Đối soát yêu cầu")[0],/disabled/);
});
test("completed assignment is not a certificate and historical reads remain separate",async()=>{
 const html=await render({tab:"certificates",assignments:[{...a,status:"COMPLETED",version:2,cancelWindowOpen:false}],selected:{kind:"assignment",id:a.id}});
 assert.match(html,/Hoàn thành/);assert.match(html,/Chưa có chứng nhận Core hiện hữu/);assert.equal(buttons(html,"Hủy đăng ký").length,0);
 const denied=await render({tab:"certificates",error:"Training unavailable",certError:"F0 unavailable",selected:null});
 assert.match(denied,/Training unavailable/);assert.match(denied,/F0 unavailable/);assert.doesNotMatch(denied,/Chưa có chứng nhận Core hiện hữu/);
});
