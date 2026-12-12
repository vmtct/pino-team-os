"use client";
import { BoRegistrationWorkspace, type BoWorkspaceSource } from "@/app/bo/components/registration/BoRegistrationWorkspace";
import { boApi } from "@/lib/bo-api";
import { hoRoutes, hoModules, mapHoCenters, mapHoUsers, mapHoRoleDirectory, type HoModule } from "@/lib/ho-system";
import { HO_A1_KEYS,loadHoA1,loadHoA1Detail,type HoA1Module } from "@/lib/ho-a1";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { TddStage } from "@/app/components/workspace-renderer/Renderer";
import type { FieldSchema } from "@/lib/workspace-schema";
import {canOpenWorkshop} from "@/app/components/mytime-workshop/nav-access";
import {useHoReleaseProductPlans,useHoReleaseBills,useHoReleaseGlobalTerms,useHoReleaseTermWeeks,useHoReleaseDiaries,useHoReleaseLearning,useHoReleaseLearningSpaces,useHoReleaseStaff} from "./HoReleaseNavigation";
import {hoProductionModuleKeys} from "@/lib/ho-production-navigation";
import type { SurfaceWorkspaceProps } from "@/app/components/workspace-adapters/SurfaceWorkspace";
const source: BoWorkspaceSource = {
 modules:{...hoModules,languageMappings:{label:"Language Mapping",group:"System",fields:[]}}, surface:"ho",readOnly:true,
 routeForModule:key=>key==="languageMappings"?"/ho/language-mappings":hoRoutes[key as HoModule] ?? hoRoutes.centers,
 scopeLabel:()=>"",
 async load(key,fetcher) {
  const timed:typeof fetch=(url,init)=>fetcher(url,{...init,signal:init?.signal ? AbortSignal.any([init.signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)});
  if(HO_A1_KEYS.includes(key as HoA1Module))return loadHoA1(key as HoA1Module,timed);
  if(key==="centers") return mapHoCenters(await boApi.centers(timed));
  if(key==="users") return mapHoUsers(await boApi.accessUsers(timed));
  if(key==="roles") return mapHoRoleDirectory(await boApi.accessRoles(timed));
  return []; // Audit table manages true server-side pagination in HoAccessAudit.
 },
 async loadRecordDetails(key,record,fetcher) {
  const timed:typeof fetch=(url,init)=>fetcher(url,{...init,signal:init?.signal?AbortSignal.any([init.signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)});
  if(key==="roles") {
   const detail=await boApi.accessRole(record.id,timed);
   if(detail.id!==record.id)throw new Error("Role detail identity mismatch");
   return {...record,permissionKeys:detail.permissionKeys};
  }
  if(key==="syllabi")return loadHoA1Detail("syllabi",record,timed);
  return record;
 },
};
export function HoWorkspace<F extends readonly FieldSchema[] = readonly FieldSchema[]>({module,content,tdd,tddAdapter,productionReadOnly=false,productionAccessReadOnly=false}:{module:HoModule|"languageMappings";content?:ReactNode;tdd?:TddStage<F>;tddAdapter?:SurfaceWorkspaceProps<F>;productionReadOnly?:boolean;productionAccessReadOnly?:boolean}) {
 const productPlans=useHoReleaseProductPlans(),bills=useHoReleaseBills(),globalTerms=useHoReleaseGlobalTerms(),termWeeks=useHoReleaseTermWeeks(),diaries=useHoReleaseDiaries(),learning=useHoReleaseLearning(),learningSpaces=useHoReleaseLearningSpaces(),staffs=useHoReleaseStaff();
 const [displayName, setDisplayName] = useState<string | null>(null);
 const [workshopVisible,setWorkshopVisible]=useState(false);
 const [personVisible,setPersonVisible]=useState(false);
 useEffect(()=>{
   if(productionReadOnly)return;
   const ctl=new AbortController();
   void canOpenWorkshop("HO",null,ctl.signal).then(allowed=>{if(!ctl.signal.aborted)setWorkshopVisible(allowed);});
   void import("./system/people/person-read-client").then(async ({createPersonReader})=>{try{await createPersonReader().unlinkedCounts(ctl.signal);if(!ctl.signal.aborted)setPersonVisible(true);}catch{/* fail closed */}});
   return ()=>ctl.abort();
 },[productionReadOnly]);
 const admittedSource=useMemo<BoWorkspaceSource>(()=>{
   if(productionReadOnly)return {...source,modules:Object.fromEntries(hoProductionModuleKeys(productionAccessReadOnly,productPlans,bills,learning,globalTerms,termWeeks,diaries,learningSpaces,staffs).map(key=>[key,source.modules[key]!]))};
   if(workshopVisible&&personVisible)return source;
   return {...source,modules:Object.fromEntries(Object.entries(source.modules).filter(([key])=>(key!=="mytimeWorkshops"||workshopVisible||module==="mytimeWorkshops")&&(key!=="people"||personVisible||module==="people")))};
 },[workshopVisible,personVisible,module,productionReadOnly,productionAccessReadOnly,productPlans,bills,learning,globalTerms,termWeeks,diaries,learningSpaces,staffs]);
 useEffect(() => {
   const controller = new AbortController();
   void fetch("/api/bo/context", { cache: "no-store", signal: controller.signal })
     .then(async response => {
       if (!response.ok) throw Error("Unavailable");
       const payload = await response.json() as { data?: { displayName?: unknown; staffMemberId?: unknown; email?: unknown } };
       const context = payload.data;
       if (typeof context?.displayName === "string" && context.displayName.trim()) {
         if (!controller.signal.aborted) setDisplayName(context.displayName.trim());
         return;
       }
       if (!productionReadOnly && typeof context?.staffMemberId === "string" && context.staffMemberId) {
         try {
           const staff = (await boApi.staffRecords()).find(item => item.id === context.staffMemberId);
           if (staff?.displayLabel?.trim()) {
             if (!controller.signal.aborted) setDisplayName(staff.displayLabel.trim());
             return;
           }
         } catch { /* Account label remains anchored to the authenticated email. */ }
       }
       if (!controller.signal.aborted && typeof context?.email === "string") setDisplayName(context.email);
     }).catch(() => { /* neutral fallback; no inferred identity */ });
   return () => controller.abort();
 }, [productionReadOnly]);
 return <BoRegistrationWorkspace source={admittedSource} moduleKey={module} currentUser={{displayName}} content={content} tdd={tdd} tddAdapter={tddAdapter}/>;
}
