import test from "node:test";
import assert from "node:assert/strict";
import {trainingPageEntry} from "./tos-staff-training-page-entry-candidate";
const center="019a0000-0000-7000-8000-000000000001",host="tos.staging.pinohouse.art";
test("exact page entry requires canonical Center and staging host",()=>{
 for(const tab of ["progress","certificates"] as const)assert.equal(trainingPageEntry(tab,{centerId:center},host)?.href,"https://"+host+"/tos/training/"+tab+"?centerId="+center);
 for(const query of [{},{centerId:[center,center]},{centerId:center,staffMemberId:center},{centerId:"bad"},{centerId:center,preview:"true"}])assert.equal(trainingPageEntry("progress",query,host),null);
 for(const other of [null,"tos.pinohouse.art","bo.staging.pinohouse.art",host+":443"])assert.equal(trainingPageEntry("progress",{centerId:center},other),null);
});
