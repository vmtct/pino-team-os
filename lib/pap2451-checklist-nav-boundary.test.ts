import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createElement,useContext} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {ChecklistNavContext,ChecklistNavProvider} from "../app/ho/checklist/ChecklistNavContext";

test("Checklist navigation provider preserves the default and explicit visibility",()=>{
 const Probe=()=>createElement("span",null,String(useContext(ChecklistNavContext)));
 assert.equal(renderToStaticMarkup(createElement(Probe)),"<span>false</span>");
 for(const enabled of [true,false]){
  assert.equal(renderToStaticMarkup(createElement(ChecklistNavProvider,{enabled},createElement(Probe))), "<span>"+enabled+"</span>");
 }
});

test("HO server layout renders a named client component, not a property on a client reference",()=>{
 const layout=readFileSync("app/ho/layout.tsx","utf8");
 const provider=readFileSync("app/shared/checklist/ChecklistNavContext.tsx","utf8");
 assert.match(provider,/^"use client";/);
 assert.match(provider,/export function ChecklistNavProvider/);
 assert.match(provider,/<ChecklistNavContext\.Provider value=\{enabled\}/);
 assert.match(layout,/import \{ChecklistNavProvider\} from "\.\/checklist\/ChecklistNavContext"/);
 assert.match(layout,/configuredChecklistRuntime\(env\)\?Boolean\(await readHoChecklistAdmissionForRender\(\)\):Boolean\(configuredChecklistStage\(env\)\)/);
 assert.match(layout,/<ChecklistNavProvider enabled=\{checklistVisible\}>\{children\}<\/ChecklistNavProvider>/);
 assert.doesNotMatch(layout,/ChecklistNavContext\.Provider/);
 assert.match(layout,/await authorizeHoShellForRender\(\)/);
 assert.ok(layout.indexOf("await authorizeHoShellForRender()")<layout.indexOf("<ChecklistNavProvider"));
});
