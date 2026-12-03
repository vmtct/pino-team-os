// PAP-1017 candidate adapter. Not active until the exact Production config is admitted.
import application from "./.open-next/worker.js";
import { handleHoProductionWorkerRequest, preserveProductionAssetFirst } from "./lib/ho-production-worker-routing.ts";
export * from "./.open-next/worker.js";
export default {
  ...application,
  fetch(request, env, ctx) {
    const invoke = () => application.fetch(request, env, ctx);
    return handleHoProductionWorkerRequest(request, env, invoke,
      () => preserveProductionAssetFirst(request, env, invoke));
  },
};
