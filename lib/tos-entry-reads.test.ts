import test from "node:test";
import assert from "node:assert/strict";
import {needsOpeningDetail,guestSessionAvailable} from "./tos-entry-reads";
test("only confirmed unopened classes skip the background evidence read",()=>{
 assert.equal(needsOpeningDetail({dayStatus:null}),false);
 assert.equal(needsOpeningDetail({}),true);
 assert.equal(needsOpeningDetail({dayStatus:{openedAt:"now"}}),true);
});
test("only explicitly enabled staging can probe the guest session",()=>{
 for(const APP_ENV of [undefined,"production","staging"])
 for(const TOS_GUEST_HOUSE_MODE of [undefined,"OFF","GUEST_V1"])
 assert.equal(guestSessionAvailable({APP_ENV,TOS_GUEST_HOUSE_MODE}),APP_ENV==="staging"&&TOS_GUEST_HOUSE_MODE==="GUEST_V1");
});
