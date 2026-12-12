import "@pino/design-system/components.css";
import { headers } from "next/headers";
import { forbidden, notFound, redirect } from "next/navigation";
import { authorizeHoShellForRender } from "@/lib/ho-render-auth.server";
import { authorizeHoProductionCentersForRender } from "@/lib/ho-production-render-auth.server";
import { BoShellGateError } from "@/lib/bo-shell-gate";
import { safeHoReturnTo } from "@/lib/ho-routes";
import { isHoProductionHost, safeHoProductionReturnTo, hoProductionNativeBeEnabled, type HoProductionAdmissionEnv } from "@/lib/ho-production-admission";
import {m11HoTermsPermissions,m11HoTermWeeksPermissions} from "@/lib/ho-m11-terms-contract";
import {m11HoDiaryPermissions} from "@/lib/ho-m11-diary-contract";
import {m11HoLearningPermissions} from "@/lib/ho-m11-learning-contract";
import {HoReleaseNavigationProvider} from "./HoReleaseNavigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {configuredChecklistStage,type ChecklistStageEnv} from "@/lib/pap2451-checklist-stage-route";
import {ChecklistNavProvider} from "./checklist/ChecklistNavContext";
import {configuredChecklistRuntime,type ChecklistRuntimeEnv} from "@/lib/checklist-runtime-ingress";
import {readHoChecklistAdmissionForRender} from "@/lib/checklist-ho-render.server";
export const dynamic = "force-dynamic";
export const metadata = { title: "Head Office · PINO House" };
export default async function HoLayout({ children }: { children: React.ReactNode }) {
  const requestHeaders = new Headers(await headers());
  const production = isHoProductionHost(requestHeaders.get("host") ?? "");
  const returnTo = production
    ? safeHoProductionReturnTo(requestHeaders.get("x-pino-ho-return-to"), true, true)
    : safeHoReturnTo(requestHeaders.get("x-pino-ho-return-to"));
  let productPlans=false,globalTerms=false,termWeeks=false,diaries=false,learningSpaces=false,staffs=false,learning={missions:false,paths:false};
  try {
    if (production) {
      const actor=await authorizeHoProductionCentersForRender();
      const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoProductionAdmissionEnv};
      productPlans=hoProductionNativeBeEnabled(env)&&actor.entitled&&actor.permissionKeys.includes("team.bo.access")&&actor.permissionKeys.includes("billing.view");
      globalTerms=hoProductionNativeBeEnabled(env)&&actor.entitled&&m11HoTermsPermissions(actor.permissionKeys);
      termWeeks=hoProductionNativeBeEnabled(env)&&actor.entitled&&m11HoTermWeeksPermissions(actor.permissionKeys);
      staffs=hoProductionNativeBeEnabled(env)&&actor.entitled&&actor.permissionKeys.includes("team.bo.access");
      learningSpaces=hoProductionNativeBeEnabled(env)&&actor.entitled&&actor.permissionKeys.includes("team.bo.access")&&actor.permissionKeys.includes("delivery.schedule.manage");
      diaries=hoProductionNativeBeEnabled(env)&&actor.entitled&&m11HoDiaryPermissions(actor.permissionKeys);
      if(hoProductionNativeBeEnabled(env)&&actor.entitled)learning={missions:m11HoLearningPermissions("missions",actor.permissionKeys),paths:m11HoLearningPermissions("paths",actor.permissionKeys)};
    } else await authorizeHoShellForRender();
  } catch (error) {
    if (error instanceof BoShellGateError && error.status === 404) notFound();
    if (error instanceof BoShellGateError && error.code === "ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED") redirect("/staff-password/change" + (returnTo ? "?returnTo=" + encodeURIComponent(returnTo) : ""));
    if (error instanceof BoShellGateError && error.status === 401) redirect("/staff-login" + (returnTo ? "?returnTo=" + encodeURIComponent(returnTo) : ""));
    forbidden();
  }
  if (production) return <HoReleaseNavigationProvider productPlans={productPlans} bills={productPlans} learning={learning} globalTerms={globalTerms} termWeeks={termWeeks} diaries={diaries} learningSpaces={learningSpaces} staffs={staffs}><ChecklistNavProvider enabled={false}>{children}</ChecklistNavProvider></HoReleaseNavigationProvider>;
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:ChecklistStageEnv&ChecklistRuntimeEnv};
  const checklistVisible=configuredChecklistRuntime(env)?Boolean(await readHoChecklistAdmissionForRender()):Boolean(configuredChecklistStage(env));
  return <ChecklistNavProvider enabled={checklistVisible}>{children}</ChecklistNavProvider>;
}
