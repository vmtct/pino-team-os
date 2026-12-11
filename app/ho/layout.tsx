import "@pino/design-system/components.css";
import { headers } from "next/headers";
import { forbidden, notFound, redirect } from "next/navigation";
import { authorizeHoShellForRender } from "@/lib/ho-render-auth.server";
import { authorizeHoProductionCentersForRender } from "@/lib/ho-production-render-auth.server";
import { BoShellGateError } from "@/lib/bo-shell-gate";
import { safeHoReturnTo } from "@/lib/ho-routes";
import { isHoProductionHost, safeHoProductionReturnTo } from "@/lib/ho-production-admission";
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
    ? safeHoProductionReturnTo(requestHeaders.get("x-pino-ho-return-to"), true)
    : safeHoReturnTo(requestHeaders.get("x-pino-ho-return-to"));
  try {
    if (production) await authorizeHoProductionCentersForRender();
    else await authorizeHoShellForRender();
  } catch (error) {
    if (error instanceof BoShellGateError && error.status === 404) notFound();
    if (error instanceof BoShellGateError && error.code === "ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED") redirect("/staff-password/change" + (returnTo ? "?returnTo=" + encodeURIComponent(returnTo) : ""));
    if (error instanceof BoShellGateError && error.status === 401) redirect("/staff-login" + (returnTo ? "?returnTo=" + encodeURIComponent(returnTo) : ""));
    forbidden();
  }
  if (production) return <ChecklistNavProvider enabled={false}>{children}</ChecklistNavProvider>;
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:ChecklistStageEnv&ChecklistRuntimeEnv};
  const checklistVisible=configuredChecklistRuntime(env)?Boolean(await readHoChecklistAdmissionForRender()):Boolean(configuredChecklistStage(env));
  return <ChecklistNavProvider enabled={checklistVisible}>{children}</ChecklistNavProvider>;
}
