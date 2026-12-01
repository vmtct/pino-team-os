/** PAP-2472 — isolated M1B review configuration; never a live permission grant. */
import {nativePostId} from "./native-post-query";
import {coreDraftClient} from "./core-draft-client";
export type DirectStageEnv={APP_ENV?:string;BO_POST_DIRECT_M1_REVIEW?:string;BO_POST_DIRECT_M1_ACTOR_ID?:string;BO_POST_DIRECT_M1_CENTER_ID?:string};
export const POST_STAGE_ORIGIN="https://bo.staging.pinohouse.art";
export const POST_STAGE_ROUTE="/bo/piner-posts";
export const POST_STAGE_READ_PATH="/api/bo/learning/piner-posts";
export function isPostStageRead(url:URL,centerId:string){
 return url.origin===POST_STAGE_ORIGIN&&url.pathname===POST_STAGE_READ_PATH&&!url.hash&&!url.username&&!url.password&&url.searchParams.size===2&&url.searchParams.getAll("centerId").length===1&&url.searchParams.get("centerId")===centerId&&url.searchParams.getAll("limit").length===1&&url.searchParams.get("limit")==="1";
}
/** Only validate a bounded existing authorized read. Never return live rows to preview. */
export async function verifyPostStageRead(actorId:string,centerId:string,signal:AbortSignal,fetcher:typeof fetch){
 if(!nativePostId(actorId)||!nativePostId(centerId))throw Error("Review scope denied");
 const scoped:typeof fetch=(input,init)=>{
  const url=new URL(input instanceof Request?input.url:String(input),POST_STAGE_ORIGIN);
  if(init?.method!=="GET"||init.body!=null||!isPostStageRead(url,centerId))throw Error("Review read denied");
  const headers=new Headers(init.headers);headers.set("x-pino-expected-actor",actorId);
  return fetcher(url.toString(),{...init,headers});
 };
 await coreDraftClient(centerId,scoped).list(signal,undefined,1);signal.throwIfAborted();
}
export const reviewPermissions=["team.bo.access","piner.post.view","piner.post.create","piner.post.edit"] as const;
export function hasPostStagePermissions(keys:readonly string[]){return reviewPermissions.every(k=>keys.includes(k));}
export function configuredPostStageReview(env:DirectStageEnv,host:string){
 if(env.APP_ENV!=="staging"||host!=="bo.staging.pinohouse.art"||env.BO_POST_DIRECT_M1_REVIEW!=="enabled"||!nativePostId(env.BO_POST_DIRECT_M1_ACTOR_ID)||!nativePostId(env.BO_POST_DIRECT_M1_CENTER_ID))return null;
 return Object.freeze({actorId:env.BO_POST_DIRECT_M1_ACTOR_ID,centerId:env.BO_POST_DIRECT_M1_CENTER_ID});
}
export function validPostStageQuery(params:URLSearchParams,centerId:string){
 for(const k of params.keys())if(!["centerId","record","tab"].includes(k)||params.getAll(k).length!==1)return false;
 const center=params.get("centerId"),record=params.get("record"),tab=params.get("tab");
 return (center===null||center===centerId)&&(record===null||/^POST-MOCK-[0-9]{3,8}$/.test(record))&&(tab===null||record!==null&&["overview","media","history"].includes(tab));
}
