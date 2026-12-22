import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {projectTvSceneContext,sceneEquipmentLayers} from "./pap2915-tv-scene-context";
import type {PresenceExperience} from "../app/pinoria-tv/presence-contract";
const denied={name:false,path:false,room:false,companion:false,pls:false,fruit:false,highlight:false};
const allowed={name:true,path:true,room:true,companion:true,pls:true,fruit:true,highlight:true};
const scene={kind:"departure" as const,name:"QA Piner",actorType:"LEARNER" as const,occurredAt:"2026-12-17T10:00:00Z"};
const experience={path:{displayName:"Path QA"},learningSpace:{displayName:"Room QA"},companion:{species:{displayName:"Companion QA"}},resources:{plsBalance:12,fruitBalance:0}} as PresenceExperience;
test("current privacy policy suppresses all private values, including previously enqueued name",()=>{
 assert.deepEqual(projectTvSceneContext(scene,experience,denied),{salutation:"Hẹn gặp lại!",name:null,message:null,details:[]});
});
test("departure displays only authorized canonical values and never fabricates highlights",()=>{
 const full=projectTvSceneContext(scene,experience,allowed);
 assert.equal(full.name,"QA Piner");
 assert.equal(full.salutation,"Hẹn gặp lại,");
 assert.deepEqual(full.details.map(x=>x.value),["12","0"]);
 assert.deepEqual(projectTvSceneContext(scene,null,allowed).details,[]);
});
test("staff welcome uses event time; learner arrival does not reveal resources",()=>{
 const arrival={...scene,kind:"arrival" as const};
 assert.deepEqual(projectTvSceneContext(arrival,experience,allowed).details.map(x=>x.label),["Hành trình","Hộ linh"]);
 assert.deepEqual(projectTvSceneContext({...arrival,actorType:"STAFF"},null,allowed).details,[{label:"Giờ đến",value:"17:00"}]);
});
test("Staff checkout never reuses learner resources even for a shared Self",()=>{
 const staff={...scene,actorType:"STAFF" as const};
 assert.deepEqual(projectTvSceneContext(staff,experience,allowed).details,[{label:"Giờ ra",value:"17:00"}]);
 assert.deepEqual(projectTvSceneContext(staff,experience,{...allowed,name:false}).details,[]);
 assert.deepEqual(projectTvSceneContext({...staff,occurredAt:"invalid"},null,allowed).details,[]);
 assert.deepEqual(projectTvSceneContext(scene,experience,{...allowed,pls:false}).details,[{label:"Fruit hiện có",value:"0"}]);
});
test("farewell palette is independent and does not recolor official loadout; ambient stays visual-only",()=>{
 const css=readFileSync("app/pinoria-tv/reception-tv.module.css","utf8");
 const tsx=readFileSync("app/pinoria-tv/reception-tv.tsx","utf8");
 assert.match(css,/\.departure\{filter:none\}/);
 assert.match(css,/\.departureBackdrop\{[^}]*radial-gradient/);
 assert.match(tsx,/showText=\{false\}/);
 // The display may retain the decoded avatar, but never stale learner context.
 assert.match(tsx,/sceneHasMatchingSource\?sceneActor\?\.experience\?\?null:runtimeIdentity\?null:departureDisplay\?\.experience\?\?null/);
 assert.match(tsx,/visualScene = connected && sceneIsCurrent &&/);
});
test("equipment rail cannot fabricate items, only optional exact decoded wearing layers",()=>{
 const base={src:"data:image/png;base64,AAAA",x:0,y:0,scale:1,rotation:0,opacity:1,imageX:0,imageY:0,width:1,height:1};
 assert.deepEqual(sceneEquipmentLayers(undefined),[]);
 assert.deepEqual(sceneEquipmentLayers({fingerprint:"fixture",layers:[{...base,slot:"FACE"},{...base,slot:"BACK"},{...base,slot:"PATH_MARK",src:"https://example.invalid/media"}]}).map(x=>x.slot),["BACK"]);
});
test("welcome follows the event in Vietnam and respects hidden names",()=>{
 const arrival={...scene,kind:"arrival" as const};
 for(const [time,copy] of [["04:59","Chào buổi sáng,"],["05:00","Chào buổi chiều,"],["11:00","Chào buổi tối,"]]){
   assert.equal(projectTvSceneContext({...arrival,occurredAt:"2026-12-18T"+time+":00Z"},null,allowed).salutation,copy);
 }
 assert.equal(projectTvSceneContext(arrival,null,denied).salutation,"Xin chào!");
 assert.equal(projectTvSceneContext({...arrival,occurredAt:"invalid"},null,allowed).salutation,"Chào mừng,");
});
