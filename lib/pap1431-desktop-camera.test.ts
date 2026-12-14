import assert from "node:assert/strict";
import test from "node:test";
import {recoverDesktopUsbCamera,type DesktopCameraScope} from "./pap1431-desktop-camera";
const scope:DesktopCameraScope={enabled:true,origin:"https://tos.staging.pinohouse.art",secure:true,mobile:false,platform:"Windows",maxTouchPoints:0};
const facing=Object.assign(new Error("Unsupported facing mode"),{name:"OverconstrainedError",constraint:"facingMode"});
const denied=Object.assign(new Error("Denied"),{name:"NotAllowedError"});
const dev=(deviceId="usb")=>({kind:"videoinput",deviceId,label:"",groupId:""}) as MediaDeviceInfo;
function fixture(options:{before?:MediaDeviceInfo[];after?:MediaDeviceInfo[];facingMode?:string;deviceId?:string;failure?:unknown;audio?:boolean;live?:boolean;onEnumerate?:(n:number)=>void;onOpen?:()=>void}={}){
 let calls:MediaStreamConstraints[]=[];let enumerations=0,stops=0;
 const track={readyState:options.live===false?"ended":"live",getSettings:()=>({deviceId:options.deviceId??"usb",facingMode:options.facingMode}),stop:()=>{stops++}};
 const stream={getVideoTracks:()=>[track],getAudioTracks:()=>options.audio?[{stop:()=>{stops++}}]:[],getTracks:()=>[track]} as unknown as MediaStream;
 const devices={
  enumerateDevices:async()=>{enumerations++;options.onEnumerate?.(enumerations);return enumerations===1?(options.before??[dev()]):(options.after??[dev()])},
  getUserMedia:async(constraints?:MediaStreamConstraints)=>{calls.push(constraints!);options.onOpen?.();if(options.failure)throw options.failure;return stream},
 };
 return {devices,stream,calls:()=>calls,enumerations:()=>enumerations,stops:()=>stops};
}
test("PAP-1431 exact Staging desktop single webcam uses browser permission and pins known device",async()=>{
 const f=fixture();assert.equal(await recoverDesktopUsbCamera(facing,scope,f.devices,()=>true),f.stream);
 assert.deepEqual(f.calls(),[{video:{deviceId:{exact:"usb"}},audio:false}]);assert.equal(f.enumerations(),2);assert.equal(f.stops(),0);
});
test("PAP-1431 single permission-masked input is revalidated after ordinary browser consent",async()=>{
 const f=fixture({before:[dev("")],after:[dev("usb")]});assert.equal(await recoverDesktopUsbCamera(facing,scope,f.devices,()=>true),f.stream);
 assert.deepEqual(f.calls(),[{video:true,audio:false}]);assert.equal(f.enumerations(),2);
});
for(const [label,delta] of Object.entries({
 disabled:{enabled:false},production:{origin:"https://tos.pinohouse.art"},otherHost:{origin:"https://bo.staging.pinohouse.art"},
 insecure:{secure:false},mobile:{mobile:true},unknownMobile:{mobile:undefined},android:{platform:"Android"},unknownPlatform:{platform:undefined},touchDesktopMode:{maxTouchPoints:5},
})){
 test("PAP-1431 refuses fallback for "+label,async()=>{const f=fixture();await assert.rejects(recoverDesktopUsbCamera(facing,{...scope,...delta},f.devices,()=>true),e=>e===facing);assert.equal(f.enumerations(),0);assert.equal(f.calls().length,0)});
}
for(const [label,error] of [["permission denial",denied],["different constraint",Object.assign(new Error(),{name:"OverconstrainedError",constraint:"width"})],["device busy",Object.assign(new Error(),{name:"NotReadableError"})],["unknown failure",new Error()]] as const){
 test("PAP-1431 refuses retry after "+label,async()=>{const f=fixture();await assert.rejects(recoverDesktopUsbCamera(error,scope,f.devices,()=>true),e=>e===error);assert.equal(f.calls().length,0);assert.equal(f.enumerations(),0)});
}
test("PAP-1431 no arbitrary camera selection with zero or multiple inputs",async()=>{
 for(const before of [[],[dev("a"),dev("b")]]){const f=fixture({before});await assert.rejects(recoverDesktopUsbCamera(facing,scope,f.devices,()=>true),e=>e===facing);assert.equal(f.calls().length,0)}
});
test("PAP-1431 additional device revealed after permission fails closed and stops stream",async()=>{
 const f=fixture({before:[dev("")],after:[dev("usb"),dev("rear")]});await assert.rejects(recoverDesktopUsbCamera(facing,scope,f.devices,()=>true),e=>e===facing);assert.equal(f.stops(),1);
});
for(const [label,opts] of Object.entries({rear:{facingMode:"environment"},differentDevice:{deviceId:"other"},changedDevice:{after:[dev("other")]},endedTrack:{live:false},audio:{audio:true}})){
 test("PAP-1431 rejects and stops "+label,async()=>{const f=fixture(opts);await assert.rejects(recoverDesktopUsbCamera(facing,scope,f.devices,()=>true),e=>e===facing);assert.equal(f.stops(),1)});
}
test("PAP-1431 permission denial in the sole fallback propagates unchanged",async()=>{
 const f=fixture({failure:denied});await assert.rejects(recoverDesktopUsbCamera(facing,scope,f.devices,()=>true),e=>e===denied);assert.equal(f.calls().length,1);
});
test("PAP-1431 cancellation before fallback request prevents opening camera",async()=>{
 let current=true;const f=fixture({onEnumerate:()=>{current=false}});await assert.rejects(recoverDesktopUsbCamera(facing,scope,f.devices,()=>current),e=>e===facing);assert.equal(f.calls().length,0);
});
test("PAP-1431 cancellation during consent or post-consent enumeration stops the late stream",async()=>{
 for(const when of ["open","enumerate"]){let current=true;const f=fixture({onOpen:()=>{if(when==="open")current=false},onEnumerate:n=>{if(when==="enumerate"&&n===2)current=false}});await assert.rejects(recoverDesktopUsbCamera(facing,scope,f.devices,()=>current),e=>e===facing);assert.equal(f.stops(),1)}
});
