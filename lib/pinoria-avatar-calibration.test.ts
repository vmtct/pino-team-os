import test from "node:test";
import assert from "node:assert/strict";
import {avatarItemGeometry,AVATAR_CONTAIN_BOX,AVATAR_ORIGIN} from "./pinoria-avatar-calibration";
test("gift SVG contain and decoded normal / BO geometry agree for portrait, square and landscape",()=>{
 for(const size of [{width:540,height:540},{width:1080,height:1920},{width:300,height:100}]){
  const p={positionX:.003,positionY:-.052},decoded=avatarItemGeometry(p,size)!,box=avatarItemGeometry(p)!;
  const fit=Math.min(box.width/size.width,box.height/size.height);
  assert.equal(decoded.x,box.x);assert.equal(decoded.y,box.y);
  assert.ok(Math.abs(decoded.imageX-(AVATAR_CONTAIN_BOX.imageX+(box.width-size.width*fit)/2))<1e-9);
  assert.ok(Math.abs(decoded.imageY-(AVATAR_CONTAIN_BOX.imageY+(box.height-size.height*fit)/2))<1e-9);
  assert.equal(decoded.width,size.width*fit);assert.equal(decoded.height,size.height*fit);
 }
 assert.equal(AVATAR_ORIGIN.y,249.60000000000002);
});
