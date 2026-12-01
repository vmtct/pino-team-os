"use client";
/** PAP-2477: BO-only native entry; shared proof never imports either renderer. */
import {useState} from "react";
import {useBoCenterSelection} from "../components/registration/BoCenterSelection";
import {BoRegistrationWorkspace,type BoWorkspaceSource} from "../components/registration/BoRegistrationWorkspace";
import {RecordState,TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {createBillPiiM1Fixture} from "@/lib/bill-pii-m1-fixture";
import {useBillStage} from "@/lib/use-bill-pii-stage";
import {BoBillsSurface,boBillWorkspaceSource} from "./BoBillsTdd";
import {billDefinition as boDefinition,billQuery as boQuery,billProvider as boProvider,projectBillTable} from "./schema";
const boSource:BoWorkspaceSource={...boBillWorkspaceSource,ephemeral:true,readOnly:true,scopeLabel:()=>"M1 · Dữ liệu mẫu chỉ đọc",load:async()=>{throw Error("No live fixture transport");}};
export function BoBillPiiStagingEntry({actorId}:{actorId:string}){
 const selection=useBoCenterSelection();
 const selected=!selection?.loading&&!selection?.error&&selection?.centers.some(c=>c.id===selection.selected)?selection.selected:"";
 const [binding]=useState(()=>{const f=createBillPiiM1Fixture();return {definition:boDefinition,query:boQuery,provider:boProvider,row:{...projectBillTable(f.table),...f.boOverrides}};});
 const state=useBillStage(actorId,"BO",binding,selected?{id:selected,source:selection!.source}:undefined);
 return <TddPreferencePolicy.Provider value="ephemeral"><BoRegistrationWorkspace source={boSource} moduleKey="bills" currentUser={{displayName:"M1 · Dữ liệu mẫu"}} content={<section aria-label="Bills tại Center">{selection?.error||state.denied?<RecordState status="denied"/>:state.ready?<BoBillsSurface ready={state.ready}/>:<RecordState status="loading"/>}</section>}/></TddPreferencePolicy.Provider>;
}
