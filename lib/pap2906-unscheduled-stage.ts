/** PAP-2906: scoped presentation, no permission or mutation grant. */
export const validReviewCenter=(id:string|null|undefined)=>typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id);
export function unscheduledReviewUrl(url:URL){
 const q=url.searchParams;
 if(q.size!==2||q.get("unscheduledReview")!=="pap2906"||!validReviewCenter(q.get("centerId")))return null;
 const runtime=new URL(url.href);
 runtime.searchParams.delete("unscheduledReview");
 return runtime;
}
export type UnscheduledReviewEnv={APP_ENV?:string;PAP2906_M1_REVIEW?:string;TOS_SHIFT_RUNTIME_ACTOR_ID?:string;TOS_SHIFT_RUNTIME_STAFF_ID?:string};
export function unscheduledReviewEnabled(env:UnscheduledReviewEnv,centerId:string|null|undefined){
 return env.APP_ENV==="staging"&&env.PAP2906_M1_REVIEW==="enabled"&&validReviewCenter(centerId);
}

/** General clock ACL remains broad; synthetic review remains on the exact configured Staff fixture. */
export function unscheduledTosReviewEnabled(env:UnscheduledReviewEnv,proof:{centerId:string;actorId:string;staffId:string}){
 return unscheduledReviewEnabled(env,proof.centerId)&&!!env.TOS_SHIFT_RUNTIME_ACTOR_ID&&!!env.TOS_SHIFT_RUNTIME_STAFF_ID&&proof.actorId===env.TOS_SHIFT_RUNTIME_ACTOR_ID&&proof.staffId===env.TOS_SHIFT_RUNTIME_STAFF_ID;
}

/** Both server admission and a complete scoped read are mandatory. */
export function canPresentUnscheduledReview(enabled:boolean,admitted:true|undefined,centerId:string,workDate:string,data:{current:unknown;warnings:{timekeeping?:string};assignments:readonly {centerId:string;workDate:string;status:string}[]}){
 return enabled&&admitted===true&&validReviewCenter(centerId)&&data.current===null&&!data.warnings.timekeeping&&!data.assignments.some(a=>a.centerId===centerId&&a.workDate===workDate&&a.status==="ACTIVE");
}

export function unscheduledBoTarget(query:Record<string,string|string[]|undefined>,env:UnscheduledReviewEnv){
 if(query.module!=="timekeeping"||query.unscheduledReview!=="pap2906"||Object.keys(query).length!==3||typeof query.centerId!=="string"||!unscheduledReviewEnabled(env,query.centerId))return null;
 return "/bo/workforce/timekeeping?centerId="+query.centerId+"&unscheduledReview=pap2906";
}
