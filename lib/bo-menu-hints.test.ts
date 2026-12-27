import test from "node:test";
import assert from "node:assert/strict";
import {menuHints} from "./bo-menu-hints";
test("BO hints suppress only explicit denials for the current Center",()=>{
 const boMenu={centerId:"ct",posts:false,workshop:false,audit:false,guests:true};
 const data={boMenu,entitled:true,surface:"BO"};
 assert.deepEqual(menuHints("ct",{data}).skip,{posts:true,workshop:true,audit:true,guests:false});
 for(const raw of [null,{}, {data:{...data,entitled:false}},{data:{...data,surface:"HO"}},{data:{...data,boMenu:{...boMenu,centerId:"other"}}}]){
  assert.deepEqual(Object.values(menuHints("ct",raw).skip),[false,false,false,false]);
 }
});
