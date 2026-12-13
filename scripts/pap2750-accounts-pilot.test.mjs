import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
test("PAP-2750: normal BO Accounts route never supplies fixture props",()=>{
 const page=read("app/bo/afterschool-accounts/page.tsx");
 assert.match(page,/dynamic="force-dynamic"/);
 assert.match(page,/return <AfterschoolAccounts \/>/);
 assert.doesNotMatch(page,/PAP2487_ACCOUNTS_PII_M1_FIXTURE|AccountPiiStagingEntry|stagePiiReview|localPiiReview/);
});
test("PAP-2750: original BO native session and directory Center fences stay intact",()=>{
 const layout=read("app/bo/layout.tsx"),view=read("app/bo/afterschool-accounts/AfterschoolAccounts.tsx");
 assert.match(layout,/await authorizeBoShell\(requestHeaders, env\)/);
 assert.match(view,/return <ScopedAccounts key=\{selection.selected\} centerId=\{selection.selected\}/);
 assert.match(view,/data\?\.scopeCenterId !== centerId/);
 assert.match(view,/fetch\("\/api\/bo\/identity\/afterschool-users\?"/);
 assert.match(view,/actionsEnabled = !preview && Boolean\(stagingUser && result && !error\)/);
});
