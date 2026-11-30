import test from "node:test";
import assert from "node:assert/strict";
import {reorderChecklistItems} from "../app/bo/running-classes/checklist-reorder.ts";

test("drag down inserts after target and drag up inserts before target",()=>{
 const ids=["a","b","c","d"];
 assert.deepEqual(reorderChecklistItems(ids,"a","c"),["b","c","a","d"]);
 assert.deepEqual(reorderChecklistItems(ids,"d","b"),["a","d","b","c"]);
 assert.deepEqual(ids,["a","b","c","d"]);
});
test("adjacent keyboard reorder preserves membership and order elsewhere",()=>{
 const ids=["a","b","c"];
 assert.deepEqual(reorderChecklistItems(ids,"b","a"),["b","a","c"]);
 assert.deepEqual(reorderChecklistItems(ids,"b","c"),["a","c","b"]);
});
test("same row, foreign ID, empty or invalid duplicate input is a no-op",()=>{
 const ids=["a","b"];
 assert.equal(reorderChecklistItems(ids,"a","a"),ids);
 assert.equal(reorderChecklistItems(ids,"foreign","a"),ids);
 assert.equal(reorderChecklistItems(ids,"a","foreign"),ids);
 const empty:string[]=[];assert.equal(reorderChecklistItems(empty,"a","b"),empty);
 const invalid=["a","a","b"];assert.equal(reorderChecklistItems(invalid,"a","b"),invalid);
});
