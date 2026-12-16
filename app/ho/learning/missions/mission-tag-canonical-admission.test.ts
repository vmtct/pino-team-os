import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {missionTagActionAllowed,type MissionTagActionState} from "./mission-tag-action-guard";
import {missionTagNativeAdmissionFromConfig} from "@/lib/mission-tag-native-review-session";
import {MISSION_TAG_REVIEW_IDS,createMissionTagAssociationReview} from "@/lib/mission-tag-association-review";
const actorId="01900000-0000-7000-8000-000000000999",A=MISSION_TAG_REVIEW_IDS[0],B=MISSION_TAG_REVIEW_IDS[1],tagId="01900000-0000-7000-8000-000000000111";
const permissions=["team.bo.access","catalog.learning.view","learning.mission.manage","global_tag.definition.view"];
const input={environment:"staging",host:"ho.staging.pinohouse.art",flag:"1",mediaReviewActive:false,actor:{userId:actorId,entitled:true,permissionKeys:permissions},emptyBaseline:JSON.stringify(MISSION_TAG_REVIEW_IDS)};
const idle:MissionTagActionState={current:true,authorized:true,selectionMatches:true,modalOpen:false,archivePending:false,uncertain:false,reading:false,pending:false,writing:false,tagRecordId:null};
test("PAP-2822 trusted canonical admission defaults off and requires exact server QA baseline",()=>{
 assert.ok(missionTagNativeAdmissionFromConfig(input));
 for(const v of [undefined,"","[]","null","{}",JSON.stringify([A,A]),JSON.stringify([A,B,actorId]),"invalid"])assert.equal(missionTagNativeAdmissionFromConfig({...input,emptyBaseline:v}),null);
 for(const v of [{flag:undefined},{flag:"0"},{environment:"production"},{host:"bo.staging.pinohouse.art"},{mediaReviewActive:true},{actor:{...input.actor,permissionKeys:permissions.slice(0,-1)}}])assert.equal(missionTagNativeAdmissionFromConfig({...input,...v}),null);
 assert.equal(missionTagNativeAdmissionFromConfig(input)?.allowArchivedDetach,false);
 assert.equal(missionTagNativeAdmissionFromConfig({...input,archivedDetachFlag:"1"})?.allowArchivedDetach,true);
});
test("PAP-2822 Tag action uses current selected record and shared native action availability",()=>{
 assert.equal(missionTagActionAllowed(idle,A,true),true);
 for(const v of [{current:false},{authorized:false},{selectionMatches:false},{modalOpen:true},{archivePending:true},{uncertain:true},{reading:true},{pending:true},{writing:true}])assert.equal(missionTagActionAllowed({...idle,...v},A,true),false);
});
test("PAP-2822 own editor retains eligibility through DS acknowledgement; no second acquisition",()=>{
 const active={...idle,pending:true,writing:true,tagRecordId:A};
 assert.equal(missionTagActionAllowed(active,A),true);
 assert.equal(missionTagActionAllowed(active,A,true),false);
 assert.equal(missionTagActionAllowed(active,B),false);
 assert.equal(missionTagActionAllowed({...active,selectionMatches:false},A),false);
 assert.equal(missionTagActionAllowed({...active,authorized:false},A),false);
});
test("PAP-2822 final ephemeral commit rechecks action eligibility after async reads",async()=>{
 let allowed=true,reads=0;
 const tag={id:tagId,key:"practice",label:"Practice",color:"info" as const,status:"ACTIVE" as const,version:1};
 const admission=missionTagNativeAdmissionFromConfig(input)!;
 const api=createMissionTagAssociationReview(admission,{scope:async()=>({environment:"staging",surface:"HO",actorId,entitled:true,authorize:()=>true}),mission:async id=>{reads++;return {id,version:1,status:"ACTIVE",pathProgramId:"01a03c6e-cc58-78f3-aa4f-3e9b3ac2afe2"}},registry:async()=>{if(reads>2)allowed=false;return [tag]},definition:async()=>tag,canDetachArchived:()=>false});
 const signal=new AbortController().signal,snap=await api.read(A,signal);assert.equal(allowed,true);
 const result=await api.save(snap,[tagId],"01900000-0000-7000-8000-000000000555",signal,()=>allowed);
 assert.deepEqual(result,{status:"denied",reason:"REVIEW_ACTION_SCOPE_CHANGED"});assert.equal((await api.read(A,signal)).reviewRevision,0);
});
test("PAP-2822 canonical mount preserves native action host and explicit Media precedence; no configured activation",()=>{
 const page=readFileSync("app/ho/learning/missions/page.tsx","utf8"),host=readFileSync("app/ho/learning/missions/HoMissionsTdd.tsx","utf8"),tag=readFileSync("app/ho/learning/missions/MissionTagNativePresentation.tsx","utf8");
 assert.ok(page.indexOf("if(mediaReview)")<page.indexOf("const tagAdmission=missionTagNativeAdmissionFromConfig"));
 assert.match(page,/<HoMissionsTdd .*tagAdmission=/);
 assert.match(host,/<MissionTagNativePresentation .*actionBindings=\{actions\} missionMetadata=\{missionMetadata\}/);
 assert.match(host,/<SurfaceWorkspace adapter=\{ready.adapter\}/);
 assert.match(tag,/ready.review.save\(edit.snapshot,ids,key,signal,eligible\)/);
 assert.match(host,/acquireActionLock:\(\)=>\{/);
 assert.doesNotMatch(readFileSync("wrangler.ho-staging.json","utf8"),/HO_MISSION_TAG_STAGE_REVIEW|HO_MISSION_TAG_REVIEW_EMPTY_BASELINE/);
});

test("PAP-2872 render on Cancel uses updated state; action admission remains live and exclusive",()=>{
 const staleCommitted={...idle,pending:true};
 const releasedRender={...idle,pending:false};
 assert.equal(missionTagActionAllowed(staleCommitted,A),false);
 assert.equal(missionTagActionAllowed(releasedRender,A),true);
 assert.equal(missionTagActionAllowed({...releasedRender,writing:true,tagRecordId:B},A,true),false);
 const host=readFileSync("app/ho/learning/missions/HoMissionsTdd.tsx","utf8"),tag=readFileSync("app/ho/learning/missions/MissionTagNativePresentation.tsx","utf8");
 assert.match(host,/const current=renderState\?\?latest.current/);
 assert.match(host,/const tagRenderAllowed=\(id:string\)=>tagAllowed\(id,false,\{ready,boundary,mode,pending,uncertain,archivePreview\}\)/);
 assert.match(host,/canEdit=\{tagAllowed\} canRenderEdit=\{tagRenderAllowed\}/);
 assert.match(tag,/canManage\(ready,record,canRenderEdit\)\?<button/);
 assert.match(tag,/const allowed=\(\)=>canManage\(ready,record,canEdit\)/);
 assert.match(tag,/const eligible=\(\)=>actionLock.current!==null&&allowed\(\)/);
});
