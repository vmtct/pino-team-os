import test from "node:test";
import assert from "node:assert/strict";
import {trainingPageNavigation} from "./tos-staff-training-page-candidate";
const id=(n:number)=>"019a0000-0000-7000-8000-"+String(n).padStart(12,"0");
test("exact canonical home and Training tab links, Center remains scoped and tab remounts",()=>{
 const proof={actorId:id(1),staffMemberId:id(2),centerId:id(3)},p=trainingPageNavigation(proof,"progress")!,c=trainingPageNavigation(proof,"certificates")!;
 assert.equal(p.home,"/tos?centerId="+proof.centerId);
 assert.equal(p.progress,"/tos/training/progress?centerId="+proof.centerId);
 assert.equal(p.certificates,"/tos/training/certificates?centerId="+proof.centerId);
 assert.notEqual(p.scopeKey,c.scopeKey);
 assert.notEqual(p.scopeKey,trainingPageNavigation({...proof,centerId:id(4)},"progress")?.scopeKey);
 assert.equal(trainingPageNavigation({...proof,centerId:"bad"},"progress"),null);
});
