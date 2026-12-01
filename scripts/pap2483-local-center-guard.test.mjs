/** PAP-2483: retain existing local-only Center gate; admit three exact fictional tuples. */
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const file=readFileSync("app/bo/components/registration/BoCenterSelection.tsx","utf8");
const guard=file.slice(file.indexOf("export function BoLocalReviewCenter"));
const end='throw Error("Local review only");';
const statement=guard.slice(guard.indexOf("if(typeof window"),guard.indexOf(end)+end.length);
assert.ok(statement.startsWith("if(typeof window")&&statement.endsWith(end));
const origin="http://desktop-isrdren:8800",tail="http://desktop-isrdren.tail3ee007.ts.net:8800";
const fixtures=[["/bo/guests","GUEST-PII-MOCK-CENTER"],["/bo/afterschool-accounts","ACCOUNT-PII-MOCK-CENTER"],["/bo/bills","BILL-PII-MOCK-CENTER"]];
const run=(url,id,frame="null",browser=true)=>runInNewContext(statement,{...(browser?{window:{}}:{}),location:new URL(url),center:{id},self:{origin:frame},URLSearchParams});
test("PAP-2483 exact route and synthetic Center only in local opaque review",()=>{
 for(const [path,id] of fixtures)for(const host of [origin,tail])assert.doesNotThrow(()=>run(host+path,id));
 assert.doesNotThrow(()=>run(origin+"/bo/bills?record=BILL-PII-MOCK-001",fixtures[2][1]));
});
test("PAP-2483 reject wrong host, nonopaque frame, SSR, wrong Center/path and query",()=>{
 for(const [path,id] of fixtures){
  for(const url of ["https://bo.staging.pinohouse.art"+path,origin+path+"/foreign",origin+path+"?centerId="+id,origin+path+"?record=foreign",origin+path+"?record=BILL-PII-MOCK-001&record=BILL-PII-MOCK-001",origin+path+"#foreign"])
   assert.throws(()=>run(url,id),/Local review only/);
  for(const center of fixtures.filter(f=>f[1]!==id).map(f=>f[1]).concat("foreign"))assert.throws(()=>run(origin+path,center),/Local review only/);
  assert.throws(()=>run(origin+path,id,origin),/Local review only/);
  assert.throws(()=>run(origin+path,id,"null",false),/Local review only/);
 }
 for(const [path,id] of fixtures.slice(0,2))assert.throws(()=>run(origin+path+"?record=BILL-PII-MOCK-001",id),/Local review only/);
});
test("PAP-2483 existing exact local review tuples stay unchanged",()=>{
 const old=[["/bo/parents","PARENT-MOCK-CENTER"],["/bo/missions","ASSIGNMENT-MOCK-CENTER"],["/bo/workforce/staffs","STAFF-MOCK-CENTER"],["/bo/running-classes","RC-MOCK-CENTER"],["/bo/running-classes","00000000-0000-7000-8000-000000000002"],["/bo/opening-evidence","00000000-0000-7000-8000-000000000002"],["/bo/opening-evidence/class/00000000-0000-7000-8000-000000000001","00000000-0000-7000-8000-000000000002"],["/bo/opening-evidence/class/00000000-0000-7000-8000-000000000006?centerId=00000000-0000-7000-8000-000000000002","00000000-0000-7000-8000-000000000002"]];
 for(const [path,id] of old){assert.doesNotThrow(()=>run(origin+path,id));assert.throws(()=>run(origin+path,"foreign"),/Local review only/);}
 assert.throws(()=>run(origin+"/bo/opening-evidence/class/00000000-0000-7000-8000-000000000006","00000000-0000-7000-8000-000000000002"),/Local review only/);
});