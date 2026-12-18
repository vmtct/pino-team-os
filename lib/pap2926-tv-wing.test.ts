import test from "node:test";
import assert from "node:assert/strict";
import {isTvWing} from "./pap2926-tv-wing";

test("only verified wing media in the correct slot gets motion",()=>{
  const sha="e2f72e8b207d49287054d510b32fcaf8b67e32377ba9c1d02cede7c5ed0b326c";
  assert.ok(isTvWing("BACK",sha));
  assert.equal(isTvWing("HEADWEAR",sha),false);
  assert.equal(isTvWing("BACK","0".repeat(64)),false);
});
