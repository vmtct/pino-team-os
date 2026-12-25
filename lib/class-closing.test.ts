import test from "node:test";
import assert from "node:assert/strict";
import {parseClosing} from "./class-closing";
import {openingEvidenceHostDecision as host} from "./opening-evidence-host-contract";
const id="01944444-2222-7333-8444-555555555551",centerId=id.slice(0,-1)+"2",at="2026-12-25T11:32:00.000Z";
const proof={openingReceiptId:id,centerId,version:1,status:"PENDING",closedBy:id,closedAt:at,history:[{kind:"CLOSED",version:1,at}],checklist:[{itemId:id,label:"Đèn",mode:"CHECK_PHOTO",assetId:id,checked:true}]};
test("PAP-3015 exact Center, opening, photo and review history",()=>{
 assert.equal(parseClosing(proof,centerId,id).version,1);
 for(const change of [{centerId:id},{openingReceiptId:centerId},{version:2},{status:"APPROVED"},{checklist:[{...proof.checklist[0],assetId:null}]},{checklist:[...proof.checklist,...proof.checklist]}])assert.throws(()=>parseClosing({...proof,...change},centerId,id));
});
test("PAP-3015 exact BO/TOS routes only on Staging",()=>{
 const bo="bo.staging.pinohouse.art",tos="tos.staging.pinohouse.art",path="/api/bo/opening-evidence/CLASS/"+id+"/closing";
 assert.equal(host(bo,path,"GET"),"next");assert.equal(host(bo,path+"/review","POST"),"next");
 assert.equal(host(bo,path+"/review","GET"),"not_found");assert.equal(host(tos,path,"GET"),"not_found");
 assert.equal(host(tos,"/api/workforce/class-closing","POST"),"next");
 assert.equal(host("tos.pinohouse.art","/api/workforce/class-closing","POST"),"not_found");
});