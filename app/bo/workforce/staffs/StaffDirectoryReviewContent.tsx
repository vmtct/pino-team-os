"use client";
/** PAP-2411 synthetic Staff directory presentation, no live transport. Caller provides admitted Center context. */
import type {BoWorkspaceSource} from "@/app/bo/components/registration/BoRegistrationWorkspace";
import {unifiedBoWorkspaceSource} from "@/app/bo/architecture/bo-unified-workspace-source";
import {StaffDirectoryWorkspace} from "@/app/bo/workforce/staffs/StaffDirectoryWorkspace";
import {staffDirectoryModule,staffDirectoryPresentationRow} from "@/app/bo/workforce/staffs/staff-directory-model";
import {STAFF_DIRECTORY_MOCK_ID} from "@/app/bo/workforce/staffs/staff-directory-m1-fixture";
import {createStaffLifecycleM1Fixture} from "@/app/bo/workforce/staffs/staff-lifecycle-m1-fixture";
import {StaffLifecycleDetail} from "@/app/bo/workforce/staffs/StaffLifecycleDetail";
import {createStaffRegistrationM1Service,createStaffM1KeyFactory} from "@/app/bo/workforce/staffs/staff-registration-m1-service";
import {createStaffOneStepPreview} from "@/app/bo/workforce/staffs/staff-one-step-preview";
import {CenterReview} from "@/app/bo/staff/StaffRegistrationSection";
// PAP-2764: only the explicit local sandbox may demonstrate the synthetic Founder intake control.
import {TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {createStaffDossierInlineM1Fixture,STAFF_PENDING_DOSSIER_MOCK_ID} from "./staff-dossier-inline-m1-fixture";
import {StaffDossierInlineSection} from "./StaffDossierInlineSection";
import {createStaffAssignmentM1Fixture} from "./staff-assignment-m1-fixture";
import type {StaffStageProof} from "@/app/shared/staff/staff-stage-review-admission.server";
export const STAFF_REVIEW_CENTER_ID="STAFF-MOCK-CENTER";
export function createBoStaffReviewController(centerId=STAFF_REVIEW_CENTER_ID,stageProof?:StaffStageProof){
const route="/bo/workforce/staffs";
const dossier=centerId===STAFF_REVIEW_CENTER_ID||(stageProof?.surface==="BO"&&stageProof.centerId===centerId&&!!stageProof.actorId)?createStaffDossierInlineM1Fixture(centerId):undefined;
const service=createStaffRegistrationM1Service(),review=createStaffOneStepPreview(centerId,dossier?()=>dossier.read(centerId,STAFF_PENDING_DOSSIER_MOCK_ID).current.legalName:undefined),newKey=createStaffM1KeyFactory(),centerName="C\u1ea7n Th\u01a1 (M1)",lifecycle=createStaffLifecycleM1Fixture();
const assignment=dossier?createStaffAssignmentM1Fixture(centerId):undefined;
const rows=()=>lifecycle.rows().map(row=>dossier?{...row,name:dossier.read(centerId,row.id).current.legalName,role:assignment?.read(row.id,centerId).roleLabel??row.role}:row);
const source:BoWorkspaceSource={ephemeral:true,readOnly:true,modules:{...unifiedBoWorkspaceSource.modules,staffs:staffDirectoryModule},routeForModule:key=>key==="staffs"?route:"#unavailable-local-module",scopeLabel:()=>"M1 - D\u1eef li\u1ec7u m\u1eabu",load:async(key,_fetcher,options)=>{if(key!=="staffs"||options.centerId!==centerId)throw Error("Unknown local fixture scope");return rows();},staffDetailReview:(record,options,onSaved)=>options.centerId===centerId&&record.id===STAFF_DIRECTORY_MOCK_ID?<StaffLifecycleDetail key={record.id} fixture={{snapshot:lifecycle.snapshot,rows}} recordId={record.id} centerName={centerName} dossier={dossier} centerId={centerId} assignment={assignment} onAssignmentSaved={()=>{const next=rows().map(staffDirectoryPresentationRow);const updated=next.find(row=>row.id===record.id);if(updated)onSaved(updated,next);}} onDossierSaved={()=>{const next=rows().map(staffDirectoryPresentationRow);const updated=next.find(row=>row.id===record.id);if(updated)onSaved(updated,next);}}/>:undefined};
return {source,service,review,newKey,centerId,centerName,dossier};
}
export type BoStaffReviewController=ReturnType<typeof createBoStaffReviewController>;
export function BoStaffReviewContent({controller,view,localSharePreview=false}:{controller:BoStaffReviewController;view:string;localSharePreview?:boolean}){
 const {source,service,review,newKey,centerId,centerName,dossier}=controller;
 return <TddPreferencePolicy.Provider value="ephemeral"><StaffDirectoryWorkspace source={source} currentUser={{displayName:"M1 - D\u1eef li\u1ec7u m\u1eabu"}} options={{view}} centerId={centerId} registration={<CenterReview key={centerId} centerId={centerId} centerName={centerName} embedded localSharePreview={localSharePreview} localIntakePreviewService={localSharePreview?service:undefined} service={review} newKey={newKey} dossierContent={(row,onLabelChanged)=>dossier&&row.id===STAFF_PENDING_DOSSIER_MOCK_ID?<StaffDossierInlineSection key={row.id} fixture={dossier} centerId={centerId} recordId={row.id} onSaved={next=>onLabelChanged(next.current.legalName)}/>:null}/>}/></TddPreferencePolicy.Provider>;
}
