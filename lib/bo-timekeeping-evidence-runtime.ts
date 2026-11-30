/** PAP-1432: unmounted runtime projection, not an authorization decision. */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function record(v:unknown):Record<string,unknown>{if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Invalid evidence record");return v as Record<string,unknown>;}
function str(v:unknown,max=256):string{if(typeof v!=="string"||!v.trim()||v.length>max)throw Error("Invalid evidence text");return v;}
function id(v:unknown){const s=str(v);if(!uuid.test(s))throw Error("Invalid evidence ID");return s;}
function nullableId(v:unknown){return v===null?null:id(v);}
function timestamp(v:unknown){const s=str(v);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(s)||!Number.isFinite(Date.parse(s)))throw Error("Invalid timestamp");return s;}
function date(v:unknown){const s=str(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)throw Error("Invalid work date");return s;}
function count(v:unknown){if(typeof v!=="number"||!Number.isSafeInteger(v)||v<0)throw Error("Invalid count");return v;}
const states=["BOUND_RECEIPT","MISSING_EVIDENCE","DELETED","RETENTION_EXPIRED","DELETE_PENDING"] as const;
type State=typeof states[number];
const labels:Record<State,string>={BOUND_RECEIPT:"Đã ghi nhận ảnh",MISSING_EVIDENCE:"Thiếu ảnh",DELETED:"Đã xóa ảnh",RETENTION_EXPIRED:"Ảnh hết hạn lưu trữ",DELETE_PENDING:"Đang xóa ảnh"};
function clock(v:unknown){const r=record(v),checkInAt=timestamp(r.checkInAt),checkOutAt=r.checkOutAt===null?null:timestamp(r.checkOutAt);if(checkOutAt!==null&&Date.parse(checkOutAt)<=Date.parse(checkInAt))throw Error("Invalid clock order");return {checkInAt,checkOutAt};}
export function decodeEvidenceList(value:unknown,centerId:string,limit:number){
 id(centerId);if(!Number.isInteger(limit)||limit<1||limit>25)throw Error("Invalid limit");
 const page=record(record(value).data),summary=record(page.summary);
 const total=count(summary.totalSessions),open=count(summary.openSessions),closed=count(summary.closedSessions);
 if(open+closed!==total||!Array.isArray(page.data)||page.data.length>limit||page.data.length>total)throw Error("Invalid evidence page");
 const cursor=page.nextCursor===null?null:str(page.nextCursor,512);
 if(cursor!==null&&!/^[A-Za-z0-9_-]+$/.test(cursor))throw Error("Invalid cursor");
 if(cursor!==null&&page.data.length!==limit)throw Error("Invalid cursor cardinality");
 const seen=new Set<string>();
 const rows=page.data.map((value:unknown)=>{
  const r=record(value),s=record(r.session),staff=record(s.staff),sessionId=id(s.id),staffId=id(staff.id);
  if(s.centerId!==centerId||seen.has(sessionId))throw Error("Invalid evidence scope");seen.add(sessionId);
  const state=r.evidenceReceiptState as State;if(!states.includes(state))throw Error("Invalid evidence state");
  const reason=state==="MISSING_EVIDENCE"?str(r.missingReason,512):null;
  if(state!=="MISSING_EVIDENCE"&&r.missingReason!==null)throw Error("Unexpected missing reason");
  const recorded=clock(s.recorded),effective=clock(s.effective);
  if(s.status!=="OPEN"&&s.status!=="CLOSED"||((s.status==="CLOSED")!==(recorded.checkOutAt!==null))||((s.status==="CLOSED")!==(effective.checkOutAt!==null)))throw Error("Invalid session status");
  const assignment=s.assignment===null?null:record(s.assignment);
  if(assignment!==null&&id(assignment.id)!==s.assignmentId)throw Error("Invalid assignment");
  const shift=assignment?.shift===null||!assignment?null:record(assignment.shift);
  return {id:sessionId,staffId,centerId,workDate:date(s.workDate),name:str(staff.displayLabel),assignment:shift?str(shift.displayLabel):null,checkInAt:effective.checkInAt,checkOutAt:effective.checkOutAt,recorded,effective,state,evidence:labels[state],missingReason:reason,createdAt:timestamp(r.createdAt),createdBy:nullableId(r.createdBy),updatedAt:timestamp(r.updatedAt),updatedBy:nullableId(r.updatedBy),mediaPath:state==="BOUND_RECEIPT"?"/api/bo/workforce/timekeeping/"+sessionId+"/photo/"+staffId+"/media?centerId="+centerId:null};
 });
 return {rows,nextCursor:cursor,total,open,closed};
}
