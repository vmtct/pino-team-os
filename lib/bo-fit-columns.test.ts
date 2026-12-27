import test from "node:test";
import assert from "node:assert/strict";
import {fitColumns} from "./bo-fit-columns";
test("preserve identity, narrow fields and wide screens",()=>{
 const cols=[{key:"name",w:230},{key:"code",w:88},{key:"title",w:300}];
 assert.equal(fitColumns(cols,"name",700).size,0);
 assert.equal(fitColumns(cols,"name",0).size,0);
 const small=fitColumns(cols,"name",400);
 assert.equal(small.has("name"),false);
 assert.equal(small.get("code"),88);
 assert.equal(small.get("title"),148);
 assert.equal(fitColumns(cols,"name",513).get("title"),200);
});
