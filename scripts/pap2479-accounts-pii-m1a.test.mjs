import {test} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
const b=await build({stdin:{contents:'export * from "./app/bo/afterschool-accounts/account-pii-m1-fixture.ts";',resolveDir:process.cwd(),sourcefile:"pap2479-test.ts",loader:"ts"},bundle:true,write:false,platform:"node",format:"esm",logLevel:"silent"});
const {accountPiiM1Page,ACCOUNT_MOCK_CENTER,ACCOUNT_MOCK_SEED,isLocalAccountPiiReview,accountPiiM1Picker,accountPiiM1PickerPhone}=await import("data:text/javascript;base64,"+Buffer.from(b.outputFiles[0].text).toString("base64"));
test("PAP-2479 full fictional mobile, stable identity, no PIN value",()=>{
 const f=accountPiiM1Page(ACCOUNT_MOCK_CENTER),r=f.rows[0];
 assert.equal(f.rows.length,1);assert.equal(f.next,null);assert.equal(r.id,ACCOUNT_MOCK_SEED);assert.equal(r.name,"Nguyễn Phụ Huynh Mẫu");assert.equal(r.maskedPhone,"+84000000000");
 assert.ok(Object.keys(r).filter(k=>/pin/i.test(k)).every(k=>["pinStatus","temporaryPinExpiresAt"].includes(k)));
 assert.ok(!Object.keys(r).some(k=>/password|secret|hash|token|credential/i.test(k)));
 assert.throws(()=>accountPiiM1Page("OTHER-CENTER"));
});
test("PAP-2479 strict local isolated review guard",()=>{
 const origin="http://desktop-isrdren:8800",route="/bo/afterschool-accounts";
 assert.equal(isLocalAccountPiiReview(origin,route,"","","null"),true);
 for(const a of [["https://bo.staging.pinohouse.art",route,"","","null"],[origin,route,"","",origin],[origin,"/bo/parents","","","null"],[origin,route,"?real=1","","null"],[origin,route,"","#test","null"]])assert.equal(isLocalAccountPiiReview(...a),false);
});
test("PAP-2479 exact eligible fictional picker full contact and no credential",()=>{
 const [p]=accountPiiM1Picker(ACCOUNT_MOCK_CENTER);
 assert.notEqual(p.personId,ACCOUNT_MOCK_SEED);
 assert.equal(p.mobile,"+84000000001");
 assert.equal(p.mobileLastFour,null);assert.deepEqual(p.roles,["Parent"]);
 assert.equal(accountPiiM1PickerPhone(ACCOUNT_MOCK_CENTER,p.personId),p.mobile);
 assert.equal(accountPiiM1PickerPhone(ACCOUNT_MOCK_CENTER,"FOREIGN"),null);
 assert.throws(()=>accountPiiM1Picker("FOREIGN"));
 assert.ok(!Object.keys(p).some(k=>/pin|password|secret|token|credential/i.test(k)));
});