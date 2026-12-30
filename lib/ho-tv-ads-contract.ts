/** PAP-1439: exact Founder-only Staging Ads BFF for Pi3. */
const ROOT="/api/ho/pinoria/tv-ads/house/";
const CENTER=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const ADS_BODY_LIMIT=2700000;
export class InvalidAdsRequest extends Error {}
export function isHoTvAdsRequest(path:string,method:string):boolean{
  return path===ROOT+"head"?method==="GET":
    [ROOT+"publish",ROOT+"publish-playlist",ROOT+"upload-chunk",ROOT+"withdraw",ROOT+"rollback"].includes(path)&&method==="POST";
}
export function parseHoTvAds(url:URL,method:string,input?:unknown){
  if(!isHoTvAdsRequest(url.pathname,method))throw new InvalidAdsRequest();
  const action=url.pathname.slice(ROOT.length);
  let body:Record<string,unknown>;
  if(method==="GET"){
    const query=url.searchParams;
    if([...query.keys()].length!==2||query.getAll("centerId").length!==1||query.getAll("policyRef").length!==1)throw new InvalidAdsRequest();
    body={centerId:query.get("centerId"),policyRef:query.get("policyRef")};
  }else{
    if(url.search||!input||typeof input!=="object"||Array.isArray(input))throw new InvalidAdsRequest();
    body=input as Record<string,unknown>;
  }
  const required=["centerId","policyRef",...(action==="publish"?["expectedRevision","pngBase64","approved","startMs","endMs"]:action==="publish-playlist"?["expectedRevision","approved","startMs","endMs","gapMinutes","hourlyLimit","dailyLimit","items"]:action==="upload-chunk"?["uploadId","mime","chunkIndex","totalChunks","dataBase64"]:action==="withdraw"?["expectedRevision"]:action==="rollback"?["expectedRevision","restoreRevision"]:[])];
  if(Object.keys(body).length!==required.length||required.some(k=>!Object.hasOwn(body,k)))throw new InvalidAdsRequest();
  if(typeof body.centerId!=="string"||!CENTER.test(body.centerId)||body.policyRef!=="tvp2-house-ambient-"+body.centerId)throw new InvalidAdsRequest();
  return {path:url.pathname.slice("/api/ho/".length),body};
}
export async function readAdsBody(request:Request):Promise<unknown>{
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))throw new InvalidAdsRequest();
  const size=request.headers.get("content-length");
  if(size!==null&&(!/^\d+$/.test(size)||Number(size)>ADS_BODY_LIMIT))throw new InvalidAdsRequest();
  if(!request.body)throw new InvalidAdsRequest();
  const reader=request.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  let bytes=0,text="";
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>ADS_BODY_LIMIT){await reader.cancel();throw new InvalidAdsRequest()}text+=decoder.decode(value,{stream:true});}
    return JSON.parse(text+decoder.decode()) as unknown;
  }catch{throw new InvalidAdsRequest()}finally{reader.releaseLock()}
}
