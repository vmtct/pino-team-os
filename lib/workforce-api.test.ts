import test from "node:test";
import assert from "node:assert/strict";
import { workforceApi } from "./workforce-api";

test("timekeeping client forwards caller-owned idempotency keys", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input), init });
    return Response.json({ data: { id: "session", centerId: "center", assignmentId: "assignment", workDate: "2026-09-08", status: "OPEN", checkInAt: "2026-09-08T01:00:00.000Z", checkOutAt: null } });
  };
  try {
    await workforceApi.checkIn("center", "assignment", "retry-check-in");
    await workforceApi.checkOut("retry-check-out");
  } finally { globalThis.fetch = original; }
  assert.deepEqual(calls.map((call) => call.url), ["/api/workforce/timekeeping/check-in", "/api/workforce/timekeeping/check-out"]);
  assert.deepEqual(calls.map((call) => new Headers(call.init?.headers).get("idempotency-key")), ["retry-check-in", "retry-check-out"]);
  assert.deepEqual(calls.map((call) => JSON.parse(String(call.init?.body))), [{ centerId: "center", assignmentId: "assignment" }, {}]);
});

test("Staff submits only a reason and session scope, then reads its receipt",async()=>{
 const original=globalThis.fetch;
 const calls:Array<[string,string,unknown]>=[];
 globalThis.fetch=async(input,init)=>{
  calls.push([String(input),init?.method??"GET",init?.body?JSON.parse(String(init.body)):null]);
  return Response.json({data:[{id:"id",reason:"Review",createdAt:"2026-12-27"}]});
 };
 try{
  await workforceApi.submitTimeReview("ct","s","Review");
  assert.equal((await workforceApi.timeReviews("ct","s")).data[0]?.id,"id");
  assert.deepEqual(calls,[
   ["/api/workforce/timekeeping/review-requests","POST",{centerId:"ct",sessionId:"s",reason:"Review"}],
   ["/api/workforce/timekeeping/review-requests?centerId=ct&sessionId=s","GET",null]
  ]);
 }finally{globalThis.fetch=original}
});

test("handoff read, submit and verification use the same work session",async()=>{
 const original=globalThis.fetch;
 const calls:Array<[string,RequestInit|undefined]>=[];
 globalThis.fetch=async(url,init)=>{calls.push([String(url),init]);return Response.json({data:{eligible:true,receipt:null}})};
 try{
  const scope={centerId:"c",workDate:"2026-12-27",sessionId:"s"};
  await workforceApi.leaderHandoff(scope);
  await workforceApi.leaderHandoff(scope,"done");
  await workforceApi.leaderHandoff(scope);
  assert.match(calls[0][0],/leader-handoff[?]centerId=c&workDate=2026-12-27&sessionId=s$/);
  assert.equal(calls[1][1]?.method,"POST");
  assert.deepEqual(JSON.parse(String(calls[1][1]?.body)),{...scope,note:"done"});
  assert.equal(calls[0][0],calls[2][0]);
 }finally{globalThis.fetch=original}
});
