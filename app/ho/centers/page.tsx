import { HoCenters } from "./HoCenters";
import { headers } from "next/headers";
import { isHoProductionHost } from "@/lib/ho-production-admission";
import { authorizeHoProductionCentersForRender } from "@/lib/ho-production-render-auth.server";
import { forbidden, notFound } from "next/navigation";
import { BoShellGateError } from "@/lib/bo-shell-gate";
export default async function HoCentersPage() {
  const productionReadOnly = isHoProductionHost((await headers()).get("host") ?? "");
  if (productionReadOnly) {
    try { await authorizeHoProductionCentersForRender(); }
    catch (error) { if (error instanceof BoShellGateError && error.status === 404) notFound(); else forbidden(); }
  }
  return <HoCenters productionReadOnly={productionReadOnly} />;
}
