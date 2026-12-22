import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {arrivalSnapshot} from "../app/garden/snapshot";
import data from "../app/garden/chromia.json";
const plants=data.plants.filter(p=>p.art);
test("Chromia has 46 definitions and 8 pilots, only recurring plants have regrowth",()=>{
 assert.equal(data.plants.length,46);
 assert.equal(plants.length,8);
 for(const p of plants){
  assert.equal(!!p.art!.urls[5],p.cycle>0);
  assert.equal(p.art!.urls.length,6);
  for(const url of [...p.art!.urls,p.art!.crop].filter(Boolean))
   assert.equal(new URL(url).origin,"https://garden-art-staging.pinohouse.art");
 }
});
test("day seven snapshot includes missed cycles once, excluding closed slots and manual harvest",()=>{
 const {slots,inventory}=arrivalSnapshot(plants);
 assert.equal(slots.length,20);
 assert.equal(slots[19].plant,-1);
 assert.deepEqual(inventory,[9,9,6,0,0,0,0,6]);
 slots[0].locked=true;inventory[0]=999;
 const fresh=arrivalSnapshot(plants);
 assert.equal(fresh.slots[0].locked,false);
 assert.equal(fresh.inventory[0],9);
});
test("Garden shell never issues live commands or exposes the local simulation controls",()=>{
 for(const path of ["Garden.tsx","GardenEntry.tsx","snapshot.ts"]){
  assert.doesNotMatch(readFileSync("app/garden/"+path,"utf8"),/fetch\(|localStorage|sessionStorage|Check-in mẫu|Ngày mô phỏng|Xem bước cấp vườn/);
 }
});
