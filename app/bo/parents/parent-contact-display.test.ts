import test from "node:test";
import assert from "node:assert/strict";
import {parseParentContactDisplay} from "./parent-contact-display";
test("PAP-2476 contact display accepts only canonical typed linked contact",()=>{
 const phone={state:"AVAILABLE",type:"PHONE",value:"+84000000000"},email={state:"AVAILABLE",type:"EMAIL",value:"fixture@example.invalid"};
 assert.deepEqual(parseParentContactDisplay(phone,"PHONE"),phone);
 assert.deepEqual(parseParentContactDisplay(email,"EMAIL"),email);
 assert.equal(parseParentContactDisplay(phone,"EMAIL"),null);
 for(const raw of [null,undefined,"+84000000000",[],{...phone,value:"••••123"},{...phone,extra:"private"},
  {...email,value:"fixture@@example.invalid"},{...email,value:"Fixture@example.invalid"},
  {...email,value:"fixture@example.invalid\n"},{...email,value:"*fixture@example.invalid"}])assert.equal(parseParentContactDisplay(raw),null);
});
