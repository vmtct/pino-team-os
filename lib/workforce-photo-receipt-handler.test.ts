import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {handleWorkforcePhotoReceipt,type WorkforcePhotoReceiptEnv} from "./workforce-photo-receipt-handler";
const id="123e4567-e89b-72d3-a456-426614174000",eventKey="camera-event-key-00001";
const url="https://tos.example/api/workforce/timekeeping/photo/";
const get=(query:string,cookie=true)=>new Request(url+"status"+query,{headers:cookie?{cookie:"pino_staff_password_session=synthetic"}:{}});
const post=(body:string,query="",cookie=true,mime="application/json")=>new Request(url+"missing"+query,{method:"POST",headers:{"content-type":mime,...(cookie?{cookie:"pino_staff_password_session=synthetic"}:{})},body});
const base={sessionId:id,reason:"UPLOAD_FAILED",clientEventKey:eventKey};
function fixture(){
 const calls:{method:string;path:string;body:unknown}[]=[];
 const env:WorkforcePhotoReceiptEnv={PINO_WORKFORCE_CORE:{executeWithStaffPassword:async(input,token)=>{
  assert.equal(token,"synthetic");calls.push({method:input.method,path:input.path,body:input.body});
  return {status:input.method==="GET"?200:201,requestId:"test",body:{data:{sessionId:id,status:"MISSING_EVIDENCE"}}};
 }}};
 return {env,calls};
}
test("PAP-2495 exact receipt routes preserve legacy omission and forward explicit phase under Staff credential",async()=>{
 for(const phase of [undefined,"CHECK_IN","CHECK_OUT"] as const){
  const {env,calls}=fixture(),extra:Record<string,string>=phase===undefined?{}:{phase};
  const status=await handleWorkforcePhotoReceipt(get("?"+new URLSearchParams({sessionId:id,...extra})),env,"status");
  const missing=await handleWorkforcePhotoReceipt(post(JSON.stringify({...base,...extra})),env,"missing");
  assert.equal(status.status,200);assert.equal(missing.status,201);
  assert.equal(status.headers.get("cache-control"),"private, no-store");assert.equal(missing.headers.get("x-request-id"),"test");
  assert.deepEqual(calls,[{method:"GET",path:"/timekeeping/photo/status",body:{sessionId:id,...extra}},{method:"POST",path:"/timekeeping/photo/missing",body:{...base,...extra}}]);
 }
});
test("PAP-2495 status denies duplicate/foreign/unknown scope and invalid phase before auth or Core",async()=>{
 const {env,calls}=fixture();
 for(const q of ["","?sessionId=bad","?sessionId="+id+"&sessionId="+id,"?sessionId="+id+"&phase=CHECK_OUT&phase=CHECK_IN","?sessionId="+id+"&phase=","?sessionId="+id+"&phase=check_out","?sessionId="+id+"&centerId="+id,"?sessionId="+id+"&mobile=x"]){
  assert.equal((await handleWorkforcePhotoReceipt(get(q,false),env,"status")).status,400);
 }
 assert.deepEqual(calls,[]);
});
test("PAP-2495 missing denies ambiguous duplicate JSON and query/body phase, invalid keys, bounded noncanonical input",async()=>{
 const {env,calls}=fixture(),raw=JSON.stringify({...base,phase:"CHECK_OUT"});
 for(const [body,query,mime] of [
  [raw,"?phase=CHECK_IN"],[raw,"?sessionId="+id],[raw.slice(0,-1)+',"phase":"CHECK_IN"}',""],
  [raw.slice(0,-1)+',"sessionId":"'+id+'"}',""],[raw.replace('"phase"','"ph\\u0061se"'),""],
  [JSON.stringify({...base,phase:"bad"}),""],[JSON.stringify({...base,reason:"CAPTURE_PENDING"}),""],
  [JSON.stringify({...base,clientEventKey:"short"}),""],[JSON.stringify({...base,centerId:id}),""],
  [JSON.stringify({...base,reason:[]}),""],[raw+" ".repeat(2048),""],["{}", ""],[raw,"","text/plain"]
 ]){
  assert.equal((await handleWorkforcePhotoReceipt(post(body!,query!,false,mime),env,"missing")).status,400);
 }
 assert.deepEqual(calls,[]);
});
test("PAP-2495 receipt endpoints require same canonical auth and exact method",async()=>{
 const {env,calls}=fixture();
 assert.equal((await handleWorkforcePhotoReceipt(get("?sessionId="+id,false),env,"status")).status,401);
 assert.equal((await handleWorkforcePhotoReceipt(post(JSON.stringify(base),"",false),env,"missing")).status,401);
 assert.equal((await handleWorkforcePhotoReceipt(get("?sessionId="+id),env,"missing")).status,405);
 assert.equal((await handleWorkforcePhotoReceipt(post(JSON.stringify(base)),env,"status")).status,405);
 assert.deepEqual(calls,[]);
 for(const [action,method] of [["status","GET"],["missing","POST"]]){
  const source=readFileSync("app/api/workforce/timekeeping/photo/"+action+"/route.ts","utf8");
  assert.ok(source.includes("export async function "+method));assert.ok(source.includes('handleWorkforcePhotoReceipt(request,env,"'+action+'")'));
 }
});
