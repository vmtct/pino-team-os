import { WorkerEntrypoint } from "cloudflare:workers";
import { verifyPinerSyntheticReview, verifyPinerMemberDestinationsReview, handlePinerPrivatePortfolio, handlePinerHousePinoria } from "./lib/piner-afterschool-pin-bff.mjs";
// PAP-2432 / PAP-1746 PNR-APP-HUB: service-binding fetch only.
export class PinerPrivatePortfolioControlPlane extends WorkerEntrypoint {
  async fetch(request) { return handlePinerPrivatePortfolio(request, this.env); }
}
// PAP-2459: authenticated House read, reachable only by the named Shell binding.
export class PinerHousePinoriaControlPlane extends WorkerEntrypoint {
  async fetch(request) { return handlePinerHousePinoria(request, this.env); }
}
// PAP-2342: private RPC only; no route in default fetch.
export class PinerSyntheticReviewControlPlane extends WorkerEntrypoint {
  async verify(request) { return verifyPinerSyntheticReview(request, this.env); }
  async verifyMemberDestinations(request) { return verifyPinerMemberDestinationsReview(request, this.env); }
}
export { PinerOtpRateGuard } from "./lib/piner-auth-bff.mjs";
import openNextWorker from "./.open-next/worker.js";
import { dispatchPinerAfterschoolPin } from "./lib/piner-afterschool-pin-dispatch.mjs";

const ALLOWED_PREFIXES = [
  "/piner-space",
  "/piner-prototype",
  "/_next/",
  "/cdn-cgi/image/",
];

function isAllowedPath(pathname) {
  return ALLOWED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix));
}

function withNoIndex(response) {
  const staged = new Response(response.body, response);
  staged.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return staged;
}

const stagingWorker = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/api/piner/portfolio" || url.pathname.startsWith("/api/piner/portfolio/")) {
      return new Response(null, { status: 404, headers: {
        "cache-control": "no-store", "x-content-type-options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
      } });
    }

    // PAP-1887 / Epic PAP-1832: pin-only BFF dispatch is staging fail-closed
    // and never falls through to OpenNext or a legacy OTP endpoint.
    const afterschoolResponse = await dispatchPinerAfterschoolPin(request, env);
    if (afterschoolResponse) return withNoIndex(afterschoolResponse);

    if (url.pathname.startsWith("/_next/static/")) {
      return withNoIndex(await env.ASSETS.fetch(request));
    }

    if (url.pathname === "/") {
      return Response.redirect(new URL("/piner-space", url), 302);
    }

    if (!isAllowedPath(url.pathname)) {
      return new Response("Not Found", {
        status: 404,
        headers: {
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow, noarchive",
        },
      });
    }

    return withNoIndex(await openNextWorker.fetch(request, env, ctx));
  },
};

export default stagingWorker;
