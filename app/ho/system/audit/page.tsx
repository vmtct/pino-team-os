import { HoWorkspace } from "@/app/ho/HoWorkspace";
import { HoAccessAudit } from "./HoAccessAudit";
import { hoAccessDirectoryRenderMode } from "@/lib/ho-access-directory-render.server";
export default async function Page() {
  const productionReadOnly = await hoAccessDirectoryRenderMode("/ho/system/audit");
  return <HoWorkspace module="audits" content={<HoAccessAudit/>} productionReadOnly={productionReadOnly} productionAccessReadOnly={productionReadOnly}/>;
}
