/** Isolated HTTP review only; never supplies an authenticated camera or attendance receipt. */
import {resolveTosVNextStaticPath,type TosVNextStaticRoute} from "./tos-vnext-pathnames";
export const TOS_CAMERA_REVIEW_ROUTE="/tos";
type LocalTosReviewRoute=Extract<TosVNextStaticRoute,{app:"home"|"shift"|"classroom"}>;
export function resolveLocalTosReviewRoute(path:string):LocalTosReviewRoute|null{
 const route=resolveTosVNextStaticPath(path);
 if(!route||route.path!==path)return null;
 return route.app==="home"||route.app==="shift"||route.app==="classroom"?route:null;
}
function isOpaqueLocalReview(origin:string,opaqueOrigin:string,search:string,hash:string){
 return ["http://desktop-isrdren:8800","http://desktop-isrdren.tail3ee007.ts.net:8800","http://192.168.1.6:8800"].includes(origin)&&opaqueOrigin==="null"&&!search&&!hash;
}
export function isTosCombinedLocalReview(origin:string,opaqueOrigin:string,path:string,search:string,hash:string){
 return isOpaqueLocalReview(origin,opaqueOrigin,search,hash)&&!!resolveLocalTosReviewRoute(path);
}
export function isTosChecklistLocalReview(origin:string,opaqueOrigin:string,path:string,search:string,hash:string){
 return isOpaqueLocalReview(origin,opaqueOrigin,search,hash)&&(path===TOS_CAMERA_REVIEW_ROUTE||resolveLocalTosReviewRoute(path)?.app==="classroom");
}
export type CameraReviewStep="framing"|"preview"|"confirmed";
export type CameraReviewAction="capture"|"retake"|"confirm";
export function isTosCameraLocalReview(origin:string,opaqueOrigin:string,path:string,search:string,hash:string){
 return isOpaqueLocalReview(origin,opaqueOrigin,search,hash)&&(path===TOS_CAMERA_REVIEW_ROUTE||resolveLocalTosReviewRoute(path)?.app==="shift");
}
export function cameraReviewTransition(step:CameraReviewStep,action:CameraReviewAction):CameraReviewStep{
 if(step==="framing"&&action==="capture")return "preview";
 if(step==="preview"&&action==="retake")return "framing";
 if(step==="preview"&&action==="confirm")return "confirmed";
 return step;
}