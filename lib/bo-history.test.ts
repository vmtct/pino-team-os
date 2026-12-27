import test from "node:test";
import assert from "node:assert/strict";
import {importHistory} from "./bo-history";
import {decideHostBoundary} from "./host-boundary";

const origin="https://bo.staging.pinohouse.art",path="/api/bo/billing/historical-bills";
const centerId="019a0000-0000-7000-8000-000000000001";
test("PAP-3087 Staging only, same-origin, authenticated, Core Founder decision and replay",async()=>{
  let calls=0,status=403;
  const env={APP_ENV:"staging",PINO_BO_CORE:{async executeWithStaffPassword(input:import("./bo-core").BoAccessRequest,token:string){
    calls++;
    assert.equal(token,"fixture");
    assert.equal(input.path,"billing/historical-bills");
    assert.equal(input.resource?.centerId,centerId);
    assert.equal(input.idempotencyKey,"test");
    return {status,requestId:"test",body:{data:{billId:centerId,scope:"HISTORY_ONLY",replayed:status===200,secret:"hidden"}}};
  }}} as Parameters<typeof importHistory>[1];
  const send=(extra:Record<string,string>={},scope="HISTORY_ONLY")=>importHistory(new Request(origin+path,{
    method:"POST",headers:{origin,cookie:"pino_staff_password_session=fixture","content-type":"application/json","idempotency-key":"test",...extra},
    body:JSON.stringify({centerId,scope})}),env);
  assert.equal(decideHostBoundary("bo.staging.pinohouse.art",path,"POST").action,"next");
  assert.equal(decideHostBoundary("bo.pinohouse.art",path,"POST").action,"not_found");
  assert.equal((await send({origin:"https://example.org"})).status,403);
  assert.equal((await send({cookie:""})).status,401);
  assert.equal((await send({"idempotency-key":""})).status,400);
  assert.equal((await send({},"ACTIVE")).status,400);
  assert.equal(calls,0);
  for(status of [403,409,201,200]){
    const response=await send();
    assert.equal(response.status,status);
    assert.doesNotMatch(await response.text(),/hidden/);
  }
  assert.equal(calls,4);
});
