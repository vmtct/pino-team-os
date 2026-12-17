import test from "node:test";
import assert from "node:assert/strict";
import {missionTagVisualLabel,missionTagVisualizationDefinition,missionTagVisualizationQuery} from "./MissionTagReadOnlyPresentation";
test("read-only tag is present only in list and detail, not drawer or controls",()=>{
 const d=missionTagVisualizationDefinition;
 const field=d.fields.find(f=>f.key==="tagIds");
 assert.ok(field?.readOnly);
 assert.equal(field?.capabilities?.inlineEdit,false);
 assert.equal(field?.capabilities?.filter,false);
 assert.ok(d.table.columns.some(c=>c.field==="tagIds"));
 assert.ok(d.detail.overview.sections.some(s=>s.fields.includes("tagIds")));
 assert.ok(d.drawer.sections.every(s=>!s.fields.some(f=>String(f)==="tagIds")));
 assert.ok(missionTagVisualizationQuery.visible.includes("tagIds"));
});
test("empty, denied, unavailable and loading differ",()=>{
 const labels=[missionTagVisualLabel({kind:"ready",tags:[]}),missionTagVisualLabel({kind:"denied"}),missionTagVisualLabel({kind:"unavailable"}),missionTagVisualLabel({kind:"loading"})];
 assert.equal(new Set(labels).size,4);
});