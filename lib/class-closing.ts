export type ClosingItem={itemId:string;itemVersion:number;label:string;mode:"CHECK"|"CHECK_PHOTO";checked:true;assetId:string|null};
export type ClosingReceipt={openingReceiptId:string;centerId:string;closedBy:string;closedByName:string|null;canReview?:boolean;canCorrect?:boolean;version:number;closedAt:string;status:"PENDING"|"APPROVED"|"REJECTED";reason:string|null;checklist:ClosingItem[];history:{at:string;version:number;kind:"CLOSED"|"RESUBMITTED"|"APPROVED"|"REJECTED";actorName:string|null;reason:string|null}[]};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export function parseClosing(value:unknown,centerId:string,receiptId:string):ClosingReceipt{
 const r=value as ClosingReceipt;
 if(!r||r.centerId!==centerId||r.openingReceiptId!==receiptId||!uuid.test(receiptId)||!uuid.test(r.closedBy)||!Number.isFinite(Date.parse(r.closedAt))||!Number.isSafeInteger(r.version)||r.version<1||
 !Array.isArray(r.history)||r.history.length!==r.version||r.history.some((e,i)=>e.version!==i+1||!Number.isFinite(Date.parse(e.at))||(i===0?e.kind!=="CLOSED":i%2===1?!["APPROVED","REJECTED"].includes(e.kind):e.kind!=="RESUBMITTED"||r.history[i-1]?.kind!=="REJECTED"))||
 (r.version%2===1?"PENDING":r.history.at(-1)?.kind)!==r.status||!Array.isArray(r.checklist)||new Set(r.checklist.map(i=>i.itemId)).size!==r.checklist.length||
 r.checklist.some(i=>!uuid.test(i.itemId)||!i.label||i.checked!==true||(i.mode==="CHECK"?i.assetId!==null:i.mode!=="CHECK_PHOTO"||!uuid.test(i.assetId??""))))throw Error("Chưa xác minh được biên nhận đóng lớp.");
 return r;
}
export const closeLabels={PENDING:"Chờ duyệt",APPROVED:"Đã duyệt",REJECTED:"Từ chối",UNCLOSED:"Chưa đóng",OVERDUE:"Quá giờ chưa đóng",CLOSED:"Đã đóng",RESUBMITTED:"Đã bổ sung ảnh"};
