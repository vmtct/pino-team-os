import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalBoPostReview} from "../app/bo/piner-posts/post-preview-query";
test("only exact canonical sandbox BO review may mount the native synthetic session",()=>{
 for(const origin of ["http://desktop-isrdren:8800","http://desktop-isrdren.tail3ee007.ts.net:8800","http://192.168.1.6:8800"]){
  assert.equal(canonicalBoPostReview(origin,"null","/bo/piner-posts",""),true);
  assert.equal(canonicalBoPostReview(origin,"null","/bo/piner-posts","?record=POST-MOCK-001"),true);
  for(const search of ["?m1Preview=1","?record=POST-MOCK-002","?record=POST-MOCK-001&tab=media","?record=POST-MOCK-001&record=POST-MOCK-001","?centerId=CENTER-MOCK-001"])assert.equal(canonicalBoPostReview(origin,"null","/bo/piner-posts",search),false);
  assert.equal(canonicalBoPostReview(origin,origin,"/bo/piner-posts",""),false);
  assert.equal(canonicalBoPostReview(origin,"null","/ho/content/post-approval",""),false);
 }
 for(const origin of ["https://bo.staging.pinohouse.art","http://127.0.0.1:8800","http://desktop-isrdren:8801","http://example.invalid:8800"])assert.equal(canonicalBoPostReview(origin,"null","/bo/piner-posts",""),false);
});
test("BO-only canonical artifact and preview guard stay isolated from the real page",()=>{
 const read=(p:string)=>readFileSync(new URL(p,import.meta.url),"utf8");
 const build=read("../scripts/build-native-m1-post.mjs"),entry=read("../scripts/native-m1-local/post-entry.tsx"),preview=read("../app/bo/content/posts/BoPostSubmitShell.tsx"),page=read("../app/bo/piner-posts/page.tsx");
 assert.match(build,/PINO_M1_POST_BO_ONLY==="1"\?\["bo"\]/);
 assert.match(build,/reviewUrl:"http:\/\/desktop-isrdren:8800"\+route/);
 assert.match(entry,/canonicalBoPostReview\(location.origin,self.origin,route,location.search\)/);
 assert.match(preview,/canonicalBoPostReview\(location.origin,self.origin,location.pathname,location.search\)/);
 assert.doesNotMatch(page,/BoPostSubmitShell|canonicalBoPostReview|createPostPreviewSession/);
});
