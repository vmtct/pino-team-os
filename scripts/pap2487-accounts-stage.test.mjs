import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildSync} from "esbuild";
const {outputFiles}=buildSync({entryPoints:["app/bo/afterschool-accounts/account-pii-m1-fixture.ts"],bundle:true,platform:"node",format:"esm",write:false});
const {isAccountPiiStageLocation,accountPiiM1Page,ACCOUNT_MOCK_CENTER}=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].text).toString("base64"));
test("only exact authenticated stage location with canonical Center can host review",()=>{
 const origin="https://bo.staging.pinohouse.art",path="/bo/afterschool-accounts",id="00000000-0000-7000-8000-000000000001";
 assert.equal(isAccountPiiStageLocation(origin,path,"","",id),true);
 for(const a of [["https://bo.pinohouse.art",path,"","",id],[origin,"/bo/parents","","",id],[origin,path,"?preview=1","",id],[origin,path,"","#x",id],[origin,path,"","",ACCOUNT_MOCK_CENTER]])assert.equal(isAccountPiiStageLocation(...a),false);
 assert.throws(()=>accountPiiM1Page(id));assert.equal(accountPiiM1Page(ACCOUNT_MOCK_CENTER).rows.length,1);
});
test("pilot route stays native; isolated review retains scoped directory and picker checks",()=>{
 const page=readFileSync("app/bo/afterschool-accounts/page.tsx","utf8"),entry=readFileSync("app/bo/afterschool-accounts/AccountPiiStagingEntry.tsx","utf8"),view=readFileSync("app/bo/afterschool-accounts/AfterschoolAccounts.tsx","utf8"),picker=readFileSync("app/bo/afterschool-accounts/PersonActivationDrawer.tsx","utf8");
 assert.match(page,/return <AfterschoolAccounts \/>/);assert.doesNotMatch(page,/PAP2487_ACCOUNTS_PII_M1_FIXTURE|AccountPiiStagingEntry|stagePiiReview|localPiiReview/);
 assert.match(entry,/actor\.userId!==actorId/);assert.match(entry,/await canOpenAfterschoolAccounts\(selected,ctl\.signal,active\.transport\)/);assert.match(entry,/scopeCenterId===selected/);assert.match(entry,/current\.userId!==actorId/);assert.doesNotMatch(entry,/method:"POST"|temporaryPin|localStorage|sessionStorage/);
 assert.match(view,/stagePiiReview\.centerId!==selection\?\.selected/);assert.match(view,/stagePiiReview\?\.canOpenPicker/);assert.match(view,/!preview && Boolean\(stagingUser/);assert.match(picker,/if \(preview \|\| !selectedOption/);assert.match(picker,/disabled=\{preview \|\|/);
});
