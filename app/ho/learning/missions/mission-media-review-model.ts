// PAP-2532: review-only in-memory model; not a canonical media supplier.
export type ReviewImage=Readonly<{id:string;name:string;src:string}>;
export type ReviewMedia=Readonly<{version:number;hero:ReviewImage|null;support:readonly ReviewImage[]}>;
export const REVIEW_SUPPORT_LIMIT=8; // bounded fixture memory, not Core policy
export const REVIEW_IMAGE_LIMIT=4*1024*1024;
const sample=(id:string,name:string,color:string,shape:string):ReviewImage=>({id,name,src:"data:image/svg+xml;utf8,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="'+color+'"/>'+shape+'<text x="16" y="280" fill="white" font-size="16">M1 - SAMPLE</text></svg>')});
export const REVIEW_IMAGES=[sample("a","Mẫu A","#55785a",'<circle cx="200" cy="140" r="95" fill="#adc88a"/>'),sample("b","Mẫu B","#41657d",'<path d="M30 230L190 50L370 230Z" fill="#b2d5dc"/>'),sample("c","Mẫu C","#765641",'<rect x="110" y="60" width="180" height="170" rx="24" fill="#e5b86d"/>')] as const;
export function validateReviewMedia(hero:ReviewImage|null,support:readonly ReviewImage[]):string|null{
 const all=hero?[hero,...support]:[...support];
 if(support.length>REVIEW_SUPPORT_LIMIT)return "Mô phỏng tối đa 8 ảnh Support.";
 if(all.some(i=>!i.id||!i.name||(!/^data:image\/(png|jpeg|webp);base64,/.test(i.src)&&!REVIEW_IMAGES.some(x=>x.id===i.id&&x.src===i.src))))return "Ảnh không hợp lệ.";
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
export function imageMagic(mime:string,b:Uint8Array){
 if(mime==="image/png")return b.length>=8&&[137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x);
 if(mime==="image/jpeg")return b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255;
 return mime==="image/webp"&&b.length>=12&&String.fromCharCode(...b.slice(0,4))==="RIFF"&&String.fromCharCode(...b.slice(8,12))==="WEBP";
}
