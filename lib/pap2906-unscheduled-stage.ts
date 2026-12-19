/** PAP-2906: exact QA-only presentation, no permission or mutation grant. */
export const PAP2906_QA_CENTER="01a2724a-8c36-7c8f-ad95-d9e3521fff6d";
export type UnscheduledReviewEnv={APP_ENV?:string;PAP2906_M1_REVIEW?:string;TOS_SHIFT_RUNTIME_ACTOR_ID?:string;TOS_SHIFT_RUNTIME_STAFF_ID?:string};
export function unscheduledReviewEnabled(env:UnscheduledReviewEnv,centerId:string|null|undefined){
 return env.APP_ENV==="staging"&&env.PAP2906_M1_REVIEW==="enabled"&&centerId===PAP2906_QA_CENTER;
}

/** General clock ACL remains broad; synthetic review remains on the exact configured Staff fixture. */
export function unscheduledTosReviewEnabled(env:UnscheduledReviewEnv,proof:{centerId:string;actorId:string;staffId:string}){
 return unscheduledReviewEnabled(env,proof.centerId)&&!!env.TOS_SHIFT_RUNTIME_ACTOR_ID&&!!env.TOS_SHIFT_RUNTIME_STAFF_ID&&proof.actorId===env.TOS_SHIFT_RUNTIME_ACTOR_ID&&proof.staffId===env.TOS_SHIFT_RUNTIME_STAFF_ID;
}

/** Both server admission and a complete scoped read are mandatory. */
export function canPresentUnscheduledReview(enabled:boolean,admitted:true|undefined,centerId:string,workDate:string,data:{current:unknown;warnings:{timekeeping?:string};assignments:readonly {centerId:string;workDate:string;status:string}[]}){
 return enabled&&admitted===true&&centerId===PAP2906_QA_CENTER&&data.current===null&&!data.warnings.timekeeping&&!data.assignments.some(a=>a.centerId===centerId&&a.workDate===workDate&&a.status==="ACTIVE");
}

export function unscheduledBoTarget(query:Record<string,string|string[]|undefined>,env:UnscheduledReviewEnv){
 if(query.module!=="timekeeping"||Object.keys(query).length!==2||typeof query.centerId!=="string"||!unscheduledReviewEnabled(env,query.centerId))return null;
 return "/bo/workforce/timekeeping?centerId="+query.centerId;
}
