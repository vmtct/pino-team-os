import {test} from "node:test";
import assert from "node:assert/strict";
import {tvAvatarViewport} from "./pap1380-house-avatar-viewport";
test("House square clips an equal 105 units on the top and bottom without changing Loadout coordinates",()=>{
 const view=tvAvatarViewport(true);assert.deepEqual(view,{viewBox:"0 105 270 270",width:480,height:480});
 const [x,y,w,h]=view.viewBox.split(" ").map(Number);assert.equal(x,0);assert.equal(w,h);assert.equal(y,480-y-h);assert.equal(view.width,view.height);
});
test("Arrival/Welcome keeps the complete 9:16 viewport",()=>assert.deepEqual(tvAvatarViewport(false),{viewBox:"0 0 270 480",width:"100%",height:"100%"}));
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {TvPresenceAvatarSprite} from "../app/pinoria-tv/tv-presence-avatar";
import {StudentHouseProjectedWearingSprite} from "../app/components/tos-vnext/StudentHouseWearingSprite";
import type {GiftWearing} from "./pap2768-student-house-async-review";
import {readFileSync} from "node:fs";
test("both avatar renderers use square only for House and preserve canonical layer transform",()=>{
 const transform="translate(135 249.6) rotate(7) scale(0.8)";
 const frame={fingerprint:"test",layers:[{slot:"HAIR" as const,src:"/pinoria/char-base.png",x:135,y:249.6,scale:.8,rotation:7,opacity:1,imageX:-135,imageY:-240,width:270,height:480}]};
 const wearing={selfId:"qa",version:1,slots:{}} as GiftWearing;
 const layers=[{key:"hair",slot:"HAIR" as const,itemId:"qa",src:"/pinoria/char-base.png",x:135,y:249.6,scale:.8,rotation:7,opacity:1}];
 for(const square of [false,true]){
  const htmls=[renderToStaticMarkup(createElement(TvPresenceAvatarSprite,{frame,houseSquare:square})),renderToStaticMarkup(createElement(StudentHouseProjectedWearingSprite,{wearing,layers,houseSquare:square}))];
  for(const html of htmls){
   assert.ok(html.includes('viewBox="'+tvAvatarViewport(square).viewBox+'"'));
   assert.ok(html.includes('transform="'+transform+'"'));
   assert.equal(html.includes('data-house-square="true"'),square);
  }
 }
});
test("gift card transparency is on background, not card children",()=>{
 const css=readFileSync(new URL("../app/pinoria-tv/dressing-avatar-scene.module.css",import.meta.url),"utf8");
 const card=css.match(/\.card\{([^}]+)\}/)?.[1]??"";
 assert.match(card,/background:color-mix\(in srgb,var\(--tos-color-warm-surface\) 50%,transparent\)/);
 assert.doesNotMatch(card,/(?:^|;)opacity:/);
});

test("PAP-2915 House enlargement preserves the mesh foot marker at every depth",()=>{
 const css=readFileSync(new URL("../app/pinoria-tv/ambient-house.module.css",import.meta.url),"utf8");
 const factor=Number(css.match(/--house-avatar-size:\s*([\d.]+)/)?.[1]);
 assert.equal(factor,1.4);
 assert.ok(css.includes("translateY(calc((var(--house-avatar-size) - 1) * 100% * 37 / 540))"));
 assert.ok(css.includes("scale(var(--house-avatar-size))"));
 for(const y of [0,469,807,885,1080]){
   const height=1920*.0855*115/164, depth=.72+.28*y/1080;
   const pad=height*depth*37/540;
   const before=y+height/2-pad;
   const after=y+height/2+(factor-1)*pad-factor*pad;
   assert.ok(Math.abs(before-after)<1e-6);
 }
});

test("shared live adapters exclude calibration and preserve canonical contain image geometry",()=>{
 const base={x:135,y:240,scale:1,rotation:0,opacity:.35,src:"/calibration.png"};
 const face={...base,opacity:1,src:"/open.png"};
 const frame={fingerprint:"r1",layers:[{...base,slot:"CHAR_BASE" as const,imageX:-135,imageY:-240,width:270,height:480},{...face,slot:"FACE" as const,imageX:-120,imageY:-120,width:240,height:240}]};
 const wearing={selfId:"qa",version:1,slots:{}} as GiftWearing;
 const layers=[{...base,key:"base",slot:"CHAR_BASE" as const,itemId:null},{...face,key:"face",slot:"FACE" as const,itemId:"qa"}];
 const tv=renderToStaticMarkup(createElement(TvPresenceAvatarSprite,{frame}));
 const gift=renderToStaticMarkup(createElement(StudentHouseProjectedWearingSprite,{wearing,layers}));
 assert.match(tv,/data-character-state="canonical-self"/);
 assert.match(gift,/data-canonical-wearing="qa"/);
 for(const html of [tv,gift]){assert.match(html,/pinoria-shared-avatar/);assert.doesNotMatch(html,/calibration\.png|data-wearing-slot="CHAR_BASE"/);assert.match(html,/href="\/open\.png"/);}
 assert.match(tv,/width="240" height="240" preserveAspectRatio="xMidYMid meet"/);
 assert.match(gift,/width="270" height="480" preserveAspectRatio="xMidYMid meet"/);
 const preview=renderToStaticMarkup(createElement(StudentHouseProjectedWearingSprite,{wearing,layers,includeCalibrationReference:true}));
 assert.match(preview,/data-wearing-slot="CHAR_BASE"/);
});
