/** PAP-1598 local-only synthetic data; no production account, token or live network transport. */
export const WORKFORCE_READ_REVIEW_CENTER = "00000000-0000-7000-8000-000000159801";
export const WORKFORCE_READ_REVIEW_FIXTURE = "WORKFORCE-READ-MOCK-001";
const centerId=WORKFORCE_READ_REVIEW_CENTER;
const term={id:"term-mock",displayName:"Term 26D - Mock",code:"26D",centerId,startDate:"2026-12-01",endDate:"2026-12-31"};
const week={id:"week-mock",termId:term.id,code:"W2",ordinal:2,startDate:"2026-12-07",endDate:"2026-12-13"};
const staff=[{id:"staff-mock-1",displayLabel:"Nhân sự mẫu A"},{id:"staff-mock-2",displayLabel:"Nhân sự mẫu B"},{id:"staff-mock-3",displayLabel:"Nhân sự mẫu C"}];
const templates=[{id:"shift-mock-am",displayLabel:"Ca sáng"},{id:"shift-mock-pm",displayLabel:"Ca chiều"}];
const snapshot={
 centerId,termWeekId:week.id,startDate:week.startDate,endDate:week.endDate,staff,templates,
 availability:staff.map((s,i)=>({id:"availability-mock-"+(i+1),staffMemberId:s.id,centerId,termWeekId:week.id,status:i===2?"DRAFT":"SUBMITTED",items:Array.from({length:i+1},()=>({}))})),
 assignments:staff.map((s,i)=>({id:"assignment-mock-"+(i+1),staffMemberId:s.id,centerId,shiftTemplateId:templates[i%2].id,workDate:"2026-12-0"+(7+i),status:"ACTIVE",note:i===0?"Ca mẫu - không ghi dữ liệu thật":null})),
 windows:{availability:{shiftPlanExists:true,state:"OPEN",availabilityRegistrationOpen:true},planning:{state:"OPEN"}},
};
export const workforceReviewFetch: typeof fetch = async (input, init) => {
  if (typeof input !== "string" || (init?.method??"GET")!=="GET" || init?.credentials!=="same-origin" || !input.startsWith("/api/bo/workforce/planning/")) throw Error("MOCK_TRANSPORT_DENIED");
  if(input==="/api/bo/workforce/planning/bootstrap")return Response.json({data:{centers:[{id:centerId,displayName:"Center mẫu"}],terms:[],termWeeks:[]}});
  if(input==="/api/bo/workforce/planning/global-weeks?centerId="+centerId)return Response.json({data:{terms:[term],termWeeks:[week]}});
  if(input==="/api/bo/workforce/planning/weekly?centerId="+centerId+"&termWeekId="+week.id)return Response.json({data:snapshot});
  throw Error("MOCK_TRANSPORT_DENIED");
};
