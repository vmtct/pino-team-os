import "@pino/design-system/components.css";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { BoApplicationShell } from "./shell/BoApplicationShell";
import { authorizeBoShell, BoShellGateError, type BoShellContext, type BoShellGateEnv } from "@/lib/bo-shell-gate";
import { BoSessionBoundary } from "./BoSessionBoundary";
import { isBoStagingRouteAdmitted } from "./architecture/bo-staging-route-policy";
import { boSkeletonEnabled } from "@/lib/bo-skeleton";
import { boProductionNativeReadsEnabled, type BoProductionNativeReadEnv } from "@/lib/bo-production-native-read";
import { BoRuntimeBoundary } from "./components/registration/BoRuntimeBoundary";
import {m11BoShellEnabled,m11BoShellModule,M11_BO_ROUTE_HEADER,type M11ShellEnv} from "@/lib/team-m11-shell-admission";
import {BO_RETURN_HEADER,BO_STAGING_RETURN_HOST,boStagingAuthPath,safeBoStagingReturnTo} from "@/lib/bo-staging-return-to";
import {m11BoNativeBeEnabled} from "@/lib/bo-m11-native-be";
import {m11BoOperationsModule,m11WorkforceModule} from "@/lib/bo-m11-workforce-contract";
import {authorizeM11BoOperations} from "@/lib/bo-m11-workforce-auth";
import {M11_BO_CENTER_HEADER} from "@/lib/team-m11-shell-admission";

export const dynamic = "force-dynamic";

export default async function BoLayout({ children }: { children: React.ReactNode }) {
  let currentUser: BoShellContext;
  let uiOnly = false;
  let productionNativeReads = false;
  let routePath = "";
  let shellPath:string|undefined;
  let productionNativeParent=false;
  let productionNativeWorkforce=false;
  let returnTo:string|null=null;
  try {
    const incoming = await headers();
    const requestHeaders = new Headers(incoming);
    if(requestHeaders.get("host")===BO_STAGING_RETURN_HOST)returnTo=safeBoStagingReturnTo(requestHeaders.get(BO_RETURN_HEADER),true);
    const { env } = await getCloudflareContext({ async: true }) as unknown as { env: BoShellGateEnv & BoProductionNativeReadEnv & M11ShellEnv };
    currentUser = await authorizeBoShell(requestHeaders, env);
    uiOnly = boSkeletonEnabled(env, requestHeaders.get("host") || "");
    productionNativeReads = boProductionNativeReadsEnabled(env, requestHeaders.get("host") || "");
    routePath = requestHeaders.get("x-pino-bo-runtime-path") || "";
    const candidate=requestHeaders.get(M11_BO_ROUTE_HEADER)??"";
    if(m11BoShellEnabled(env,requestHeaders.get("host")??"")&&m11BoShellModule(candidate)&&candidate===routePath)shellPath=candidate;
    productionNativeParent=m11BoNativeBeEnabled(env,requestHeaders.get("host")??"");
    if(productionNativeParent&&shellPath&&m11BoOperationsModule(shellPath)){
      const selected=requestHeaders.get(M11_BO_CENTER_HEADER);if(selected===null)throw new BoShellGateError(403,"Missing native BO scope");
      await authorizeM11BoOperations(requestHeaders,env,shellPath,selected==="none"?null:selected);
      productionNativeWorkforce=Boolean(m11WorkforceModule(shellPath));
    }
  } catch (error) {
    if (error instanceof BoShellGateError && error.code === "ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED" && returnTo) redirect(boStagingAuthPath("/staff-password/change",returnTo));
    if (error instanceof BoShellGateError && error.status === 401 && returnTo) redirect(boStagingAuthPath("/staff-login",returnTo));
    if (error instanceof BoShellGateError && error.code === "ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED") redirect("/staff-password/change");
    if (error instanceof BoShellGateError && error.status === 401) redirect("/staff-login");
    console.error("BO shell authorization denied", error instanceof Error ? error.message : "unknown");
    forbidden();
  }
  if (uiOnly) {
    if (!isBoStagingRouteAdmitted(routePath) && routePath !== "/bo" && routePath !== "/bo/") redirect("/bo");
  }
  return <>
    {/* Still consumed by retained V2.3 data-grid interiors, never the outer chrome. */}
    <link rel="stylesheet" href="/bo-legacy-foundation.css" />
    <BoSessionBoundary />
    <BoRuntimeBoundary currentUser={{ displayName: currentUser.displayName, email: currentUser.email }} staging={uiOnly} productionNativeReads={productionNativeReads} productionNativeParent={productionNativeParent} productionNativeWorkforce={productionNativeWorkforce}>
      <BoApplicationShell currentUser={{ displayName: currentUser.displayName, email: currentUser.email }} staging={uiOnly} productionNativeReads={productionNativeReads} shellPath={shellPath}>
        {children}
      </BoApplicationShell>
    </BoRuntimeBoundary>
  </>;
}
