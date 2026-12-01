/** PAP-2477 / PLT-PERSON. Fixture-only native Bill presentation, no live adapter or credential. */
import {useState} from "react";
import {BoRegistrationWorkspace,type BoWorkspaceSource} from "@/app/bo/components/registration/BoRegistrationWorkspace";
import {BoLocalReviewCenter} from "@/app/bo/components/registration/BoCenterSelection";
import {TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {makeReady} from "@/lib/bill-pii-m1-ready";
import {BoBillsSurface,boBillWorkspaceSource} from "@/app/bo/bills/BoBillsTdd";
import {HoBillsSurface} from "@/app/ho/billing/bills/HoBillsTdd";
import {billDefinition as boDefinition,billQuery as boQuery,projectBillTable} from "@/app/bo/bills/schema";
import {billDefinition as hoDefinition,billQuery as hoQuery,verifyBillExtension,billRow} from "@/app/ho/billing/bills/schema";
import {hoModules} from "@/lib/ho-system";
import {BILL_PII_MOCK_ID,BILL_PII_MOCK_CENTER,createBillPiiM1Fixture,isLocalBillPiiReview} from "@/lib/bill-pii-m1-fixture";
const center={id:BILL_PII_MOCK_CENTER,displayName:"Cần Thơ · Mẫu"};
const boSource:BoWorkspaceSource={...boBillWorkspaceSource,ephemeral:true,readOnly:true,routeForModule:key=>key==="bills"?"/bo/bills":"#unavailable-local-module",scopeLabel:()=>"M1 · Dữ liệu mẫu chỉ đọc",load:async()=>{throw Error("No live transport");}};
const hoSource:BoWorkspaceSource={surface:"ho",ephemeral:true,readOnly:true,modules:hoModules,routeForModule:key=>key==="bills"?"/ho/billing/bills":"#unavailable-local-module",scopeLabel:()=>"M1 · Dữ liệu mẫu chỉ đọc",load:async()=>{throw Error("No live transport");}};
export function BoBillPiiM1(){const [f]=useState(()=>{const fixture=createBillPiiM1Fixture();return makeReady(boDefinition,boQuery,{...projectBillTable(fixture.table),...fixture.boOverrides});});return <TddPreferencePolicy.Provider value="ephemeral"><BoLocalReviewCenter center={center}><BoRegistrationWorkspace source={boSource} moduleKey="bills" currentUser={{displayName:"M1 · Dữ liệu mẫu"}} content={<section aria-label="Bills tại Center"><BoBillsSurface ready={f}/></section>}/></BoLocalReviewCenter></TddPreferencePolicy.Provider>;}
export function HoBillPiiM1(){const [f]=useState(()=>{const fixture=createBillPiiM1Fixture();return {ready:makeReady(hoDefinition,hoQuery,{...billRow(fixture.bill),...fixture.hoOverrides},verifyBillExtension),preview:{bill:fixture.bill,studentLabel:fixture.studentLabel}};});return <TddPreferencePolicy.Provider value="ephemeral"><BoRegistrationWorkspace source={hoSource} moduleKey="bills" currentUser={{displayName:"M1 · Dữ liệu mẫu"}} content={<section aria-label="Bills"><HoBillsSurface ready={f.ready} localPreview={f.preview} onSaved={()=>{}}/></section>}/></TddPreferencePolicy.Provider>;}
export function assertBillPiiM1Route(path:string){if(location.pathname!==path||!isLocalBillPiiReview(location.origin,path,location.search,location.hash,self.origin)||BILL_PII_MOCK_ID!=="BILL-PII-MOCK-001")throw Error("Local sandbox only");}
