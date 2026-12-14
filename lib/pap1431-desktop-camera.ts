/** PAP-1431: bounded desktop compatibility for the admitted Staging Staff camera flow.
 * The normal exact front-camera acquisition remains the first and only mobile path.
 * No permission grant, saved device selection, file input, or synthetic media.
 */
export type DesktopCameraScope = Readonly<{
 enabled:boolean; origin:string; secure:boolean; mobile?:boolean; platform?:string; maxTouchPoints:number;
}>;
type Devices = Pick<MediaDevices,"enumerateDevices"|"getUserMedia">;
const stagingOrigin="https://tos.staging.pinohouse.art";
const desktopPlatforms=new Set(["Windows","macOS","Linux","Chrome OS"]);

function isFacingConstraintError(error:unknown):boolean{
 return !!error&&typeof error==="object"&&"name" in error&&error.name==="OverconstrainedError"&&
  "constraint" in error&&error.constraint==="facingMode";
}
function desktopScope(scope:DesktopCameraScope):boolean{
 return scope.enabled&&scope.origin===stagingOrigin&&scope.secure&&scope.mobile===false&&
  typeof scope.platform==="string"&&desktopPlatforms.has(scope.platform)&&scope.maxTouchPoints===0;
}
async function soleVideoInput(devices:Devices):Promise<MediaDeviceInfo|null>{
 const inputs=(await devices.enumerateDevices()).filter(d=>d.kind==="videoinput");
 return inputs.length===1?inputs[0]!:null;
}

/** Only recover the verified facingMode capability failure, never permission denial.
 * Pre/post permission enumeration prevents silently choosing one of multiple cameras.
 * The browser remains responsible for consent; reject an explicit rear/other facing mode.
 */
export async function recoverDesktopUsbCamera(
 failure:unknown, scope:DesktopCameraScope, devices:Devices, isCurrent:()=>boolean,
):Promise<MediaStream>{
 if(!desktopScope(scope)||!isFacingConstraintError(failure)||!isCurrent())throw failure;
 const before=await soleVideoInput(devices);
 if(!before||!isCurrent())throw failure;
 const stream=await devices.getUserMedia({
  video:before.deviceId?{deviceId:{exact:before.deviceId}}:true,
  audio:false,
 });
 try{
  if(!isCurrent())throw failure;
  const tracks=stream.getVideoTracks();
  if(tracks.length!==1||tracks[0]!.readyState!=="live"||stream.getAudioTracks().length!==0)throw failure;
  const settings=tracks[0]!.getSettings();
  if(settings.facingMode&&settings.facingMode!=="user")throw failure;
  const after=await soleVideoInput(devices);
  if(!after||!isCurrent())throw failure;
  if(before.deviceId&&after.deviceId&&before.deviceId!==after.deviceId)throw failure;
  if(settings.deviceId&&after.deviceId&&settings.deviceId!==after.deviceId)throw failure;
  return stream;
 }catch(error){
  stream.getTracks().forEach(track=>track.stop());
  throw error;
 }
}
