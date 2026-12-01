/** PAP-2489 share read-only capability proof only during the current render. */
import {cache} from "react";
import {headers} from "next/headers";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {readHoChecklistAdmission} from "./checklist-ho-admission";
import type {ChecklistFacadeEnv} from "./checklist-configuration-facade";
export const readHoChecklistAdmissionForRender=cache(async()=>{
 const incoming=new Headers(await headers());
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:ChecklistFacadeEnv};
 return readHoChecklistAdmission(incoming,env);
});
