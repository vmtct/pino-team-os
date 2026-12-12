import test from "node:test";
import assert from "node:assert/strict";
import {hoProductionModuleKeys} from "./ho-production-navigation";
import {decideHoProductionIngress,safeHoProductionReturnTo,HO_PRODUCTION_ORIGIN} from "./ho-production-admission";
import {catalogPath} from "../app/ho/billing/product-plans/product-plan-native-contract";
const id="01900000-0000-7000-8000-000000000001";
const page="/ho/billing/product-plans";
const env={APP_ENV:"production",HO_PRODUCTION_ADMISSION:"enabled",HO_PRODUCTION_FOUNDER_USER_IDS:id,HO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const request=(p:string,method="GET",headers:Record<string,string>={})=>new Request(HO_PRODUCTION_ORIGIN+p,{method,headers:{host:"ho.pinohouse.art",origin:HO_PRODUCTION_ORIGIN,...headers}});
test("PAP-2706 Product Plans native page stays admitted but Core-incompatible API is denied",()=>{
 for(const [p,method] of [[page,"GET"],[page+"?record="+id+"&tab=history","GET"]]){
  assert.equal(decideHoProductionIngress(request(p,method),env),"application",method+" "+p);
  assert.equal(decideHoProductionIngress(request(p,method),{...env,HO_PRODUCTION_NATIVE_BE:"disabled"}),"deny");
 }
 for(const [p,method] of [[catalogPath,"GET"],[catalogPath+"/"+id,"GET"],[catalogPath+"/"+id,"PATCH"],[catalogPath+"/"+id+"/history?limit=25","GET"],[catalogPath+"/"+id+"/subscriptions","GET"],[page,"POST"],[page+"?record=mock","GET"],[page+"?record="+id+"&tab=bad","GET"],[catalogPath,"PATCH"],[catalogPath+"/"+id+"/history","PATCH"],[catalogPath+"/"+id+"/extra","GET"],[catalogPath+"?centerId="+id,"GET"],["/api/ho/pinoria/worlds","GET"]])assert.equal(decideHoProductionIngress(request(p,method),env),"deny",method+" "+p);
 assert.equal(decideHoProductionIngress(request(catalogPath+"/"+id,"PATCH",{origin:"https://other.invalid"}),env),"deny");
 assert.equal(decideHoProductionIngress(request(catalogPath,"GET",{"next-action":"x"}),env),"deny");
 assert.equal(decideHoProductionIngress(request(page,"GET",{host:"bo.pinohouse.art"}),env),"deny");
 assert.equal(safeHoProductionReturnTo(page+"?record="+id+"&tab=history",false,true),page+"?record="+id+"&tab=history");
 assert.equal(safeHoProductionReturnTo(page,false,false),null);
});

test("PAP-2706 production navigation admits only explicit server-owned native capability, no generic modules",()=>{
 assert.deepEqual(hoProductionModuleKeys(false,false),["centers"]);
 assert.deepEqual(hoProductionModuleKeys(true,false),["centers","users","roles","audits"]);
 assert.deepEqual(hoProductionModuleKeys(false,true),["centers","productPlans"]);
 assert.deepEqual(hoProductionModuleKeys(true,true),["centers","users","roles","audits","productPlans"]);
});
