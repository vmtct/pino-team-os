import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import {notFound} from "next/navigation";
import {authorizeStaffTrainingCandidate} from "@/lib/tos-staff-training-admission-candidate.server";
import {trainingPageEntry} from "@/lib/tos-staff-training-page-entry-candidate";
import type {TrainingPageTab} from "@/lib/tos-staff-training-page-candidate";
import {TosStaffTrainingPageCandidate} from "./TosStaffTrainingPageCandidate";

// PAP-946: isolated page entry. Host registry, launcher, and sign-in
// continuation remain separate shared integration admission.
export async function TosStaffTrainingServerPageCandidate({tab,searchParams}:{tab:TrainingPageTab;searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const incoming=new Headers(await headers());
 const entry=trainingPageEntry(tab,await searchParams,incoming.get("host"));
 if(!entry)notFound();
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:Parameters<typeof authorizeStaffTrainingCandidate>[2]};
 const proof=await authorizeStaffTrainingCandidate(entry,incoming,env);
 if(!proof)notFound();
 return <TosStaffTrainingPageCandidate proof={proof} tab={tab}/>;
}
