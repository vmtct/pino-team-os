/** PAP-2917 stage-only exact synthetic review admission. Not a runtime permission. */
export const PATHWAY_REVIEW_HOST="tos.staging.pinohouse.art";
export type PathwayReviewEnv={APP_ENV?:string;PATHWAY_M1_REVIEW?:string;PATHWAY_M1_REVIEW_CENTER_ID?:string;TOS_PATHWAY_M1_REVIEW_ACTOR_ID?:string;PATHWAY_M1_REVIEW_CLASS_ID?:string;PATHWAY_M1_REVIEW_LOCAL_DATE?:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function configuredPathwayReview(env:PathwayReviewEnv){
 const centerId=env.PATHWAY_M1_REVIEW_CENTER_ID,actorId=env.TOS_PATHWAY_M1_REVIEW_ACTOR_ID,classId=env.PATHWAY_M1_REVIEW_CLASS_ID,date=env.PATHWAY_M1_REVIEW_LOCAL_DATE;
 if(env.APP_ENV!=="staging"||env.PATHWAY_M1_REVIEW!=="enabled"||!centerId||!actorId||!classId||!date||!uuid.test(centerId)||!uuid.test(actorId)||!uuid.test(classId)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||centerId===actorId)return null;
 return {centerId,actorId,classId,date};
}
export type PathwayReviewConfig=NonNullable<ReturnType<typeof configuredPathwayReview>>;
type Actor={userId?:unknown;staffMemberId?:unknown;founderMode?:unknown;centers?:unknown};
export function pathwayReviewCandidate(config:PathwayReviewConfig|null,pathname:string,host:string,centerId:string|null,actor:Actor){
 return !!config&&pathname==="/tos/classroom/"+config.classId+"/"+config.date+"/opening"&&host===PATHWAY_REVIEW_HOST&&centerId===config.centerId&&actor.userId===config.actorId;
}
export function verifyPathwayReviewActor(config:PathwayReviewConfig,actor:Actor,credentialKind:string){
 if(actor.userId!==config.actorId||actor.founderMode===true||typeof actor.staffMemberId!=="string"||!actor.staffMemberId||credentialKind!=="password"||!Array.isArray(actor.centers)||actor.centers.filter(c=>c&&typeof c==="object"&&c.id===config.centerId).length!==1)throw Error("PATHWAY_REVIEW_DENIED");
}
export type PathwayReviewClassContext={centerId:string;classId:string;date:string;className:string;pathName:string;domain:"ac"|"ph"};
export function verifyPathwayReviewDay(config:PathwayReviewConfig,data:unknown){
 if(!data||typeof data!=="object"||Array.isArray(data))throw Error("PATHWAY_REVIEW_DENIED");
 const d=data as {centerId?:unknown;localDate?:unknown;occurrences?:unknown};
 if(d.centerId!==config.centerId||d.localDate!==config.date||!Array.isArray(d.occurrences)||d.occurrences.filter(x=>x&&typeof x==="object"&&x.runningClassId===config.classId&&x.occurrence?.localDate===config.date).length!==1)throw Error("PATHWAY_REVIEW_DENIED");
 const row=d.occurrences.find(x=>x&&typeof x==="object"&&x.runningClassId===config.classId&&x.occurrence?.localDate===config.date);
 const pathName=typeof row.pathDisplayName==="string"?row.pathDisplayName.trim():"";
 const domain=pathName.toLowerCase()==="artchitect"?"ac":pathName.toLowerCase()==="pianohouse"?"ph":null;
 if(!domain||typeof row.operationalName!=="string"||!row.operationalName.trim())throw Error("PATHWAY_REVIEW_DENIED");
 return {centerId:config.centerId,classId:config.classId,date:config.date,className:row.operationalName.trim(),pathName,domain} satisfies PathwayReviewClassContext;
}
