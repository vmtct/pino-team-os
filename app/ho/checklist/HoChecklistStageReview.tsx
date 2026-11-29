"use client";
import {BoRegistrationWorkspace,type BoWorkspaceSource} from "@/app/bo/components/registration/BoRegistrationWorkspace";
import {ChecklistContent} from "./ChecklistContent";
import {CHECKLIST_PREVIEW,checklistSchema} from "./schema";
import {toLegacyModule,type ModuleSchema} from "@/lib/workspace-schema";
import {hoModules,hoRoutes,type HoModule} from "@/lib/ho-system";
import {ChecklistStageBoundary} from "./ChecklistStageBoundary";
import type {ChecklistStageProof} from "@/lib/pap2451-checklist-stage-client";
const source:BoWorkspaceSource={surface:"ho",ephemeral:true,readOnly:true,modules:{...hoModules,checklist:toLegacyModule(checklistSchema as unknown as ModuleSchema)},routeForModule:key=>key==="checklist"?"/ho/checklist":hoRoutes[key as HoModule]??"/ho/centers",scopeLabel:()=>"",load:async()=>{throw Error("No live transport");}};
export function HoChecklistStageReview({proof,record}:{proof:Extract<ChecklistStageProof,{surface:"HO"}>;record:boolean}){
 return <ChecklistStageBoundary proof={proof}><BoRegistrationWorkspace source={source} moduleKey="checklist" currentUser={{displayName:"M1 · Dữ liệu mẫu"}} content={<ChecklistContent permissionKeys={[CHECKLIST_PREVIEW]} initialRecord={record?"checklist-01":undefined}/>}/></ChecklistStageBoundary>;
}
