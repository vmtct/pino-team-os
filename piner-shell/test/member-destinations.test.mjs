import assert from "node:assert/strict";
import {test} from "node:test";
import {getShellAdapter,parseRoute} from "../src/adapter.mjs";
import {renderHtml} from "../src/view.mjs";

const sample={
 person:{displayName:"Piner mẫu <QA>",code:"PERSON-MOCK-001"},
 worldAvatarHtml:'<div data-renderer="world-avatar"></div>',
 wardrobe:[{image:"/sample.png",name:"Trang phục mẫu",slot:"Trang phục"}],
 banners:[{image:"/sample.png",title:"Banner mẫu"},{image:"/sample.png",title:"Banner thứ hai"}]
};
const chrome={students:[{id:"PERSON-MOCK-001",label:"Piner mẫu"}],selectedId:"PERSON-MOCK-001",studentState:"ready"};
const view=(path,memberChrome,memberDestinations=sample)=>renderHtml(parseRoute(path),getShellAdapter(),{memberChrome,memberDestinations});

test("PAP-2457 renders both synthetic destinations inside the existing program chrome",()=>{
 for(const path of ["/piner/house","/piner/mytime"]){
  const html=view(path,chrome);
  assert.equal((html.match(/data-tab=/g)||[]).length,4);
  assert.match(html,/data-sign-out/);
  assert.match(html,/href="#my-profile"/);
  assert.match(html,/href="#pinoria-avatar"/);
  assert.match(html,/data-renderer="world-avatar"/);
  assert.equal((html.match(/data-pinoria-view=/g)||[]).length,3);
  assert.match(html,/Piner mẫu &lt;QA&gt;/);
  assert.equal((html.match(/type="password"/g)||[]).length,3);
  assert.doesNotMatch(html,/<input[^>]+name=/);
  assert.match(html,/href="https:\/\/zalo\.me\/0374686860"/);
 }
});

test("PAP-2457 fixture stays absent on launcher, ordinary member and live member routes",()=>{
 for(const html of [view("/piner",chrome),view("/piner/house",null),view("/piner/house",chrome,null),view("/piner/mytime",{...chrome,runtime:true})]){
  assert.doesNotMatch(html,/data-member-destinations|data-demo-pin|#pinoria-avatar|PERSON-MOCK-001<\/dd>/);
 }
});
