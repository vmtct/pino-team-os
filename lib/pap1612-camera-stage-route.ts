/** PAP-1612: explicit synthetic review request, never an authorization grant. */
import {resolveTosVNextStaticPath} from "./tos-vnext-pathnames";
export type CameraReviewSurface="BO"|"TOS";
export type CameraStageEnv={APP_ENV?:string;BO_CAMERA_M1_REVIEW?:string;TOS_CAMERA_M1_REVIEW?:string;CAMERA_M1_REVIEW_CENTER_ID?:string;BO_CAMERA_M1_REVIEW_ACTOR_ID?:string;TOS_CAMERA_M1_REVIEW_ACTOR_ID?:string};
export const CAMERA_STAGE_HOST={BO:"bo.staging.pinohouse.art",TOS:"tos.staging.pinohouse.art"} as const;
export const CAMERA_STAGE_PATH={BO:"/bo/workforce/timekeeping",TOS:"/"} as const;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parseCameraStageReview(surface:CameraReviewSurface,url:URL,env:CameraStageEnv){
 const flag=surface==="BO"?env.BO_CAMERA_M1_REVIEW:env.TOS_CAMERA_M1_REVIEW;
 if(env.APP_ENV!=="staging"||flag!=="enabled"||url.origin!=="https://"+CAMERA_STAGE_HOST[surface]||url.pathname!==CAMERA_STAGE_PATH[surface]||url.hash||url.username||url.password)return null;
 const q=new URLSearchParams(url.searchParams);
 if(surface==="BO")for(const key of ["utm_source","utm_medium","utm_campaign","utm_term","utm_content"])q.delete(key);
 if(q.size!==2||q.getAll("cameraReview").length!==1||q.get("cameraReview")!=="1"||q.getAll("centerId").length!==1)return null;
 const centerId=q.get("centerId")??"";
 return uuid.test(centerId)?Object.freeze({surface,centerId}):null;
}

export function canonicalCameraReviewUrl(surface:CameraReviewSurface,url:URL,centerId:string){
 if(!uuid.test(centerId)||url.origin!=="https://"+CAMERA_STAGE_HOST[surface]||url.pathname!==CAMERA_STAGE_PATH[surface]||url.hash||url.username||url.password)return null;
 const query=url.searchParams;
 if(query.size!==0&&(surface!=="BO"||query.size!==1||query.get("centerId")!==centerId))return null;
 const reviewUrl=new URL(url);
 reviewUrl.searchParams.set("cameraReview","1");
 reviewUrl.searchParams.set("centerId",centerId);
 return reviewUrl;
}

export function configuredCameraReview(surface:CameraReviewSurface,url:URL,env:CameraStageEnv){
 const actorId=surface==="BO"?env.BO_CAMERA_M1_REVIEW_ACTOR_ID:env.TOS_CAMERA_M1_REVIEW_ACTOR_ID;
 const centerId=env.CAMERA_M1_REVIEW_CENTER_ID;
 if(!actorId||!uuid.test(actorId)||!centerId)return null;
 const reviewUrl=canonicalCameraReviewUrl(surface,url,centerId);
 if(!reviewUrl||!parseCameraStageReview(surface,reviewUrl,env))return null;
 return {actorId,reviewUrl};
}

/** Exact shared Ca Làm pathname adapter; reuse the existing internal proof contract. */
export function canonicalTosShiftCameraReviewUrl(url:URL,centerId:string){
 const route=resolveTosVNextStaticPath(url.pathname);
 if(!route||route.app!=="shift"||route.path!==url.pathname||url.origin!=="https://"+CAMERA_STAGE_HOST.TOS||url.hash||url.username||url.password)return null;
 const q=url.searchParams;
 if(q.size!==0&&(q.size!==1||q.getAll("centerId").length!==1||q.get("centerId")!==centerId))return null;
 return canonicalCameraReviewUrl("TOS",new URL("/",url.origin),centerId);
}
export function configuredTosShiftCameraReview(url:URL,env:CameraStageEnv,actorId:string,effectiveCenter:string|null){
 const configuredActor=env.TOS_CAMERA_M1_REVIEW_ACTOR_ID,center=env.CAMERA_M1_REVIEW_CENTER_ID;
 if(!configuredActor||!uuid.test(configuredActor)||actorId!==configuredActor||!center||center!==effectiveCenter)return null;
 const reviewUrl=canonicalTosShiftCameraReviewUrl(url,center);
 if(!reviewUrl||!parseCameraStageReview("TOS",reviewUrl,env))return null;
 return {actorId:configuredActor,reviewUrl};
}
