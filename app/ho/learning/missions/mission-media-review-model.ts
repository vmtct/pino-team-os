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
export function createReviewMediaStore(){
 let current:ReviewMedia={version:0,hero:null,support:[]};
 const read=():ReviewMedia=>({version:current.version,hero:current.hero?{...current.hero}:null,support:current.support.map(i=>({...i}))});
 return {read,save(expected:number,hero:ReviewImage|null,support:readonly ReviewImage[]){
  if(expected!==current.version)return {ok:false as const,message:"Media mẫu đã thay đổi. Đọc lại trước khi lưu."};
  const invalid=validateReviewMedia(hero,support);if(invalid)return {ok:false as const,message:invalid};
  current={version:current.version+1,hero:hero?{...hero}:null,support:support.map(i=>({...i}))};
  return {ok:true as const,media:read()};
 }};
}
export type ReviewMediaStore=ReturnType<typeof createReviewMediaStore>;
