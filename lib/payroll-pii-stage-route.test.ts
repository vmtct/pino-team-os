import test from "node:test";
import assert from "node:assert/strict";
import {parsePayrollPiiStageLocation,parsePayrollPiiStageRoute,PAYROLL_PII_STAGE_HOST as H,PAYROLL_PII_STAGE_PERIOD as P,PAYROLL_PII_STAGE_STAFF as S,PAYROLL_PII_STAGE_DAY as D} from "./payroll-pii-stage-route";
const A="0199f001-0000-7000-8000-000000000001",B="0199f001-0000-7000-8000-000000000002";
const URL_ROOT="https://"+H+"/bo/payroll-periods";
const ENV={APP_ENV:"staging",BO_UI_ONLY:"enabled",PAP2487_PAYROLL_PII_M1_FIXTURE:"1"};
const make=(query:Readonly<Record<string,string|undefined>>={})=>new URL(URL_ROOT+"?"+new URLSearchParams(Object.entries(query).filter((entry):entry is [string,string]=>entry[1]!==undefined)));
test("exact stage server mode and root or scoped synthetic navigation",()=>{
 for(const q of [{},{centerId:A},{centerId:A,record:P,tab:"overview"},{centerId:A,record:P,tab:"settlements",incomeDrawer:S},{centerId:A,record:P,incomeStaff:S,tab:"specialized",incomeDay:D,fromSettlement:"1"}]){
  assert.ok(parsePayrollPiiStageRoute(make(q),H,ENV,A));
 }
});
test("default-off, Production, wrong shell mode, wrong request host",()=>{
 for(const env of [{},{...ENV,APP_ENV:"production"},{...ENV,BO_UI_ONLY:"disabled"},{...ENV,PAP2487_PAYROLL_PII_M1_FIXTURE:"0"}]){
  assert.equal(parsePayrollPiiStageRoute(make(),H,env),null);
 }
 for(const host of [null,"bo.pinohouse.art",H+":443",H+"."]){assert.equal(parsePayrollPiiStageRoute(make(),host,ENV),null);}
});
test("wrong origin, route, fragment or URL credentials",()=>{
 for(const u of ["http://"+H+"/bo/payroll-periods","https://bo.pinohouse.art/bo/payroll-periods",URL_ROOT+"/foreign",URL_ROOT+"#x","https://fake@"+H+"/bo/payroll-periods","https://"+H+":8443/bo/payroll-periods"]){
  assert.equal(parsePayrollPiiStageLocation(new URL(u),A),null);
 }
});
test("duplicate keys, foreign IDs, unrecognized keys and invalid selected Center",()=>{
 for(const q of ["centerId="+A+"&centerId="+A,"record="+P+"&record="+P,"preview=1","centerId="+B,"record=foreign","record="+P+"&incomeStaff="+B,"record="+P+"&incomeDrawer="+B,"record="+P+"&tab=foreign","centerId="]){
  assert.equal(parsePayrollPiiStageLocation(new URL(URL_ROOT+"?"+q),A),null,q);
 }
 assert.equal(parsePayrollPiiStageLocation(make(),"invalid"),null);
});
test("mixed or incomplete subroute tuples rejected",()=>{
 for(const q of [{incomeStaff:S},{tab:"overview"},{record:P,incomeStaff:S,incomeDrawer:S},{record:P,incomeDrawer:S,tab:"overview"},{record:P,incomeDrawer:S,tab:"settlements",incomeDay:D},{record:P,incomeDay:D},{record:P,fromSettlement:"1"},{record:P,incomeStaff:S,incomeDay:"2026-11-21"},{record:P,incomeStaff:S,tab:"settlements"},{record:P,incomeStaff:S,incomeDay:D,fromSettlement:"0"}]){
  assert.equal(parsePayrollPiiStageLocation(make(q),A),null,JSON.stringify(q));
 }
});
