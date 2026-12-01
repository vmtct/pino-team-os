/** PAP-2439: the immutable Core snapshot, not the absence of an image, proves
 * that a CLASS initial submission can legitimately have zero photos. */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const id=(v:unknown):v is string=>typeof v==="string"&&uuid.test(v);
const object=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==="object"&&!Array.isArray(v));
const version=(v:unknown,min:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min;
type Expected=Readonly<{centerId:string;openingReceiptId:string;runningClassId?:string;localDate:string;openedAt:string;roundId:string;version:number}>;
export function hasZeroPhotoChecklistProof(value:unknown,scope:Expected):boolean{
 if(!object(value)||value.kind!=="CHECKLIST"||value.version!==scope.version||!version(value.version,1)||!object(value.original)||!Array.isArray(value.history)||value.history.length!==scope.version)return false;
 const o=value.original,first:unknown=value.history[0];
 if(o.kind!=="CHECKLIST"||o.centerId!==scope.centerId||o.openingReceiptId!==scope.openingReceiptId||o.localDate!==scope.localDate||o.openedAt!==scope.openedAt||o.roundId!==scope.roundId||
    !id(o.runningClassId)||(scope.runningClassId!==undefined&&o.runningClassId!==scope.runningClassId)||!version(o.runningClassVersion,1)||!version(o.assignmentVersion,0)||!Array.isArray(o.items)||(o.assignmentVersion===0&&o.items.length!==0))return false;
 if(!object(first)||first.kind!=="SUBMISSION"||first.eventId!==scope.roundId||first.roundId!==scope.roundId||first.version!==1||first.occurredAt!==scope.openedAt||!id(first.staffId)||first.userId!==null||typeof first.note!=="string"||first.note.length>1000||!Array.isArray(first.items)||first.items.length!==0)return false;
 const seen=new Set<string>();
 for(const item of o.items){
  if(!object(item)||!id(item.itemId)||seen.has(item.itemId)||!version(item.itemVersion,1)||typeof item.label!=="string"||item.label!==item.label.trim()||item.label.length===0||item.label.length>200||item.mode!=="CHECK"||item.checked!==true||item.privateAssetId!==null)return false;
  seen.add(item.itemId);
 }
 return true;
}
