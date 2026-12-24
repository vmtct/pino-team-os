import application from "./.open-next/worker.js";
import { handleHoStagingRequest } from "./lib/ho-worker-routing.ts";
export * from "./.open-next/worker.js";

// Preserve host policy for shared API requests forwarded by the Founder service.
export default {
  ...application,
  fetch(request, env, ctx) {
    if (env.APP_ENV !== "staging") return new Response("Not Found", {status: 404});
    return handleHoStagingRequest(request, env, () => application.fetch(request, env, ctx));
  }
};
