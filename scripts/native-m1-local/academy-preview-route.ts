import type {ModuleCode} from "../../app/components/tos-vnext/academy/contract";
export type ReviewRoute={kind:"home"}|{kind:"training"}|{kind:"catalog"}|{kind:"module";code:ModuleCode};
export function parseReviewRoute(hash:string):ReviewRoute{
 if(hash==="#/training")return {kind:"training"};
 if(hash==="#/academy"||hash==="#/academy/")return {kind:"catalog"};
 const m=hash.match(/^#\/academy\/(FND-01|FND-03|FND-04)$/);
 if(m)return {kind:"module",code:m[1] as ModuleCode};
 if(hash.startsWith("#/academy/"))return {kind:"catalog"};
 return {kind:"home"};
}
export function reviewHash(r:ReviewRoute):string{return r.kind==="home"?"":r.kind==="training"?"#/training":r.kind==="catalog"?"#/academy":"#/academy/"+r.code}
