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
export type ReviewDraft=Readonly<{version:number;heroUrl:string;support:readonly ReviewImage[];heroVerification:"empty"|"invalid"|"pending"|"ready"|"broken";message:string}>;
export function createReviewMediaStore(){
 let current:ReviewMedia={version:0,hero:null,support:[]};
 let draft:ReviewDraft={version:0,heroUrl:"",support:[],heroVerification:"empty",message:""};
 const listeners=new Set<()=>void>();
 const read=():ReviewMedia=>({version:current.version,hero:current.hero?{...current.hero}:null,support:current.support.map(i=>({...i}))});
 const publish=(next:ReviewDraft)=>{draft=next;listeners.forEach(listener=>listener());};
 const fromSaved=(message=""):ReviewDraft=>({version:current.version,heroUrl:current.hero?.src??"",support:current.support,heroVerification:current.hero?"ready":"empty",message});
 const save=(expected:number,hero:ReviewImage|null,support:readonly ReviewImage[])=>{
  if(expected!==current.version)return {ok:false as const,message:"Media mẫu đã thay đổi. Đọc lại trước khi lưu."};
  const invalid=validateReviewMedia(hero,support);if(invalid)return {ok:false as const,message:invalid};
  current={version:current.version+1,hero:hero?{...hero}:null,support:support.map(i=>({...i}))};
  publish(fromSaved("Đã lưu Media mẫu. Không ghi vào Core hoặc R2."));
  return {ok:true as const,media:read()};
 };
 const getDraft=()=>draft;
 const getDraftError=()=>{
  const hero=parseMissionArtworkUrl(draft.heroUrl);
  if(draft.heroUrl.trim()&&!hero)return "URL ảnh CDN không hợp lệ.";
  const invalid=validateReviewMedia(hero,draft.support);if(invalid)return invalid;
  if(hero&&draft.heroVerification==="broken")return "Không tải được ảnh Hero. Kiểm tra lại link CDN.";
  return null;
 };
 const isDirty=()=>draft.heroUrl.trim()!==(current.hero?.src??"")||JSON.stringify(draft.support)!==JSON.stringify(current.support);
 const canSaveDraft=()=>isDirty()&&!getDraftError()&&(!draft.heroUrl.trim()||draft.heroVerification==="ready");
 return {read,save,getDraft,getDraftError,isDirty,canSaveDraft,
  subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};},
  setHeroUrl(url:string,verified=false){
   const parsed=parseMissionArtworkUrl(url),previous=parseMissionArtworkUrl(draft.heroUrl);
   const heroVerification:ReviewDraft["heroVerification"]=!url.trim()?"empty":!parsed?"invalid":verified?"ready":parsed.src===previous?.src?draft.heroVerification:"pending";
   publish({...draft,heroUrl:url,heroVerification,message:""});
  },
  verifyHero(src:string,ok:boolean){
   if(parseMissionArtworkUrl(draft.heroUrl)?.src!==src||draft.heroVerification!=="pending")return;
   publish({...draft,heroVerification:ok?"ready":"broken"});
  },
  setSupport(support:readonly ReviewImage[]){publish({...draft,support:[...support],message:""});},
  resetDraft(){publish(fromSaved());},
  saveDraft(){
   const error=getDraftError();
   if(error||!canSaveDraft())return {ok:false as const,message:error??"Chưa xác minh được ảnh Hero hoặc không có thay đổi."};
   return save(draft.version,parseMissionArtworkUrl(draft.heroUrl),draft.support);
  }
 };
}
export type ReviewMediaStore=ReturnType<typeof createReviewMediaStore>;
