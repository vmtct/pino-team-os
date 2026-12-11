import { HoWorkspace } from "@/app/ho/HoWorkspace";
import { hoAccessDirectoryRenderMode } from "@/lib/ho-access-directory-render.server";
export default async function Page() {
  const productionReadOnly = await hoAccessDirectoryRenderMode("/ho/system/users");
  return <HoWorkspace module="users" productionReadOnly={productionReadOnly} productionAccessReadOnly={productionReadOnly} />;
}
