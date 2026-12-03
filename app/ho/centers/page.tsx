import { HoCenters } from "./HoCenters";
import { headers } from "next/headers";
import { isHoProductionHost } from "@/lib/ho-production-admission";
export default async function HoCentersPage() {
  const productionReadOnly = isHoProductionHost((await headers()).get("host") ?? "");
  return <HoCenters productionReadOnly={productionReadOnly} />;
}
