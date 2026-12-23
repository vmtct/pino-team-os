/** PAP-2170 — isolated native HO Person PLS amendment, no live reader or wallet. */
import {BoRegistrationWorkspace,type BoWorkspaceSource} from "@/app/bo/components/registration/BoRegistrationWorkspace";
import {hoModules} from "@/lib/ho-system";
import {HoPersonDirectory,type PersonRow} from "@/app/ho/system/people/HoPersonDirectory";
import {PLS_REVIEW_IDS} from "@/app/ho/system/people/schema";
import {PersonPlsLogs,eventRows,type PlsReviewProjection} from "@/app/ho/system/people/PersonPlsReview";
export {eventRows};
import {TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";

const basePerson={mobile:null,gender:null,birthDate:null,avatarState:"SELF_MISSING",identityState:"Linked",student:null,staff:null,parent:null,guest:null,avatarId:null,nickname:null,createdAt:null,updatedAt:null,createdBy:null,updatedBy:null};
const balance=eventRows.at(-1)?.balanceAfter??0;
export const reviewPeople:PersonRow[]=[
 {...basePerson,id:PLS_REVIEW_IDS[0],name:"QA Person · Multi-role",roles:["Student","Staff"],student:"QA Student",staff:"QA Staff",avatarState:"READY",plsBalance:balance},
 {...basePerson,id:PLS_REVIEW_IDS[1],name:"QA Person · Không Avatar",roles:["MyTime Guest"],guest:"QA Guest",plsBalance:0},
 {...basePerson,id:PLS_REVIEW_IDS[2],name:"QA Person · Chưa xác minh",roles:["Parent"],parent:"QA Parent",plsBalance:null}
];
export function readFixture(personId:string):PlsReviewProjection{
 if(personId===PLS_REVIEW_IDS[0])return {state:"available",rows:eventRows};
 if(personId===PLS_REVIEW_IDS[1])return {state:"available",rows:[]};
 return {state:"unknown"};
}
const source:BoWorkspaceSource={surface:"ho",readOnly:true,ephemeral:true,modules:hoModules,routeForModule:k=>k==="people"?"/ho/system/people":"#unavailable",scopeLabel:()=>"",load:async()=>{throw Error("No live transport");}};
export function PersonPlsFixtureWorkspace(){
 return <TddPreferencePolicy.Provider value="ephemeral"><BoRegistrationWorkspace source={source} moduleKey="people" currentUser={{displayName:"QA Synthetic"}} content={<HoPersonDirectory rows={reviewPeople} renderPlsReview={person=><PersonPlsLogs key={person.id} result={readFixture(person.id)}/>}/>}/></TddPreferencePolicy.Provider>;
}
