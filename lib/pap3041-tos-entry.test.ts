import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {readFileSync} from "node:fs";

test("PAP-3041 Home excludes Classroom, Reception and Station from the initial JS graph",async()=>{
 const {metafile}=await build({entryPoints:["app/prototype/tos-vnext-integration/TosVNextIntegrationClient.tsx"],bundle:true,format:"esm",splitting:true,jsx:"automatic",outdir:"out",write:false,packages:"external",metafile:true});
 const initial=new Set<string>();
 function visit(key:string){
  if(initial.has(key))return;
  initial.add(key);
  for(const edge of metafile.outputs[key].imports){
   if(!edge.external&&edge.kind==="import-statement")visit(edge.path);
  }
 }
 visit("out/TosVNextIntegrationClient.js");
 for(const name of ["Classroom","Reception","Station"]){
  const file="app/components/tos-vnext/TosVNext"+name+".tsx";
  assert.ok(file in metafile.inputs);
  assert.ok(![...initial].some(key=>file in metafile.outputs[key].inputs),name);
 }
});

test("PAP-3041 TV reselect does not reset the active read",()=>{
 const ui=readFileSync("app/components/tos-vnext/TosVNextStation.tsx","utf8");
 const nav=ui.slice(ui.indexOf("const navigate="));
 assert.match(nav,/if\(next===tab\)return;[\s\S]*if\(next==="tv"\)setTvRead/);
});
