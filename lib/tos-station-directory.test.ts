import test from "node:test";
import assert from "node:assert/strict";
import {stationGuests,stationRosterWarning} from "./tos-station-directory";
test("Station search uses the visible name, class and room but no guardian data",()=>{
 const guests=[{id:"1",name:"Đặng Ánh",initials:"ĐA",className:"Lớp A",classTime:"",room:"Phòng 2",guardian:"Private"}];
 for(const query of [" dang ANH ","lop   a","phong 2","ĐẶNG",""])assert.deepEqual(stationGuests(guests,query),guests);
 assert.deepEqual(stationGuests(guests,"private"),[]);
 assert.deepEqual(stationGuests([],"dang"),[]);
});
test("Station distinguishes incomplete rosters from a complete empty day",()=>{
 assert.equal(stationRosterWarning({unresolvedRegistrations:0,hasRosterConflict:false}),"");
 assert.match(stationRosterWarning({unresolvedRegistrations:2,hasRosterConflict:true}),/2 đăng ký.*Tiếp Tân/);
});
