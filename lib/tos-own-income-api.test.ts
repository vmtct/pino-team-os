import test from "node:test";
import assert from "node:assert/strict";
import {ownDailyIncome,OwnIncomeApiError,loadRemainingOwnIncome,type OwnIncomePage,type OwnIncomePeriod} from "./tos-own-income-api";

test("PAP-2429 daily read uses Staff-self range, preserves integer VND and null, never caches",async t=>{
 const rows=[{workDate:"2026-11-01",status:"DRAFT",calculationStatus:"READY",paidMinutes:180,
  standardMinor:75000,extraTimeMinor:0,extraTimePending:true,amountMinor:null}];
 const mocked=t.mock.method(globalThis,"fetch",async (..._args:Parameters<typeof fetch>)=>Response.json({data:{data:rows}}));
 assert.deepEqual(await ownDailyIncome("center","2026-11-01","2026-11-30"),{data:rows});
 assert.equal(mocked.mock.calls[0]?.arguments[0],"/api/tos-learning/workforce/payroll/income/daily?centerId=center&startDate=2026-11-01&endDate=2026-11-30");
 assert.deepEqual(mocked.mock.calls[0]?.arguments[1],{method:"GET",cache:"no-store",headers:{"cache-control":"no-store"}});
});
test("PAP-2429 daily API denies missing or unauthorized data rather than returning fake empty rows",async t=>{
 const mocked=t.mock.method(globalThis,"fetch",async()=>Response.json({error:{message:"Forbidden"}},{status:403}));
 await assert.rejects(ownDailyIncome("center","2026-11-01","2026-11-30"),(e:unknown)=>e instanceof OwnIncomeApiError&&e.status===403);
 mocked.mock.mockImplementation(async()=>Response.json({data:{}}));
 await assert.rejects(ownDailyIncome("center","2026-11-01","2026-11-30"),OwnIncomeApiError);
});

test("PAP-2429 existing income history completes bounded same-Center pages without scaling/null substitution",async()=>{
 const rows=Array.from({length:42},(_,i)=>period(i));
 const calls:Array<[string,number|undefined,number|undefined]>=[];
 const result=await loadRemainingOwnIncome("center",{data:rows.slice(0,20),total:42,nextOffset:20},()=>true,async(c,l,o)=>{
  calls.push([c,l,o]);const offset=o??0;const data=rows.slice(offset,offset+(l??20));
  return {data,total:42,nextOffset:offset+data.length<42?offset+data.length:null};
 });
 assert.deepEqual(calls,[["center",20,20],["center",20,40]]);
 assert.deepEqual(result,{data:rows,total:42,nextOffset:null});
 assert.equal(result?.data[0].amountMinor,null);assert.equal(result?.data[1].amountMinor,0);
});
test("PAP-2429 history rejects changing total, stalled cursor, duplicate periods and incomplete terminal pages",async()=>{
 const first={data:[period(0)],total:2,nextOffset:1};
 const bad:OwnIncomePage[]=[
  {data:[period(1)],total:3,nextOffset:2},
  {data:[],total:2,nextOffset:1},
  {data:[period(0)],total:2,nextOffset:null},
  {data:[],total:2,nextOffset:null},
 ];
 for(const page of bad)await assert.rejects(loadRemainingOwnIncome("center",first,()=>true,async()=>page),OwnIncomeApiError);
});
test("PAP-2429 history cancellation discards in-flight page and stops further reads",async()=>{
 let active=true;let count=0;
 const result=await loadRemainingOwnIncome("center",{data:[period(0)],total:3,nextOffset:1},()=>active,async()=>{
  count++;active=false;return {data:[period(1)],total:3,nextOffset:2};
 });
 assert.equal(result,null);assert.equal(count,1);
 await assert.rejects(loadRemainingOwnIncome("center",{data:[period(0)],total:2,nextOffset:1},()=>true,async()=>{throw new OwnIncomeApiError(403,"Denied")}),OwnIncomeApiError);
});
test("PAP-2429 history bounded work exposes remaining cursor",async()=>{
 const rows=Array.from({length:422},(_,i)=>period(i));let count=0;
 const result=await loadRemainingOwnIncome("center",{data:rows.slice(0,20),total:422,nextOffset:20},()=>true,async(_c,l,o)=>{
  count++;const offset=o??0;const data=rows.slice(offset,offset+(l??20));return {data,total:422,nextOffset:offset+data.length<422?offset+data.length:null};
 });
 assert.equal(count,20);assert.equal(result?.data.length,420);assert.equal(result?.nextOffset,420);
});
function period(i:number):OwnIncomePeriod{
 return {periodId:"p"+i,name:"Period "+i,startDate:"2026-01-01",endDate:"2026-01-31",status:"DRAFT",amountMinor:i===0?null:i===1?0:75000,standardMinor:null,extraTimeMinor:0,adjustmentsMinor:null,paidMinutes:null,warnings:[],finalizedAt:null,paidAt:null,paymentDate:null,estimateAvailable:false};
}
