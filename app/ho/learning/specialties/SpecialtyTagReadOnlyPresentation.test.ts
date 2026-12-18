import test from "node:test";
import assert from "node:assert/strict";
import {specialtyTagVisualizationDefinition as d,specialtyTagVisualizationQuery as q,specialtyTagLabel} from "./SpecialtyTagReadOnlyPresentation";
import {specialtyDefinition} from "./schema";
test("central Global Tag separate from legacy Tag and only in list and detail",()=>{
 const f=d.fields.find(x=>x.key==="globalTagIds");
 assert.ok(f?.readOnly);assert.equal(f?.capabilities.filter,false);assert.equal(f?.capabilities.inlineEdit,false);
 assert.ok(q.visible.includes("globalTagIds"));
 assert.ok(d.detail.overview.sections.some(s=>s.fields.includes("globalTagIds")));
 assert.ok(d.drawer.sections.every(s=>!s.fields.some(f=>String(f)==="globalTagIds")));
 assert.deepEqual(d.fields.find(f=>f.key==="tagView"),specialtyDefinition.fields.find(f=>f.key==="tagView"));
 assert.deepEqual(d.table.filters,specialtyDefinition.table.filters);
});
test("explicit display states",()=>{
 const a=[specialtyTagLabel({kind:"ready",tags:[]}),specialtyTagLabel({kind:"loading"}),specialtyTagLabel({kind:"denied"}),specialtyTagLabel({kind:"unavailable"})];
 assert.equal(new Set(a).size,4);
});