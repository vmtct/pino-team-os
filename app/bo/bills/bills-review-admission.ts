/** PAP-2942: scoped M1B ingress, no business authorization grant. */
export const BILLS_REVIEW_HOST="bo.staging.pinohouse.art";
export const BILLS_REVIEW_ACTOR="01a21b74-8bb2-7e6e-b9e7-80f5adb8c2b8";
export const REVIEW_PARAM="billReview";
export const REVIEW_VALUE="pap2942";
export const reviewId=(n:number)=>"01900000-0000-7000-8000-"+String(29420000+n).padStart(12,"0");
export const REVIEW_BILL_IDS=[reviewId(7),reviewId(9),reviewId(10),reviewId(11)] as const;
export const REVIEW_SUB_ID=reviewId(4);
export type ReviewQuery=Readonly<Record<string,string|string[]|undefined>>;
export function reviewRequested(q:ReviewQuery){return q[REVIEW_PARAM]!==undefined}
export function reviewRoute(path:string,host:string,q:ReviewQuery,env:{APP_ENV?:string;PAP2942_BILLS_M1_REVIEW?:string}) {
 if(env.APP_ENV!=="staging"||env.PAP2942_BILLS_M1_REVIEW!=="enabled"||host!==BILLS_REVIEW_HOST||!["/bo/bills","/bo/subscriptions"].includes(path))return false;
 if(q[REVIEW_PARAM]!==REVIEW_VALUE||typeof q.centerId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(q.centerId)||Object.keys(q).some(k=>!["centerId",REVIEW_PARAM,"record","view"].includes(k))||Array.isArray(q.record))return false;
 if(q.view!==undefined&&(path!=="/bo/bills"||q.view!=="detail"||typeof q.record!=="string"||!REVIEW_BILL_IDS.includes(q.record)))return false;
 return path==="/bo/bills"?(q.record===undefined||REVIEW_BILL_IDS.includes(q.record)):q.record===REVIEW_SUB_ID;
}
export const reviewPermissions=["billing.view","identity.parent_directory.view","student.profile.view","membership.subscription.view"] as const;
export function reviewActor(actor:{userId:string;entitled:boolean;permissionKeys:readonly string[]}) {
 return actor.entitled&&actor.userId===BILLS_REVIEW_ACTOR&&reviewPermissions.every(p=>actor.permissionKeys.includes(p));
}
export function reviewHref(centerId:string,path:"/bo/bills"|"/bo/subscriptions",record?:string,detail=false){return path+"?"+new URLSearchParams({centerId,[REVIEW_PARAM]:REVIEW_VALUE,...(record?{record}:{}),...(detail?{view:"detail"}:{})})}

// Middleware canonicalizes /bo/subscriptions to /bo?module=subscriptions.
// Remove only its routing key. Server admission still validates the entire review query.
export function subscriptionReviewQuery(query:ReviewQuery):ReviewQuery|null {
 const {module,...rest}=query;
 return module==="subscriptions" && rest[REVIEW_PARAM]===REVIEW_VALUE ? rest : null;
}

export function reviewLocation(path:string,u:URL,centerId:string):boolean {
 if(u.protocol!=="https:"||u.hash||u.username||u.password)return false;
 const query:Record<string,string>=Object.create(null);
 for(const [key,value] of u.searchParams){
  if(key in query)return false;
  query[key]=value;
 }
 const canonical=path==="/bo/subscriptions"&&u.pathname==="/bo";
 const params=canonical?subscriptionReviewQuery(query):u.pathname===path?query:null;
 return params!==null&&params.centerId===centerId&&reviewRoute(path,u.host,params,{APP_ENV:"staging",PAP2942_BILLS_M1_REVIEW:"enabled"});
}
