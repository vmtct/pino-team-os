/** PAP-1119 S1 + PAP-1253 S2: Founder-only HO Item + SET projection. */
export type Slot="HAIR"|"FACE"|"HEADWEAR"|"OUTFIT"|"BACK"|"AURA_BACK"|"AURA_GROUND"|"PATH_MARK";
export type ItemAsset={key:string;mimeType:"image/png"|"image/webp";byteSize:number;sha256:string};
export type ItemRarity=3|4|5;
export const isItemRarity=(v:unknown):v is ItemRarity=>v===3||v===4||v===5;
export function itemRarityLabel(v:ItemRarity|null|undefined){return isItemRarity(v)?`${v}★`:v===null?"Chưa cấu hình":undefined;}
export function parseItemRarityLabel(v:unknown):ItemRarity|null{if(v===""||v==="Chưa cấu hình")return null;if(v==="3★")return 3;if(v==="4★")return 4;if(v==="5★")return 5;throw Error("Rarity không hợp lệ.");}
export type ItemInput={key:string;displayName:string;type:"WEARABLE"|"ACCESSORY";slot:Slot;asset:ItemAsset;headwearLayers?:{sourceSha256:string;front:ItemAsset;back:ItemAsset}|null;closeEyeAsset?:ItemAsset|null;positionX:number;positionY:number;scale:number;rotationDegrees:number|null;variantOfItemId?:string|null;checkInItem?:boolean;rarity?:ItemRarity|null};
export type SetInput={key:string;displayName:string;type:"SET";starterEligible:boolean;memberItemIds:string[];description?:string|null;variantOfItemId?:string|null};
type Common={id:string;key:string;displayName:string;status:"DRAFT"|"PUBLISHED"|"UNPUBLISHED";revision:number;createdAt:string;updatedAt:string;publishedAt:string|null;unpublishedAt:string|null;variantOfItemId?:string|null};
export type HoItem=Common&ItemInput&{pendingDraft?:ItemInput&{revision:number}};
/** Core GET SET members are immutable ordered, underscored R2/slot projections. */
export type SetMember={id:string;ordinal:number;item_type:"WEARABLE"|"ACCESSORY"|"SET";status:Common["status"];slot:Slot|null;asset_key:string|null;position_x:number;position_y:number;scale:number;rotation_degrees:number|null};
export type SetHistoryEntry={revision:number;action:string;actorUserId:string;requestId:string;createdAt:string};
export type HoSetItem=Common&{type:"SET";slot:null;asset:null;positionX:number;positionY:number;scale:number;rotationDegrees:null;starterEligible?:boolean;members?:SetMember[];description?:string|null;memberCount?:number|null;createdByUserId?:string|null;updatedByUserId?:string|null;history?:SetHistoryEntry[];pendingDraft?:SetInput&{revision:number}};
export type ItemRecord=HoItem|HoSetItem;
export const slots:readonly Slot[]=["HAIR","FACE","HEADWEAR","OUTFIT","BACK","AURA_BACK","AURA_GROUND","PATH_MARK"];
export const slotNames:Record<Slot,string>={HAIR:"Tóc",FACE:"Khuôn mặt",HEADWEAR:"Phụ kiện đầu",OUTFIT:"Trang phục",BACK:"Phụ kiện lưng",AURA_BACK:"Hào quang sau",AURA_GROUND:"Hào quang nền",PATH_MARK:"Dấu ấn Path"};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class ItemApiError extends Error{
 constructor(public readonly status:number,public readonly code:string){
  super(status===409?"Item đã được cập nhật ở phiên khác. Tải lại trước khi lưu.":status===403?"Không có quyền quản lý Item.":status===401?"Phiên đăng nhập hết hiệu lực.":status===404?"Item hoặc liên kết không tồn tại.":"Không thể xử lý Item ("+status+").");
 }
}
export function validateItem(value:unknown):ItemRecord{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Invalid Item projection");
 const i=value as Record<string,unknown>;
 if(!uuid.test(String(i.id))||typeof i.key!=="string"||typeof i.displayName!=="string"||
  !["WEARABLE","ACCESSORY","SET"].includes(String(i.type))||
  !["DRAFT","PUBLISHED","UNPUBLISHED"].includes(String(i.status))||
  !Number.isSafeInteger(i.revision)||Number(i.revision)<1||
  (i.variantOfItemId!==undefined&&i.variantOfItemId!==null&&!uuid.test(String(i.variantOfItemId))))throw Error("Invalid Item projection");
 if(i.type==="SET"){
  if(i.closeEyeAsset!==undefined||(i.pendingDraft&&typeof i.pendingDraft==="object"&&"closeEyeAsset" in i.pendingDraft))throw Error("Close Eye is not a SET field");
  if(i.rarity!==undefined||(i.pendingDraft&&typeof i.pendingDraft==="object"&&"rarity" in i.pendingDraft))throw Error("Rarity is not a SET field");
  if(i.checkInItem!==undefined||(i.pendingDraft&&typeof i.pendingDraft==="object"&&"checkInItem" in i.pendingDraft))throw Error("Check-in Item is not a SET field");
  if(i.slot!==null||i.asset!==null||i.starterEligible!==undefined&&typeof i.starterEligible!=="boolean"||
    i.members!==undefined&&(!Array.isArray(i.members)||i.members.some(m=>!m||typeof m!=="object"||!uuid.test(String((m as SetMember).id)))))throw Error("Invalid SET projection");
  if((i.description!==undefined&&i.description!==null&&typeof i.description!=="string")||
    (i.memberCount!==undefined&&i.memberCount!==null&&(!Number.isSafeInteger(i.memberCount)||Number(i.memberCount)<0||Number(i.memberCount)>8))||
    [i.createdByUserId,i.updatedByUserId].some(v=>v!==undefined&&v!==null&&!uuid.test(String(v)))||
    (i.history!==undefined&&(!Array.isArray(i.history)||i.history.some(h=>!h||!Number.isSafeInteger(h.revision)||h.revision<1||!["CREATED","UPDATED","PUBLISHED","UNPUBLISHED"].includes(h.action)||!uuid.test(h.actorUserId)||typeof h.requestId!=="string"||!Number.isFinite(Date.parse(h.createdAt))))))throw Error("Invalid SET metadata");
  if(i.pendingDraft){const draft=i.pendingDraft as SetInput;if(draft.type!=="SET"||(draft.description!==undefined&&draft.description!==null&&typeof draft.description!=="string")||!Array.isArray(draft.memberItemIds)||draft.memberItemIds.some(k=>!uuid.test(k)))throw Error("Invalid pending SET");}
  return i as unknown as HoSetItem;
 }
 if(i.rarity!==undefined&&i.rarity!==null&&!isItemRarity(i.rarity))throw Error("Invalid Item rarity projection");
 if(i.checkInItem!==undefined&&typeof i.checkInItem!=="boolean")throw Error("Invalid Check-in Item projection");
 if(!slots.includes(i.slot as Slot)||!i.asset||typeof i.asset!=="object"||Array.isArray(i.asset))throw Error("Invalid Item media");
 if(!validCloseEye(i.closeEyeAsset,i.slot))throw Error("Invalid Close Eye media");
 const a=i.asset as ItemAsset;
 if(typeof a.key!=="string"||!["image/png","image/webp"].includes(a.mimeType)||
  !Number.isSafeInteger(a.byteSize)||!Number.isSafeInteger(i.revision)||
  ![i.positionX,i.positionY,i.scale].every(Number.isFinite)||
  (i.rotationDegrees!==null&&!Number.isFinite(i.rotationDegrees)))throw Error("Invalid Item projection");
 if(i.pendingDraft){
  const d=i.pendingDraft as ItemInput&{revision:number};
  if(!validCloseEye(d.closeEyeAsset,d.slot)||(d.rarity!==undefined&&d.rarity!==null&&!isItemRarity(d.rarity))||(d.checkInItem!==undefined&&typeof d.checkInItem!=="boolean")||d.revision!==i.revision||d.type!==i.type||!slots.includes(d.slot)||
   !Number.isFinite(d.positionX)||!Number.isFinite(d.positionY)||d.positionX < -1||d.positionX > 1||
   d.positionY < -1||d.positionY > 1||!Number.isFinite(d.scale)||d.scale<=0||d.scale>10||
   !d.asset||!assetUrl(d.asset,String(i.id),true)||typeof d.key!=="string"||!d.key.trim()||
   (d.rotationDegrees!==null&&!Number.isFinite(d.rotationDegrees)))throw Error("Invalid pending Item revision");
 }
 return i as unknown as HoItem;
}
function validCloseEye(value:unknown,slot:unknown):boolean{
 if(value===undefined||value===null)return true;
 if(slot!=="FACE")return false;
 if(!value||typeof value!=="object")return false;
 const a=value as ItemAsset;
 return /^pinoria\/item\/uploads\/[a-f0-9]{64}\.(?:png|webp)$/.test(a.key)&&["image/png","image/webp"].includes(a.mimeType)&&Number.isSafeInteger(a.byteSize)&&a.byteSize>0&&a.byteSize<=10485760&&/^[a-f0-9]{64}$/.test(a.sha256);
}
export function assetUrl(asset:ItemAsset,itemId:string,draft=false,closeEye=false):string|null{
 // HO's authenticated media boundary, never a public R2 object URL.
 if(!/^pinoria\/item\/uploads\/[a-f0-9]{64}\.(?:png|webp)$/.test(asset.key)||!uuid.test(itemId))return null;
 return "/api/ho/pinoria/items/"+itemId+(closeEye?(draft?"/draft-close-eye-media":"/close-eye-media"):(draft?"/draft-media":"/media"));
}
async function api<T>(path:string,init?:RequestInit):Promise<T>{
 const response=await fetch("/api/ho/pinoria/items"+path,{cache:"no-store",credentials:"same-origin",...init});
 let body:unknown;try{body=await response.json()}catch{throw new ItemApiError(response.status,"INVALID_RESPONSE")}
 if(!response.ok){const record=body as {error?:{code?:string}};throw new ItemApiError(response.status,record.error?.code??"UNKNOWN")}
 if(!body||typeof body!=="object"||!("data" in body))throw Error("Invalid Item API response");
 return (body as {data:T}).data;
}
export async function listItems(signal?:AbortSignal):Promise<ItemRecord[]>{
 const rows=await api<unknown>("",{signal});
 if(!Array.isArray(rows))throw Error("Invalid Item list");signal?.throwIfAborted();return rows.map(validateItem);
}
export async function getItem(id:string,signal?:AbortSignal):Promise<ItemRecord>{
 if(!uuid.test(id))throw Error("Invalid Item ID");return validateItem(await api<unknown>("/"+id,{signal}));
}
export async function getWearableItem(id:string,signal?:AbortSignal):Promise<HoItem>{
 const result=await getItem(id,signal);if(result.type==="SET")throw Error("SET does not have Item Calibration");return result;
}
function requestKey(){return crypto.randomUUID()}
export async function writeItem(path:string,method:"POST"|"PATCH",body:object,signal?:AbortSignal):Promise<ItemRecord>{
 return validateItem(await api<unknown>(path,{method,signal,headers:{"content-type":"application/json","idempotency-key":requestKey()},body:JSON.stringify(body)}));
}
export async function deleteItemDraft(id:string,expectedRevision:number,idempotencyKey:string):Promise<unknown>{
 if(!uuid.test(id)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)throw Error("Invalid Draft revision");
 return api<unknown>("/"+id+"/delete-draft",{method:"POST",headers:{"content-type":"application/json","idempotency-key":idempotencyKey},body:JSON.stringify({expectedRevision})});
}
export async function writeWearableItem(path:string,method:"POST"|"PATCH",body:object):Promise<HoItem>{
 const result=await writeItem(path,method,body);if(result.type==="SET")throw Error("Unexpected SET response");return result;
}
/** PAP-2073: the read-only HO TDD adapter stays untouched; use existing Item domain CAS. */
export function isEditableItemLifecycle(status:unknown):boolean{return status==="DRAFT"||status==="PUBLISHED";}
export async function saveCheckInItem(id:string,expectedRevision:number,value:boolean,signal:AbortSignal):Promise<HoItem>{
 if(typeof value!=="boolean"||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)throw Error("Invalid Check-in Item edit");
 const current=await getWearableItem(id,signal);signal.throwIfAborted();
 if(current.revision!==expectedRevision)throw new ItemApiError(409,"CONFLICT");
 if(!isEditableItemLifecycle(current.status))throw new ItemApiError(409,"CONFLICT");
 const draft=current.pendingDraft??current;
 const effectiveBefore=current.checkInItem===true;
 const result=await writeItem("/"+id,"PATCH",{key:draft.key,displayName:draft.displayName,type:draft.type,slot:draft.slot,asset:draft.asset,positionX:draft.positionX,positionY:draft.positionY,scale:draft.scale,rotationDegrees:draft.rotationDegrees,variantOfItemId:draft.variantOfItemId??null,checkInItem:value,expectedRevision},signal);
 signal.throwIfAborted();
 if(result.type==="SET"||result.id!==id||result.revision!==expectedRevision+1||result.status!==current.status||(result.pendingDraft?result.pendingDraft.checkInItem!==value:result.checkInItem!==value)||(current.status==="PUBLISHED"&&(result.checkInItem===true)!==effectiveBefore))throw Error("Check-in Item update could not be verified");
 return result;
}
/** PAP-2087: preserve current draft and published boundary via existing Item CAS. */
export async function saveItemRarity(id:string,expectedRevision:number,value:ItemRarity|null,signal:AbortSignal):Promise<HoItem>{
 if((value!==null&&!isItemRarity(value))||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)throw Error("Invalid Item rarity edit");
 const current=await getWearableItem(id,signal);signal.throwIfAborted();
 if(current.revision!==expectedRevision)throw new ItemApiError(409,"CONFLICT");
 if(current.rarity===undefined||!isEditableItemLifecycle(current.status))throw Error("Item rarity chưa hỗ trợ chỉnh sửa.");
 const draft=current.pendingDraft??current;
 const result=await writeItem("/"+id,"PATCH",{key:draft.key,displayName:draft.displayName,type:draft.type,slot:draft.slot,asset:draft.asset,positionX:draft.positionX,positionY:draft.positionY,scale:draft.scale,rotationDegrees:draft.rotationDegrees,variantOfItemId:draft.variantOfItemId??null,checkInItem:draft.checkInItem===true,rarity:value,expectedRevision},signal);
 signal.throwIfAborted();
 if(result.type==="SET"||result.id!==id||result.revision!==expectedRevision+1||result.status!==current.status||(result.pendingDraft?result.pendingDraft.rarity!==value:result.rarity!==value)||(current.status==="PUBLISHED"&&(!result.pendingDraft||result.rarity!==current.rarity)))throw Error("Không xác minh được rarity mới. Tải lại Item trước khi thử lại.");
 return result;
}
export async function uploadItem(file:File):Promise<ItemAsset>{
 if(!["image/png","image/webp"].includes(file.type)||!file.size||file.size>10*1024*1024)throw Error("Ảnh phải là PNG hoặc WebP, tối đa 10 MB.");
 const buffer=await file.arrayBuffer();const bytes=new Uint8Array(buffer);let binary="";
 for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
 return api<ItemAsset>("/uploads",{method:"POST",headers:{"content-type":"application/json","idempotency-key":requestKey()},body:JSON.stringify({fileName:file.name,mimeType:file.type,bytesBase64:btoa(binary)})});
}

/** PAP-2934: compare decoded canvases before uploading either paired image. */
export async function validateFacePair(base:File|string,eye:File):Promise<void>{
 async function size(input:File|string){const url=typeof input==="string"?input:URL.createObjectURL(input);try{const image=new Image();image.src=url;await image.decode();if(!image.naturalWidth||!image.naturalHeight)throw Error("Invalid image");return [image.naturalWidth,image.naturalHeight];}finally{if(typeof input!=="string")URL.revokeObjectURL(url);}}
 const [a,b]=await Promise.all([size(base),size(eye)]);if(a[0]!==b[0]||a[1]!==b[1])throw Error("Hai \u1ea3nh ph\u1ea3i c\u00f3 c\u00f9ng k\u00edch th\u01b0\u1edbc.");
}
export async function saveFaceCloseEye(id:string,expectedRevision:number,file:File|null):Promise<HoItem>{
 const current=await getWearableItem(id);if(current.revision!==expectedRevision||!isEditableItemLifecycle(current.status))throw new ItemApiError(409,"CONFLICT");
 const d=current.pendingDraft??current;if(d.slot!=="FACE")throw Error("Close Eye requires FACE");
 const url=assetUrl(d.asset,id,Boolean(current.pendingDraft));if(!url)throw Error("Invalid FACE media");
 if(file)await validateFacePair(url+"?revision="+current.revision,file);
 const closeEyeAsset=file?await uploadItem(file):null;
 const result=await writeWearableItem("/"+id,"PATCH",{key:d.key,displayName:d.displayName,type:d.type,slot:d.slot,asset:d.asset,positionX:d.positionX,positionY:d.positionY,scale:d.scale,rotationDegrees:d.rotationDegrees,variantOfItemId:d.variantOfItemId??null,checkInItem:d.checkInItem===true,...(d.rarity===undefined?{}:{rarity:d.rarity}),closeEyeAsset,expectedRevision});
 const actual=(result.pendingDraft??result).closeEyeAsset;
 if(result.id!==id||result.revision!==expectedRevision+1||result.status!==current.status||(actual?.key??null)!==(closeEyeAsset?.key??null)||(actual?.sha256??null)!==(closeEyeAsset?.sha256??null)||(current.status==="PUBLISHED"&&(!result.pendingDraft||(result.closeEyeAsset?.key??null)!==(current.closeEyeAsset?.key??null))))throw Error("Close Eye revision not verified; reload before retry");
 return result;
}
