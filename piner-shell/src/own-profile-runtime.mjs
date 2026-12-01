// PAP-2459: own profile data for the existing authenticated Staging review.
// Never derives the account from selected student or any caller-supplied ID.
const unavailable = () => ({state:"unavailable",person:null});
const path = "/api/piner/afterschool/own-profile";

function exact(value, keys) {
 return value !== null && typeof value === "object" && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key=>Object.hasOwn(value,key));
}

export async function readOwnProfileRuntime(request,env,memberChrome,review) {
 if(env?.PINER_OWN_PROFILE_READ_ENABLED !== "true")return {state:"disabled",person:null};
 try {
  const url=new URL(request.url);
  if(env.APP_ENV!=="staging"||url.origin!=="https://app.staging.pinohouse.art"||url.username||url.password
    ||request.method!=="GET"||memberChrome?.runtime!==true||review?.allowed!==true
    ||!["house","mytime"].includes(review.program)||["cross-site","same-site"].includes(request.headers.get("sec-fetch-site"))
    ||(request.headers.has("origin")&&request.headers.get("origin")!==url.origin))return unavailable();
  const cookie=request.headers.get("cookie")??"";
  if(!cookie.split(";").some(part=>part.trim().startsWith("__Host-PINO_AFTERSCHOOL=")))return unavailable();
  const service=env.AFTERSCHOOL_PIN_WORKER;
  if(typeof service?.fetch!=="function")return unavailable();
  const headers=new Headers({accept:"application/json",cookie});
  for(const name of ["cf-connecting-ip","sec-fetch-site"]){
   const value=request.headers.get(name);if(value!==null)headers.set(name,value);
  }
  const response=await service.fetch(new Request(new URL(path,url.origin),{method:"GET",headers,redirect:"manual"}));
  if(response.status!==200||!(response.headers.get("content-type")??"").toLowerCase().startsWith("application/json"))return unavailable();
  const payload=await response.json();
  if(!exact(payload,["data"])||!exact(payload.data,["displayName","code"]))return unavailable();
  const {displayName,code}=payload.data;
  if(code!==null||(displayName!==null&&(typeof displayName!=="string"||!displayName.trim()||displayName.length>160)))return unavailable();
  return {state:"ready",person:{displayName,code:null}};
 }catch{return unavailable();}
}
