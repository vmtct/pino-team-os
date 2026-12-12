import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

test("PAP-2515 Staging Guest route selects canonical live composition after M1B",()=>{
 const config=JSON.parse(readFileSync("wrangler.ho-staging.json","utf8"));
 assert.equal(config.vars.APP_ENV,"staging");
 assert.notEqual(config.vars.PAP2487_GUEST_PII_M1_FIXTURE,"1");
 const runtime=readFileSync("app/bo/mytime-guests/MyTimeGuestsRuntime.tsx","utf8");
 assert.match(runtime,/PAP2487_GUEST_PII_M1_FIXTURE!=="1"\)return <BoMyTimeGuestsLive\/>/);
 assert.match(runtime,/await authorizeBoShell/);
 assert.doesNotMatch(readFileSync("wrangler.jsonc","utf8"),/PAP2487_GUEST_PII_M1_FIXTURE/);
});