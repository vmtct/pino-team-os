import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(new URL("../app/bo/workforce/timekeeping/BoCheckInEvidenceRuntimeHost.tsx",import.meta.url),"utf8");
test("host resets scope and page selection on every request key",()=>{assert.match(src,/key=\{JSON\.stringify\(\[props\.centerId,props\.workDate\]\)\}/);assert.match(src,/JSON\.stringify\(\[scope\.centerId,scope\.workDate,scope\.page,scope\.limit,revision\]\)/);assert.match(src,/key=\{evidenceRequestKey\(scope,revision\)\}/);assert.match(src,/useState<Selection>\(null\)/);assert.match(src,/if\(result\?\.state==="ready"&&page>last\)/);});
test("host cancels on unmount and never shows fallback records",()=>{assert.match(src,/new AbortController\(\)/);assert.match(src,/return\(\)=>controller\.abort\(\)/);assert.match(src,/if\(!controller\.signal\.aborted\)setResult/);assert.match(src,/data=\{result\?\.data\?\?null\}/);assert.doesNotMatch(src,/createCheckInEvidenceFixture|localStorage|sessionStorage/);});
