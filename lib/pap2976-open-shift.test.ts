import test from "node:test";
import assert from "node:assert/strict";
import {openShiftDestination} from "./pap2976-open-shift";
const id="01234567-1234-7123-8123-000000000001";
const center={id,displayName:"Cơ sở B"};
test("Open shift links only to the exact authorized Center and re-enters Today",()=>{
  assert.deepEqual(openShiftDestination(id,[{...center,id:"other"},center]),{
    label:"Cơ sở B",href:"/tos/shift/today?centerId="+id
  });
});
test("Missing, duplicate or malformed Center never offers a shortcut",()=>{
  assert.equal(openShiftDestination(id),null);
  assert.equal(openShiftDestination(id,[{...center,id:"other"}]),null);
  assert.equal(openShiftDestination(id,[center,center]),null);
  assert.equal(openShiftDestination(id,[{...center,displayName:" "}]),null);
  assert.equal(openShiftDestination("../",[ {...center,id:"../"} ]),null);
});
