/** PAP-2186: read-only, atomic World Avatar frame loading. No auth decisions or
 * unpinned Wardrobe reads. The caller renders only the complete returned frame.
 */
import type {Scope} from "./avatar-world-contract";
export const WORLD_FRAME_STACK=["AURA_GROUND","AURA_BACK","BACK","CHAR_BASE","OUTFIT","HAIR","FACE","HEADWEAR","PATH_MARK"] as const;
type Slot=Exclude<typeof WORLD_FRAME_STACK[number],"CHAR_BASE">;
const SLOTS=WORLD_FRAME_STACK.filter((s):s is Slot=>s!=="CHAR_BASE");
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
type Revision=Readonly<{selfId:string;centerId:string;selfVersion:number;loadoutVersion:number;setVersion:number;setItemId:string|null;membershipRevision:number|null}>;
type Target=Readonly<{kind:"slot";slot:Slot;itemId:string}|{kind:"setMember";index:number;slot:Slot;itemId:string}>;
type Layer=Readonly<{target:Target;displayName:string;positionX:number;positionY:number;scale:number;rotationDegrees:number|null}>;
export type WorldPreviewDescriptor=Readonly<{revision:Revision;fingerprint:string;ready:boolean;layers:readonly Layer[];renderStack:readonly string[]}>;
export type WorldPreviewFrame=Readonly<{descriptor:WorldPreviewDescriptor;media:readonly Readonly<{layer:Layer;blob:Blob}>[]}>;
const fail=():never=>{throw new Error("World Avatar preview unavailable; refresh")};
function exact(raw:unknown,keys:readonly string[]):Record<string,unknown>{
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).sort().join(",")!==[...keys].sort().join(","))return fail();
 return raw as Record<string,unknown>;
}
function id(x:unknown):string{return typeof x==="string"&&UUID.test(x)?x:fail()}
function version(x:unknown,min=0):number{return typeof x==="number"&&Number.isSafeInteger(x)&&x>=min?x:fail()}
function number(x:unknown,min:number,max:number):number{return typeof x==="number"&&Number.isFinite(x)&&x>=min&&x<=max?x:fail()}
function slot(x:unknown):Slot{return typeof x==="string"&&(SLOTS as readonly string[]).includes(x)?x as Slot:fail()}
export function parseWorldPreview(raw:unknown,scope:Scope,expectedLoadoutVersion:number):WorldPreviewDescriptor{
 const x=exact(raw,["revision","fingerprint","ready","layers","renderStack"]),r=exact(x.revision,["selfId","centerId","selfVersion","loadoutVersion","setVersion","setItemId","membershipRevision"]);
 if(id(r.selfId)!==id(scope.selfId)||id(r.centerId)!==id(scope.centerId)||!UUID.test(scope.studentProfileId)||version(r.loadoutVersion)!==version(expectedLoadoutVersion)||typeof x.fingerprint!=="string"||!/^[0-9a-f]{64}$/.test(x.fingerprint)||typeof x.ready!=="boolean")return fail();
 const setItemId=r.setItemId===null?null:id(r.setItemId),membershipRevision=r.membershipRevision===null?null:version(r.membershipRevision,1);
 if((setItemId===null)!==(membershipRevision===null))return fail();
 const revision:Revision=Object.freeze({selfId:scope.selfId,centerId:scope.centerId,selfVersion:version(r.selfVersion,1),loadoutVersion:expectedLoadoutVersion,setVersion:version(r.setVersion),setItemId,membershipRevision});
 if(!Array.isArray(x.renderStack)||x.renderStack.length!==WORLD_FRAME_STACK.length||x.renderStack.some((v,i)=>v!==WORLD_FRAME_STACK[i])||!Array.isArray(x.layers)||x.layers.length>SLOTS.length)return fail();
 const layers:Layer[]=[],seen=new Set<Slot>(),items=new Set<string>(),indices=new Set<number>();
 let previous=-1;
 for(const rawLayer of x.layers){
  const m=exact(rawLayer,["target","displayName","positionX","positionY","scale","rotationDegrees"]);
  if(!m.target||typeof m.target!=="object"||Array.isArray(m.target))return fail();
  const kind=(m.target as Record<string,unknown>).kind;
  const t=exact(m.target,kind==="setMember"?["kind","index","slot","itemId"]:["kind","slot","itemId"]),s=slot(t.slot),itemId=id(t.itemId);
  const position=WORLD_FRAME_STACK.indexOf(s);
  if(position<=previous||seen.has(s)||items.has(itemId)||typeof m.displayName!=="string"||!m.displayName.trim())return fail();
  previous=position;seen.add(s);items.add(itemId);
  let target:Target;
  if(kind==="slot"&&setItemId===null)target={kind,slot:s,itemId};
  else if(kind==="setMember"&&setItemId!==null){const index=version(t.index);if(index>=x.layers.length||indices.has(index))return fail();indices.add(index);target={kind,index,slot:s,itemId};}
  else return fail();
  const scale=number(m.scale,0,10);if(scale===0)return fail();
  layers.push(Object.freeze({target:Object.freeze(target),displayName:m.displayName,positionX:number(m.positionX,-1,1),positionY:number(m.positionY,-1,1),scale,rotationDegrees:m.rotationDegrees===null?null:number(m.rotationDegrees,-360,360)}));
 }
 if(x.ready&&!["HAIR","FACE","OUTFIT"].every(s=>seen.has(s as Slot)))return fail();
 return Object.freeze({revision,fingerprint:x.fingerprint,ready:x.ready,layers:Object.freeze(layers),renderStack:WORLD_FRAME_STACK});
}
const LIMIT=10*1024*1024;
async function validatedMedia(response:Response):Promise<Blob>{
 const mime=response.headers.get("content-type"),len=response.headers.get("content-length");
 if(!response.ok||(mime!=="image/png"&&mime!=="image/webp")||!len||!/^\d+$/.test(len)||Number(len)<1||Number(len)>LIMIT)return fail();
 const blob=await response.blob();if(blob.size!==Number(len)||blob.type!==mime)return fail();
 const b=new Uint8Array(await blob.slice(0,12).arrayBuffer());
 if(mime==="image/png"?![137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v):b.length<12||String.fromCharCode(...b.slice(0,4))!=="RIFF"||String.fromCharCode(...b.slice(8,12))!=="WEBP")return fail();
 return blob;
}
/** Fetch each bounded private layer exactly once and re-read the complete
 * descriptor before publication. No partial return, automatic retry, raw R2
 * URL or object URL; those belong to the atomic rendering lifecycle.
 */
export async function loadWorldPreviewFrame(scope:Scope,expectedLoadoutVersion:number,fetcher:typeof fetch,signal:AbortSignal):Promise<WorldPreviewFrame|null>{
 id(scope.selfId);id(scope.centerId);id(scope.studentProfileId);version(expectedLoadoutVersion);signal.throwIfAborted();
 const path="/api/bo/pinoria/avatars/"+scope.selfId+"/world/preview",query="?centerId="+encodeURIComponent(scope.centerId);
 const init:RequestInit={method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal};
 const read=async()=>{
  const response=await fetcher(path+query,init);
  signal.throwIfAborted();if(!response.ok)return fail();
  const envelope=exact(await response.json(),["data"]);signal.throwIfAborted();
  return parseWorldPreview(envelope.data,scope,expectedLoadoutVersion);
 };
 const descriptor=await read();if(!descriptor.ready)return null;
 const media:Readonly<{layer:Layer;blob:Blob}>[]=[];
 for(const layer of descriptor.layers){
  signal.throwIfAborted();
  const header=JSON.stringify({revision:descriptor.revision,fingerprint:descriptor.fingerprint,target:layer.target});
  const response=await fetcher(path+"/media"+query,{...init,headers:{"x-pino-world-frame":header}});
  signal.throwIfAborted();const blob=await validatedMedia(response);signal.throwIfAborted();
  media.push(Object.freeze({layer,blob}));
 }
 const last=await read();
 if(JSON.stringify(last)!==JSON.stringify(descriptor))return fail();
 signal.throwIfAborted();
 return Object.freeze({descriptor,media:Object.freeze(media)});
}

/** Reattest again after decoding/painting into the private backing, immediately
 * before the canonical renderer commits its complete visible frame. */
export async function reattestWorldPreviewFrame(scope:Scope,expectedLoadoutVersion:number,expected:WorldPreviewDescriptor,fetcher:typeof fetch,signal:AbortSignal):Promise<void>{
 id(scope.selfId);id(scope.centerId);id(scope.studentProfileId);version(expectedLoadoutVersion);signal.throwIfAborted();
 const path="/api/bo/pinoria/avatars/"+scope.selfId+"/world/preview?centerId="+encodeURIComponent(scope.centerId);
 const response=await fetcher(path,{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal});
 signal.throwIfAborted();if(!response.ok)return fail();
 const envelope=exact(await response.json(),["data"]);signal.throwIfAborted();
 const current=parseWorldPreview(envelope.data,scope,expectedLoadoutVersion);
 if(!current.ready||JSON.stringify(current)!==JSON.stringify(expected))return fail();
}
