import assert from "node:assert/strict";
import {test} from "node:test";
import {directory,searchReviewDirectory,addReviewMember} from "./pap2917-pathway-review-directory";
test("R6 search is accent insensitive and global to fixture categories",()=>{
 assert.equal(searchReviewDirectory(" bao an ")[0]?.kind,"Học viên");
 assert.equal(searchReviewDirectory("khanh linh")[0]?.kind,"Lead");
 assert.equal(searchReviewDirectory("ngoc vy")[0]?.kind,"MyTime");
 assert.equal(searchReviewDirectory("ngoc vy")[0]?.age,null);
 assert.equal(searchReviewDirectory("gia huy")[0]?.gender,"Nam");
 assert.deepEqual(searchReviewDirectory(""),[]);
 assert.deepEqual(searchReviewDirectory("not found"),[]);
});
test("Roster addition is deduplicated and refuses unknown identities",()=>{
 const ids=directory.slice(0,4).map(p=>p.id);
 assert.equal(addReviewMember(ids,ids[0]),ids);
 assert.equal(addReviewMember(ids,"not-existing"),ids);
 for(const q of ["bao an","khanh linh","ngoc vy"]){const next=addReviewMember(ids,searchReviewDirectory(q)[0].id);assert.equal(next.length,5);assert.equal(addReviewMember(next,next[4]),next);}
 assert.equal(searchReviewDirectory("minh anh")[0]?.id,"ph-1");
});
