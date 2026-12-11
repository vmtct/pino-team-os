import { NextRequest, NextResponse } from "next/server";
import { decideHoProductionIngress, HO_PRODUCTION_ORIGIN, safeHoProductionReturnTo, isHoProductionContentPage, hoProductionAccessReadsEnabled, hoProductionNativeBeEnabled, type HoProductionAdmissionEnv } from "./ho-production-admission";

/** PAP-1017: only trusted server bindings can enter this branch. Session presence
 * is a navigation hint; the protected layout and BFF independently prove Founder. */
export function handleHoProductionMiddleware(request: NextRequest, env: HoProductionAdmissionEnv): NextResponse {
  const decision = decideHoProductionIngress(request, env);
  const denied = () => new NextResponse("Not Found", { status: 404, headers: { "cache-control": "no-store" } });
  if (decision === "deny" || decision === "not_targeted") return denied();
  if (decision === "redirect_centers") return NextResponse.redirect(new URL("/ho/centers", HO_PRODUCTION_ORIGIN), 307);
  const forwarded = new Headers(request.headers);
  for (const key of ["x-pino-ho-auth-page", "x-pino-ho-return-to", "x-pino-bo-runtime-path", "x-pino-bo-return-to"]) forwarded.delete(key);
  const path = request.nextUrl.pathname;
  if (path === "/staff-login" || path === "/staff-password/change") forwarded.set("x-pino-ho-auth-page", "1");
  const accessReads = hoProductionAccessReadsEnabled(env);
  const nativeBe = hoProductionNativeBeEnabled(env);
  if (isHoProductionContentPage(path, accessReads, nativeBe)) {
    const params = new URLSearchParams(request.nextUrl.searchParams);
    if (request.headers.get("rsc") === "1") params.delete("_rsc");
    const ret = safeHoProductionReturnTo(path + (params.size ? "?" + params.toString() : ""), accessReads, nativeBe);
    if (!ret) return denied();
    if (!request.cookies.get("pino_staff_password_session")?.value) {
      const login = new URL("/staff-login", HO_PRODUCTION_ORIGIN);
      login.searchParams.set("returnTo", ret);
      return NextResponse.redirect(login, 307);
    }
    forwarded.set("x-pino-ho-return-to", ret);
  }
  return NextResponse.next({ request: { headers: forwarded } });
}
