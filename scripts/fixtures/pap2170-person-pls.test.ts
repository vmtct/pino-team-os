import {test} from "node:test";import assert from "node:assert/strict";
import {PLS_REVIEW_IDS,personSchema,personPlsPreviewSchema,READ} from "../../app/ho/system/people/schema";
import {eventRows,reviewPeople,readFixture} from "./pap2170-person-pls-fixture";
import {composeTabs} from "../../lib/workspace-schema";
test("PLS amendment is separate from live Person and keeps history after PLS",()=>{
 assert.equal(personSchema.detail.businessTabs.length,0);
 assert.equal(personSchema.detail.overview.sections.some(s=>s.fields.includes("plsBalance" as never)),false);
 assert.deepEqual(composeTabs(personPlsPreviewSchema).map(t=>t.id),["overview","pls-logs","history"]);
 assert.equal(personPlsPreviewSchema.capabilities.read,READ);
 assert.equal(personPlsPreviewSchema.capabilities.create,undefined);
});
test("fixture is Person-owned, positive/zero/unknown never conflated",()=>{
 assert.equal(reviewPeople.length,3);assert.equal(reviewPeople[0].plsBalance,eventRows.at(-1)?.balanceAfter);
 assert.equal(reviewPeople[1].plsBalance,0);assert.equal(reviewPeople[1].avatarId,null);
 assert.equal(reviewPeople[2].plsBalance,null);assert.deepEqual(readFixture(PLS_REVIEW_IDS[1]),{state:"available",rows:[]});
 assert.deepEqual(readFixture(PLS_REVIEW_IDS[2]),{state:"unknown"});assert.deepEqual(readFixture("other-person"),{state:"unknown"});
 let total=0;for(const row of eventRows){total+=Number(row.delta);assert.equal(row.balanceAfter,total)}
 assert.ok(eventRows.length>8);assert.ok(eventRows.some(r=>r.center===null));
});
