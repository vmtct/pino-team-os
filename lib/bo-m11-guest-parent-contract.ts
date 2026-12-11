/** PAP-2706: narrow Guest/Parent production release grammar, never a grant. */
import {nativePostId} from "../app/bo/piner-posts/native-post-query";
export const M11_GUEST_PAGE="/bo/guests",M11_PARENT_PAGE="/bo/parents";
export const M11_GUEST_API="/api/bo/identity/mytime-guests",M11_PARENT_API="/api/bo/identity/parents";
const uuid="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const guestDetail=new RegExp("^"+M11_GUEST_API+"/"+uuid+"$"),parentDetail=new RegExp("^"+M11_PARENT_API+"/"+uuid+"/detail$"),parentName=new RegExp("^"+M11_PARENT_API+"/"+uuid+"$");
function scoped(url:URL,keys:string[],selected?:string){
 const q=url.searchParams,c=q.get("centerId");
 return nativePostId(c)&&q.getAll("centerId").length===1&&(selected===undefined||selected===c)&&[...q.keys()].every(k=>keys.includes(k)&&q.getAll(k).length===1);
}
function number(q:URLSearchParams,key:string,min:number,max:number){
 const v=q.get(key);return v===null||(/^(?:0|[1-9][0-9]*)$/.test(v)&&Number(v)>=min&&Number(v)<=max);
}
export function isM11GuestApi(url:URL,method:string,selected?:string){
 const p=url.pathname,q=url.searchParams;
 if(p===M11_GUEST_API&&method==="GET")return scoped(url,["centerId","limit","beforeId"],selected)&&number(q,"limit",1,100)&&(!q.has("beforeId")||nativePostId(q.get("beforeId")));
 if(p===M11_GUEST_API&&method==="POST"||guestDetail.test(p)&&["GET","PATCH"].includes(method)||p.endsWith("/history")&&guestDetail.test(p.slice(0,-8))&&method==="GET")return scoped(url,["centerId"],selected);
 return false;
}
/** Exclude legacy global Parent search and all unfinished Guardian/contact/PIN actions. */
export function targetsM11ParentApi(path:string,method:string){
 return path===M11_PARENT_API+"/directory"||path===M11_PARENT_API&&method!=="GET"||parentDetail.test(path)||parentName.test(path);
}
export function isM11ParentApi(url:URL,method:string,selected?:string,guardianConsumer=false){
 const p=url.pathname,q=url.searchParams;
 if(p===M11_PARENT_API+"/directory"&&method==="GET")return scoped(url,["centerId","limit","offset"],selected)&&number(q,"limit",1,100)&&number(q,"offset",0,10000);
 if(parentDetail.test(p)&&method==="GET"||p===M11_PARENT_API&&method==="POST"||!guardianConsumer&&parentName.test(p)&&method==="PATCH")return scoped(url,["centerId"],selected);
 return false;
}
export function m11GuestParentPageQuery(path:string,q:URLSearchParams){
 if(![M11_PARENT_PAGE,M11_GUEST_PAGE].includes(path))return null;
 const keys=["centerId","record"];
 for(const k of q.keys())if(!keys.includes(k)||q.getAll(k).length!==1||!nativePostId(q.get(k)))return null;
 return {centerId:q.get("centerId")};
}
