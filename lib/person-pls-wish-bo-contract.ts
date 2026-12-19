// PAP-2032: native Person Wish BO data contract only; no network or runtime mount.
type Row=Record<string,unknown>;
type Scope=Readonly<{centerId:string;personId?:string}>;
type Cursor=Readonly<{createdAt:string;eventId:string}>;
const fail=():never=>{throw Error("PERSON_WISH_BO_INVALID_READBACK");};
const obj=(v:unknown):Row=>v&&typeof v==="object"&&!Array.isArray(v)?v as Row:fail();
const id=(v:unknown):string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v)?v:fail();
const integer=(v:unknown,min=0,max=Number.MAX_SAFE_INTEGER):number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max?v:fail();
const signed=(v:unknown)=>integer(v,-Number.MAX_SAFE_INTEGER);
const text=(v:unknown,max:number):string=>typeof v==="string"&&v.trim()&&v.length<=max?v:fail();
const label=(v:unknown):string|null=>v===null?null:typeof v==="string"?v.trim()||null:fail();
const time=(v:unknown):string=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v?v:fail();
const nullableId=(v:unknown)=>v===null?null:id(v);
const rarity=(v:unknown):3|4|5=>v===3||v===4||v===5?v:fail();
const bit=(v:unknown):0|1=>v===0||v===1?v:fail();
export function parsePersonWishBoEvent(raw:unknown,scope:Scope){
 const r=obj(raw),centerId=id(r.centerId),personId=id(r.personId),eventId=id(r.eventId);
 if(Object.hasOwn(r,"learnerId")||Object.hasOwn(r,"visitId")||centerId!==id(scope.centerId)||(scope.personId!==undefined&&personId!==id(scope.personId)))return fail();
 const sourceType=r.sourceType;
 if(sourceType!=="STUDENT_VISIT"&&sourceType!=="TIMEKEEPING_SESSION")return fail();
 const sourceId=id(r.sourceId),count=integer(r.count,1,10),unitCost=integer(r.unitCost,1,1000000),spent=integer(r.spent,1),balanceBefore=integer(r.balanceBefore),balanceAfter=integer(r.balanceAfter);
 if(spent!==count*unitCost||balanceBefore-balanceAfter!==spent)return fail();
 const createdAt=time(r.createdAt),status=r.status,personGender=r.personGender;
 if((status!=="COMMITTED"&&status!=="INVALIDATED")||(personGender!==null&&personGender!=="MALE"&&personGender!=="FEMALE"))return fail();
 const refundEventId=nullableId(r.refundEventId),reversedAt=r.reversedAt===null?null:time(r.reversedAt),reversedBy=nullableId(r.reversedBy),reversalReason=r.reversalReason===null?null:text(r.reversalReason,1000),reversalDelta=r.reversalDelta===null?null:integer(r.reversalDelta,1);
 if(status==="COMMITTED"?[refundEventId,reversedAt,reversedBy,reversalReason,reversalDelta].some(x=>x!==null):(!refundEventId||refundEventId===eventId||!reversedAt||reversedAt<createdAt||!reversedBy||!reversalReason||reversalDelta!==spent))return fail();
 return {eventId,personId,centerId,selfId:id(r.selfId),actorUserId:id(r.actorUserId),sourceType,sourceId,createdAt,count,unitCost,spent,balanceBefore,balanceAfter,policyRevisionId:id(r.policyRevisionId),bannerRevisionId:id(r.bannerRevisionId),familyId:text(r.familyId,160),status,highestRarity:rarity(r.highestRarity),refundEventId,reversedAt,reversedBy,reversalReason,reversalDelta,personName:label(r.personName),personGender,centerName:label(r.centerName),actorName:label(r.actorName),reversedByName:label(r.reversedByName),policyName:label(r.policyName),bannerName:label(r.bannerName)};
}
export type PersonWishBoEvent=ReturnType<typeof parsePersonWishBoEvent>;
export function parsePersonWishBoPage(raw:unknown,scope:Scope,limit:number,before?:Cursor){
 id(scope.centerId);if(scope.personId!==undefined)id(scope.personId);
 integer(limit,1,100);if(!Array.isArray(raw)||raw.length>limit)return fail();
 const rows=raw.map(v=>parsePersonWishBoEvent(v,scope)),seen=new Set<string>();
 let prior=before?{createdAt:time(before.createdAt),eventId:id(before.eventId)}:undefined;
 for(const row of rows){
  if(seen.has(row.eventId)||prior&&(row.createdAt>prior.createdAt||row.createdAt===prior.createdAt&&row.eventId>=prior.eventId))return fail();
  seen.add(row.eventId);prior=row;
 }
 return rows;
}
export function parsePersonWishBoDetail(raw:unknown,scope:Scope,eventId:string){
 const r=obj(raw),event=parsePersonWishBoEvent(r,scope);
 if(event.eventId!==id(eventId)||!Array.isArray(r.outcomes)||r.outcomes.length!==event.count)return fail();
 const grants=new Set<string>(),items=new Set<string>();
 let previous:{after4:number;after5:number;afterFeatured:0|1}|undefined;
 const outcomes=r.outcomes.map((value,i)=>{
  const o=obj(value),ordinal=integer(o.ordinal,1,10),itemId=id(o.item_id),itemRevision=integer(o.item_revision,1),itemRarity=rarity(o.rarity),duplicate=bit(o.duplicate)===1,grantEventId=nullableId(o.grant_event_id),provenance=o.provenance;
  if(ordinal!==i+1||provenance!==(duplicate?null:"WISH_DRAW")||(duplicate?grantEventId!==null:!grantEventId||grants.has(grantEventId)||items.has(itemId)))return fail();
  if(grantEventId){grants.add(grantEventId);items.add(itemId);}
  const before4=integer(o.before4),before5=integer(o.before5,before4),beforeFeatured=bit(o.before_featured),after4=integer(o.after4),after5=integer(o.after5,after4),afterFeatured=bit(o.after_featured);
  if(previous&&(previous.after4!==before4||previous.after5!==before5||previous.afterFeatured!==beforeFeatured))return fail();
  previous={after4,after5,afterFeatured};
  return {ordinal,itemId,itemRevision,rarity:itemRarity,duplicate,grantEventId,provenance:provenance as "WISH_DRAW"|null,itemName:label(o.itemName),before4,before5,beforeFeatured,after4,after5,afterFeatured};
 });
 if(Math.max(...outcomes.map(o=>o.rarity))!==event.highestRarity)return fail();
 return {...event,outcomes};
}
export type PersonWishBoDetail=ReturnType<typeof parsePersonWishBoDetail>;
export function personWishImmutableIdentity(e:PersonWishBoDetail){
 return JSON.stringify([e.eventId,e.personId,e.centerId,e.selfId,e.actorUserId,e.sourceType,e.sourceId,e.createdAt,e.policyRevisionId,e.bannerRevisionId,e.familyId,e.count,e.unitCost,e.spent,e.balanceBefore,e.balanceAfter,e.highestRarity,e.outcomes.map(o=>[o.ordinal,o.itemId,o.itemRevision,o.rarity,o.duplicate,o.grantEventId,o.provenance,o.before4,o.before5,o.beforeFeatured,o.after4,o.after5,o.afterFeatured])]);
}
// Verify an already returned Core response, not an authorization or command sender.
export function confirmPersonWishBoReversal(raw:unknown,original:PersonWishBoDetail,expected:{actorId:string;reason:string}){
 if(original.status!=="COMMITTED")return fail();
 const wrapper=obj(raw),r=obj(wrapper.receipt),reason=text(expected.reason.trim(),1000),actor=id(expected.actorId);
 const detail=parsePersonWishBoDetail(wrapper.readback,{centerId:original.centerId,personId:original.personId},original.eventId);
 const refund=integer(r.refund,1),refundEventId=id(r.refundEventId),balanceBefore=signed(r.balanceBefore),balanceAfter=signed(r.balanceAfter);
 if(id(r.eventId)!==original.eventId||refund!==original.spent||r.reason!==reason||typeof r.replayed!=="boolean"||!Number.isSafeInteger(balanceBefore+refund)||balanceAfter!==balanceBefore+refund||detail.status!=="INVALIDATED"||detail.reversalDelta!==refund||detail.refundEventId!==refundEventId||detail.reversedBy!==actor||detail.reversalReason!==reason||personWishImmutableIdentity(detail)!==personWishImmutableIdentity(original))return fail();
 return {receipt:{eventId:original.eventId,refundEventId,refund,reason,balanceBefore,balanceAfter,replayed:r.replayed},readback:detail};
}
