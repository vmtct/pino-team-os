"use client";
/** PAP-2477: HO-only native entry, existing Founder proof and native renderer. */
import {useState} from "react";
import {RecordState,TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {createBillPiiM1Fixture} from "@/lib/bill-pii-m1-fixture";
import {useBillStage} from "@/lib/use-bill-pii-stage";
import {HoWorkspace} from "@/app/ho/HoWorkspace";
import {HoBillsSurface} from "./HoBillsTdd";
import {billDefinition as hoDefinition,billQuery as hoQuery,billProvider as hoProvider,verifyBillExtension,billRow} from "./schema";
export function HoBillPiiStagingEntry({actorId}:{actorId:string}){
 const [fixture]=useState(createBillPiiM1Fixture);
 const [binding]=useState(()=>({definition:hoDefinition,query:hoQuery,provider:hoProvider,row:{...billRow(fixture.bill),...fixture.hoOverrides},verify:verifyBillExtension}));
 const [preview]=useState(()=>({bill:fixture.bill,studentLabel:fixture.studentLabel}));
 const state=useBillStage(actorId,"HO",binding);
 return <TddPreferencePolicy.Provider value="ephemeral"><HoWorkspace module="bills" content={<section aria-label="Bills">{state.denied?<RecordState status="denied"/>:state.ready?<HoBillsSurface ready={state.ready} localPreview={preview} onSaved={()=>{}}/>:<RecordState status="loading"/>}</section>}/></TddPreferencePolicy.Provider>;
}
