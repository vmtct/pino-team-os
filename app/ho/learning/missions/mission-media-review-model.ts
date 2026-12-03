// PAP-2532: review-only in-memory model; not a canonical media supplier.
export type ReviewImage=Readonly<{id:string;name:string;src:string}>;
export type ReviewMedia=Readonly<{version:number;hero:ReviewImage|null;support:readonly ReviewImage[]}>;
export const REVIEW_SUPPORT_LIMIT=8; // bounded fixture memory, not Core policy
export const MISSION_ARTWORK_ORIGIN="https://assets.pinohouse.art";
export function parseMissionArtworkUrl(input:string):ReviewImage|null{
 const value=input.trim();
 if(!value||value.length>2048||/[\u0000-\u001f\u007f\\?#]/.test(value)||!value.startsWith(MISSION_ARTWORK_ORIGIN+"/"))return null;
 try{
  const url=new URL(value);
  if(url.origin!==MISSION_ARTWORK_ORIGIN||url.username||url.password||url.search||url.hash||!url.pathname.startsWith("/syllabus/AC/"))return null;
  const parts=value.slice(MISSION_ARTWORK_ORIGIN.length+1).split("/").map(decodeURIComponent);
  if(parts.some(p=>!p||p==="."||p===".."||/[/\\%\u0000-\u001f\u007f]/.test(p)))return null;
  const name=parts.at(-1)!;
  if(!/\.(png|jpe?g|webp)$/i.test(name))return null;
  const src=MISSION_ARTWORK_ORIGIN+"/"+parts.map(encodeURIComponent).join("/");
  return {id:src,name,src};
 }catch{return null;}
}
export function validateReviewMedia(hero:ReviewImage|null,support:readonly ReviewImage[]):string|null{
 const all=hero?[hero,...support]:[...support];
 if(support.length>REVIEW_SUPPORT_LIMIT)return "Mô phỏng tối đa 8 ảnh Support.";
 if(all.some(i=>{const parsed=parseMissionArtworkUrl(i.src);return !parsed||i.id!==parsed.id||i.name!==parsed.name||i.src!==parsed.src;}))return "URL ảnh CDN không hợp lệ.";
 if(new Set(all.map(i=>i.id)).size!==all.length||new Set(all.map(i=>i.src)).size!==all.length)return "Không dùng cùng một ảnh nhiều lần.";
 return null;
}
export function moveSupport(support:readonly ReviewImage[],from:number,to:number){
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=support.length||to>=support.length||from===to)return support;
 const next=[...support];const [item]=next.splice(from,1);next.splice(to,0,item!);return next;
}
export type ReviewMediaTarget="hero"|"add-support"|Readonly<{supportId:string}>;
export type ReviewPropertyResult={status:"saved";value:string|null}|{status:"error"|"conflict"|"denied"};
export function createReviewMediaStore(){
 type HeroDraft=Readonly<{value:string;version:number}>;
 let current:ReviewMedia&{heroDraft:HeroDraft|null}={version:0,hero:null,support:[],heroDraft:null};
 const listeners=new Set<()=>void>();
 const read=():ReviewMedia=>({version:current.version,hero:current.hero?{...current.hero}:null,support:current.support.map(i=>({...i}))});
 const notify=()=>listeners.forEach(listener=>listener());
 return {read,getSnapshot:()=>current,subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};},setHeroDraft(value:string){
  if(current.heroDraft?.value===value)return;
  current={...current,heroDraft:{value,version:current.heroDraft?.version??current.version}};notify();
 },discardHeroDraft(){if(current.heroDraft){current={...current,heroDraft:null};notify();}},save(expected:number,hero:ReviewImage|null,support:readonly ReviewImage[]){
  if(expected!==current.version)return {ok:false as const,message:"Media mẫu đã thay đổi. Đọc lại trước khi lưu."};
  const invalid=validateReviewMedia(hero,support);if(invalid)return {ok:false as const,message:invalid};
  current={version:current.version+1,hero:hero?{...hero}:null,support:support.map(i=>({...i})),heroDraft:current.heroDraft};
  listeners.forEach(listener=>listener());
  return {ok:true as const,media:read()};
 }};
}
export type ReviewMediaStore=ReturnType<typeof createReviewMediaStore>;
// Each inline Save is one versioned, atomic fixture mutation, with no second Hero field.
export async function commitReviewMediaProperty(store:ReviewMediaStore,expected:number,target:ReviewMediaTarget,value:unknown,
 verify:(src:string,signal:AbortSignal)=>Promise<boolean>,eligible:()=>boolean,signal:AbortSignal):Promise<ReviewPropertyResult>{
 if(signal.aborted||!eligible())return {status:"denied"};
 const before=store.read();if(before.version!==expected)return {status:"conflict"};
 if(value!==null&&typeof value!=="string")return {status:"error"};
 const text=typeof value==="string"?value.trim():"",image=text?parseMissionArtworkUrl(text):null;
 if(text&&!image||target!=="hero"&&!image)return {status:"error"};
 const hero=target==="hero"?image:before.hero;
 const support=target==="hero"?before.support:target==="add-support"?[...before.support,image!]:before.support.map(v=>v.id===target.supportId?image!:v);
 if(typeof target==="object"&&!before.support.some(v=>v.id===target.supportId))return {status:"conflict"};
 if(validateReviewMedia(hero,support))return {status:"error"};
 const previous=target==="hero"?before.hero:typeof target==="object"?before.support.find(v=>v.id===target.supportId):null;
 if(image&&image.src!==previous?.src){
  try{if(!await verify(image.src,signal))return {status:"error"};}catch{return {status:"error"};}
 }
 if(signal.aborted||!eligible())return {status:"denied"};
 if(store.read().version!==expected)return {status:"conflict"};
 if(JSON.stringify([hero,support])===JSON.stringify([before.hero,before.support]))return {status:"saved",value:image?.src??null};
 const result=store.save(expected,hero,support);
 return result.ok?{status:"saved",value:image?.src??null}:{status:"conflict"};
}
