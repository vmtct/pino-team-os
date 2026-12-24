import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {dirname,join,resolve,sep} from "node:path";

test("BO and shared modules have no direct import from HO pages",()=>{
 const violations:string[]=[];
 function visit(dir:string){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
   const path=join(dir,entry.name);
   if(entry.isDirectory()){visit(path);continue}
   if(!/\.[jt]sx?$/.test(path))continue;
   const source=readFileSync(path,"utf8");
   for(const [,spec] of source.matchAll(/(?:\bfrom\s*|\b(?:import|require)\s*\(?\s*)["']([^"']+)["']/g)){
    if(!spec.startsWith(".")&&!spec.startsWith("@/"))continue;
    const target=spec.startsWith("@/")?resolve(spec.slice(2)):resolve(dirname(path),spec);
    if(target.startsWith(resolve("app/ho")+sep))violations.push(path+" -> "+spec);
   }
  }
 }
 visit("app/bo");
 visit("app/shared");
 assert.deepEqual(violations,[]);
});
