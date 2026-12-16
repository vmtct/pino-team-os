/** UUIDv7 request key with browser CSPRNG entropy; one stable key per draft payload. */
export function missionTagRequestKey(now=Date.now(),random:string=crypto.randomUUID()):string{
 if(!Number.isSafeInteger(now)||now<0||now>0xffffffffffff)throw Error("Invalid request time");
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(random))throw Error("Invalid request entropy");
 const timestamp=now.toString(16).padStart(12,"0");
 return timestamp.slice(0,8)+"-"+timestamp.slice(8)+"-7"+random.slice(15);
}
