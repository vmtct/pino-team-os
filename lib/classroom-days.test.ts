import test from "node:test";
import assert from "node:assert/strict";
import {classDays} from "./classroom-days";
test("Five classroom dates follow selection across the year and leap day",()=>{
 const days=classDays("2026-12-30");
 assert.equal(days.length,5);
 assert.equal(days[4]?.iso,"2027-01-01");
 for(const d of days)assert.equal(classDays(d.iso)[2]?.iso,d.iso);
 assert.equal(classDays("2028-03-01")[1]?.iso,"2028-02-29");
 assert.deepEqual(classDays("2026-02-29"),[]);
});
