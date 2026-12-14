import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("PAP-2768 async native Station is opt-in, closes terminal turn and has no success UI",()=>{
 const s=readFileSync("app/components/tos-vnext/StationHouseGift.tsx","utf8");
 assert.match(s,/asyncWearing&&turn.status!=="OPEN"/);
 assert.match(s,/presentation\?:"ASYNC_WEARING"/);
 assert.match(s,/Đang gửi yêu cầu/);
 assert.match(s,/Avatar sẽ tự cập nhật trang bị/);
 assert.doesNotMatch(s,/fetch\(|localStorage|sessionStorage|\/api\//);
});
test("PAP-2768 async TV uses only offers, independent Wearing and exact viewer scope",()=>{
 const s=readFileSync("app/components/tos-vnext/StudentHouseAsyncReview.tsx","utf8");
 assert.match(s,/viewer.centerId!==review.fixture.centerId/);
 assert.match(s,/viewer.visitId!==review.fixture.visitId/);
 assert.match(s,/renderAmbient\(asyncGiftAmbientWearing\(review\)\)/);
 assert.match(s,/<DressingAvatarScene name=\{review.fixture.learnerName\} items=\{items\}\/>/);
 assert.doesNotMatch(s,/giftReceipt=|CONFIRMED|<button|fetch\(|localStorage|sessionStorage/);
});
