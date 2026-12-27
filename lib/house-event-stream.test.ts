import test from "node:test";
import assert from "node:assert/strict";
import {houseStream} from "./house-event-stream";
import {consumeHousePages} from "./house-event-reader";
function request(host="tos.staging.pinohouse.art"){
  return new Request("https://"+host+"/events?centerId=c&after=0&policyRef=p",{headers:{"x-pinoria-house-stream":"1","cookie":"test=viewer"}});
}
const page=(cursor:number)=>Response.json({data:{cursor,centerId:"c",events:[]}});
test("scoped stream reauthorizes each read, advances cursor and terminates on revocation",async()=>{
  const cursors:number[]=[],seen:number[]=[];
  const r=await houseStream(request(),async req=>{
    const q=new URL(req.url).searchParams;
    assert.equal(q.get("centerId"),"c");assert.equal(q.get("policyRef"),"p");
    assert.equal(req.headers.get("cookie"),"test=viewer");
    cursors.push(Number(q.get("after")));
    return cursors.length<3?page(cursors.length):new Response(null,{status:403});
  },1);
  assert.equal(await consumeHousePages(r,async p=>{seen.push(p.ok?(await p.json()).data.cursor:p.status);return true},()=>{}),false);
  assert.deepEqual(cursors,[0,1,2]);assert.deepEqual(seen,[1,2,403]);
});
test("plain GET, other hosts and initial denial never enter streaming mode",async()=>{
  for(const r of [new Request(request().url),request("example.org")]){
    assert.equal((await houseStream(r,async()=>page(1))).headers.get("content-type"),"application/json");
  }
  assert.equal((await houseStream(request(),async()=>new Response(null,{status:401}))).status,401);
});
test("cancel rejects further reads, healthy connection rotates after twelve pages",async()=>{
  for(const limit of [1,12]){
    let count=0;
    const r=await houseStream(request(),async()=>page(++count),1);
    const ok=await consumeHousePages(r,async()=>limit!==1,()=>{});
    assert.equal(count,limit);assert.equal(ok,limit===12);
  }
});
test("malformed and partial frames trigger fallback",async()=>{
  for(const text of ["data: unfinished","x: 12\n\n"]){
    const r=new Response(text,{headers:{"content-type":"text/event-stream"}});
    assert.equal(await consumeHousePages(r,async()=>true,()=>{}),false);
  }
});
