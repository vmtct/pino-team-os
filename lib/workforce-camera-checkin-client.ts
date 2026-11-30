import {workforceApi} from "./workforce-api";
import type {CameraCheckinDependencies} from "./workforce-camera-checkin-attempt";

async function receipt(response:Response,sessionId:string):Promise<{sessionId:string;status:"BOUND"|"MISSING_EVIDENCE"}>{
 if(!response.ok)throw Error("Photo evidence request failed");
 const payload:unknown=await response.json();
 if(!payload||typeof payload!=="object"||!("data" in payload)||!payload.data||typeof payload.data!=="object")throw Error("Photo receipt missing");
 const data=payload.data;
 if(!("sessionId" in data)||data.sessionId!==sessionId||!("status" in data)||(data.status!=="BOUND"&&data.status!=="MISSING_EVIDENCE"))throw Error("Photo receipt mismatch");
 return {sessionId,status:data.status};
}
/** Real same-origin adapter; UI must create one attempt per explicit camera confirmation. */
export function cameraCheckinDependencies(
 clock:typeof workforceApi.checkIn=workforceApi.checkIn,
 send:typeof fetch=fetch,
):CameraCheckinDependencies {
 return {
  checkIn:async(centerId,assignmentId,key)=>(await clock(centerId,assignmentId,key)).data,
  upload:async(sessionId,photo,clientUploadKey)=>{
   const query=new URLSearchParams({sessionId,clientUploadKey});
   return receipt(await send("/api/workforce/timekeeping/photo/upload?"+query.toString(),{
    method:"POST",cache:"no-store",credentials:"same-origin",headers:{"content-type":photo.mimeType},body:photo.bytes
   }),sessionId);
  },
  missing:async(sessionId,reason,clientEventKey)=>receipt(await send("/api/workforce/timekeeping/photo/missing",{
   method:"POST",cache:"no-store",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({sessionId,reason,clientEventKey})
  }),sessionId)
 };
}
