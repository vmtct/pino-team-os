import fs from "node:fs";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import catalogue from "file:///D:/pino-work/PAP3153-quote-wizard-m1a/apps/quote-online/canon/family-catalogue.mjs";
import {familyQuote,FAMILY_VERSION} from "file:///D:/pino-work/PAP3153-quote-wizard-m1a/apps/quote-online/canon/family-policy.mjs";
const root="D:/pino-work/PAP3153-quote-wizard-m1a/apps/quote-online/canon/";
const source={"quote-manager.mjs":"87089f11e3f6ada7a6e092cba04940a30edcc41cc4469dd43fe8000edc941811","family-catalogue.mjs":"abf6f7df547dc49e06fcbf346d7020a544b46adf7918ff737b29e8d8622e55e7","family-policy.mjs":"9a869d21f643b42ec7937b75fe64607d73c11d8d9ebdad3e19295cfa6b60d0b4","commercial-policy.mjs":"03f178c49e0a7a9d3eb89204a2c9b20dd6bb529a421bf1089f9917a73bdc578a","payment-policy.js":"e2c8e8d49a40cea8fef3df7f87867efaa0486973f960a24c103d3fa548f28be0","course-schedule.js":"8b0abe6a4647967de0c4a007df6cbd573e3d030f24f944f6cb4f8e5406192637"};
for(const [n,h] of Object.entries(source))assert.equal(createHash("sha256").update(fs.readFileSync(root+n)).digest("hex"),h,n);
const ac=catalogue.filter(x=>x.program==="AC"),paths=[...new Set(ac.map(x=>x.groupId))].map(id=>({id,name:ac.find(x=>x.groupId===id).group,courses:ac.filter(x=>x.groupId===id).sort((a,b)=>a.position-b.position).map(x=>({id:x.id,position:x.position,name:x.name}))}));
const amounts={},opts=["1:1","2:1","2:2","4:1","4:2","4:4"],base="2026-12-28";
const project=q=>({total:q.total,listPrice:q.listPrice,baseSavings:q.baseSavings,familySavings:q.familySavings,schedule:q.schedule.map(x=>({amount:x.amount,offsetDays:(Date.parse(x.due)-Date.parse(base))/86400000}))});
function gen(keys){if(keys.length){const inputs=keys.map((k,i)=>{const [courseCount,installments]=k.split(":").map(Number);return {id:"L"+i,program:"AC",courseIds:paths[0].courses.map(x=>x.id),position:1,courseCount,installments,earlyRenewal:false}});const calc=familyQuote({learners:inputs,firstDue:base,asOf:base});amounts[keys.join("|")]=project(calc);
for(const path of paths)for(let pos=1;pos<=4;pos++){const varied=inputs.map(x=>({...x,position:Math.min(pos,5-x.courseCount),courseIds:path.courses.map(c=>c.id)}));assert.deepEqual(project(familyQuote({learners:varied,firstDue:base,asOf:base})),project(calc));}}
if(keys.length<3)for(const o of opts)gen([...keys,o])}gen([]);
fs.writeFileSync("app/prototype/tos-vnext-integration/quote-review-expanded-fixtures.json",JSON.stringify({version:FAMILY_VERSION,source,paths,amounts},null,2)+"\n");
console.log("PASS",paths.length,"paths",Object.keys(amounts).length,"canonical family snapshots; path/position parity");
