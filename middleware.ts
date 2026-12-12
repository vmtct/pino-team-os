import { NextRequest, NextResponse } from "next/server";
import {TOS_STAGING_RETURN_HOST,safeTosStagingReturnTo} from "@/lib/tos-staging-return-to";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {configuredChecklistStage,checklistStageRoute,checklistStageNavigationUrl,CHECKLIST_STAGE_PATH,CHECKLIST_STAGE_CLASS,CHECKLIST_STAGE_RECEIPT,CHECKLIST_STAGE_BYPASS,type ChecklistStageEnv} from "@/lib/pap2451-checklist-stage-route";
import { HO_STAGING_HOSTNAME, normalizeHostname, decideHostBoundary, requiresBoStaffPasswordSession, requiresTosStaffSession } from "@/lib/host-boundary";
import { boSkeletonRoute, isBoStagingHost, requiresBoStagingPageSession } from "@/lib/bo-skeleton-routing";
import { safeHoReturnTo } from "@/lib/ho-routes";
import { targetsHoProductionHost, type HoProductionAdmissionEnv } from "@/lib/ho-production-admission";
import { handleHoProductionMiddleware } from "@/lib/ho-production-middleware";
import {decideM11ShellRequest,M11_BO_RENDER_PATH,M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER,M11_TOS_ROUTE_HEADER,type M11ShellEnv} from "@/lib/team-m11-shell-admission";
import { BO_RETURN_HEADER, BO_STAGING_RETURN_HOST, safeBoStagingReturnTo } from "@/lib/bo-staging-return-to";

import {RC_REVIEW_PATH} from "@/app/bo/running-classes/running-class-review-query";
import {parseRunningClassStageQuery} from "@/app/bo/running-classes/running-class-stage-admission";
import {canonicalLeadStageQuery} from "@/app/bo/sales/leads/native-lead-query";
import { parseNativePostQuery } from "@/app/bo/piner-posts/native-post-query";
import {CAMERA_STAGE_HOST,CAMERA_STAGE_PATH,parseCameraStageReview} from "@/lib/pap1612-camera-stage-route";
import {invalidStaffPhaseOneRequest} from "@/app/ho/staff/staff-phase-one-route";
import {staffCombinedM1BEnabled,staffCombinedM1BUrl,staffCombinedM1BRecoveryPath,STAFF_COMBINED_M1B_PATH} from "@/app/ho/staff/staff-combined-m1b-route";
import type {StaffReviewEnv} from "@/app/ho/staff/staff-stage-review-route";

export function middleware(request: NextRequest) {
  // Source assets are served only through the authenticated staging controller.
  if (request.nextUrl.pathname.startsWith("/bo-authority-source/")) return new NextResponse("Not Found", { status: 404 });
  const host = request.headers.get("host") ?? request.nextUrl.hostname;
  // PAP-1017: both URL and Host are checked before any generic routing or assets.
  if (targetsHoProductionHost(host) || targetsHoProductionHost(new URL(request.url).host)) {
    let env: HoProductionAdmissionEnv = {};
    try { env = (getCloudflareContext() as unknown as {env: HoProductionAdmissionEnv}).env; }
    catch { /* No trusted runtime context: deny. */ }
    return handleHoProductionMiddleware(request, env);
  }
  // M11 shell navigation has an exact server-owned flag, never broad host or API admission.
  let shellEnv:M11ShellEnv={};
  try{shellEnv=(getCloudflareContext() as unknown as {env:M11ShellEnv}).env;}catch{/* default OFF */}
  const shell=decideM11ShellRequest(request,shellEnv);
  if(shell.kind==="deny")return new NextResponse(null,{status:404,headers:{"cache-control":"no-store"}});
  if(shell.kind==="redirect")return NextResponse.redirect(new URL(shell.path,request.url),307);
  if(shell.kind==="bo-native-api"||shell.kind==="tos-native-api"){
    const forwarded=new Headers(request.headers);
    for(const key of [M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER,M11_TOS_ROUTE_HEADER,"x-pino-bo-runtime-path",BO_RETURN_HEADER,"x-pino-ho-auth-page","x-pino-ho-return-to"])forwarded.delete(key);
    return NextResponse.next({request:{headers:forwarded},headers:{"cache-control":"no-store"}});
  }
  if(shell.kind==="bo"||shell.kind==="tos"||shell.kind==="bo-native"){
    const forwarded=new Headers(request.headers);forwarded.delete(M11_BO_ROUTE_HEADER);forwarded.delete(M11_BO_CENTER_HEADER);forwarded.delete(M11_TOS_ROUTE_HEADER);
    if(!request.cookies.get("pino_staff_password_session")?.value)return NextResponse.redirect(new URL("/staff-login",request.url),307);
    if(shell.kind==="bo-native"){
      forwarded.delete(BO_RETURN_HEADER);forwarded.delete("x-pino-ho-auth-page");forwarded.delete("x-pino-ho-return-to");
      forwarded.set(M11_BO_ROUTE_HEADER,shell.path);forwarded.set(M11_BO_CENTER_HEADER,shell.centerId??"none");forwarded.set("x-pino-bo-runtime-path",shell.path);
      return NextResponse.next({request:{headers:forwarded},headers:{"cache-control":"no-store"}});
    }
    if(shell.kind==="bo"){
      const target=new URL(M11_BO_RENDER_PATH,request.url);
      if(shell.centerId)target.searchParams.set("centerId",shell.centerId);
      forwarded.set(M11_BO_ROUTE_HEADER,shell.path);
      forwarded.set("x-pino-bo-runtime-path",shell.path);
      return NextResponse.rewrite(target,{request:{headers:forwarded},headers:{"cache-control":"no-store"}});
    }
    forwarded.set(M11_TOS_ROUTE_HEADER,shell.path);
    return NextResponse.next({request:{headers:forwarded},headers:{"cache-control":"no-store"}});
  }
  // PAP-2676 + PAP-2418: canonical grammar only after the HO Production guard.
  let staffCombinedEnabled=false,staffCombinedSyntax=false,staffCombinedReturnTo:string|null=null;
  if(normalizeHostname(host)===HO_STAGING_HOSTNAME&&request.nextUrl.pathname===STAFF_COMBINED_M1B_PATH&&["GET","HEAD"].includes(request.method)){
    try{const {env}=getCloudflareContext() as unknown as {env:StaffReviewEnv};staffCombinedEnabled=staffCombinedM1BEnabled(env,normalizeHostname(host));if(staffCombinedEnabled){const q=new URLSearchParams(request.nextUrl.searchParams);if(request.headers.get("rsc")==="1")q.delete("_rsc");const canonical=staffCombinedM1BUrl(q);staffCombinedSyntax=Boolean(canonical);if(canonical)staffCombinedReturnTo=staffCombinedM1BRecoveryPath(canonical);}}catch{/* Existing page admission still requires server proof. */}
  }
  // PAP-2451: only a server-owned staging binding can admit fixture navigation.
  // Page-level auth/actor/Center proof remains mandatory. No caller-supplied flags.
  const checklistPath=request.nextUrl.pathname;
  const checklistTarget=normalizeHostname(host)===BO_STAGING_RETURN_HOST&&
    ((checklistPath===CHECKLIST_STAGE_PATH.class&&request.nextUrl.searchParams.get("record")===CHECKLIST_STAGE_CLASS)||
     (checklistPath.startsWith("/bo/opening-evidence/")&&[CHECKLIST_STAGE_RECEIPT,CHECKLIST_STAGE_BYPASS].some(id=>checklistPath.endsWith("/"+id))));
  let checklistSyntax=false;
  if(checklistTarget){
    try{
      const {env}=getCloudflareContext() as unknown as {env:ChecklistStageEnv};
      const config=configuredChecklistStage(env);
      const q=new URLSearchParams(request.nextUrl.searchParams);
      if(request.headers.get("rsc")==="1")q.delete("_rsc");
      const query=Object.fromEntries([...new Set(q.keys())].map(key=>[key,q.getAll(key)]));
      const url=checklistStageNavigationUrl("https://"+BO_STAGING_RETURN_HOST,checklistPath,query);
      checklistSyntax=Boolean(config&&checklistStageRoute(url,config));
    }catch{/* absent trusted context: keep live-only behavior */}
  }
  // PAP-2181: retire the legacy BO Session Registration UI on Staging only.
  // Never reinterpret a Session/Registration ID as an Enrollment record ID.
  if (normalizeHostname(host) === "bo.staging.pinohouse.art" && (request.method === "GET" || request.method === "HEAD")) {
    const path=request.nextUrl.pathname, query=request.nextUrl.searchParams;
    const oldRegistration=path==="/bo/registrations"||path==="/bo/registrations/";
    const oldEnrollment=(path==="/bo"||path==="/bo/")&&query.getAll("module").length===1&&query.get("module")==="enrollments";
    if(oldRegistration||oldEnrollment){
      const target=request.nextUrl.clone();target.pathname="/bo/enrollments";target.search="";
      const centers=query.getAll("centerId");
      if(centers.length>1||centers.length===1&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(centers[0]!))return new NextResponse("Invalid Center", {status:400,headers:{"cache-control":"no-store"}});
      if(centers.length===1)target.searchParams.set("centerId",centers[0]!);
      const records=query.getAll("record");
      if(oldEnrollment&&records.length===1&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(records[0]!))target.searchParams.set("record",records[0]!);
      return NextResponse.redirect(target,307);
    }
  }
  // Legacy dedicated Subscription URLs are aliases, NOT staging route admissions.
  // One canonical /bo React shell owns the module; existing bookmarks are preserved.
  if (isBoStagingHost(host) && (request.nextUrl.pathname === "/bo/subscriptions" || request.nextUrl.pathname === "/bo/subscriptions/")) {
    const target = request.nextUrl.clone();
    target.pathname = "/bo";
    target.searchParams.set("module", "subscriptions");
    return NextResponse.redirect(target, 307);
  }
  // PAP-1224: BO Staging-only compatibility redirect; keep Production Open Studio unchanged.
  if (isBoStagingHost(host) && ["/bo/open-studio","/bo/open-studio/"].includes(request.nextUrl.pathname)) {
    const target=request.nextUrl.clone();
    target.pathname="/bo/open-studio-passes";
    target.search="";
    return NextResponse.redirect(target,307);
  }
  // Never trust a caller-supplied internal route marker.
  const forwarded = new Headers(request.headers);
  forwarded.delete("x-pino-bo-runtime-path");
  forwarded.delete(M11_BO_ROUTE_HEADER);
  forwarded.delete(M11_BO_CENTER_HEADER);
  forwarded.delete(M11_TOS_ROUTE_HEADER);
  forwarded.delete(BO_RETURN_HEADER);
  if(normalizeHostname(host)===BO_STAGING_RETURN_HOST){
    const ret=safeBoStagingReturnTo(request.nextUrl.pathname+request.nextUrl.search,checklistSyntax);
    if(ret)forwarded.set(BO_RETURN_HEADER,ret);
  }
  forwarded.delete("x-pino-ho-auth-page");
  forwarded.delete("x-pino-ho-return-to");
  if (normalizeHostname(host) === HO_STAGING_HOSTNAME && request.nextUrl.pathname.startsWith("/ho")) {
    const ret = staffCombinedEnabled?staffCombinedReturnTo:safeHoReturnTo(request.nextUrl.pathname + request.nextUrl.search);
    if (ret) forwarded.set("x-pino-ho-return-to",ret);
  }
  if (requiresBoStagingPageSession(host, request.nextUrl.pathname) || requiresBoStaffPasswordSession(host, request.nextUrl.pathname)) forwarded.set("x-pino-bo-runtime-path", request.nextUrl.pathname);
  // Public Staff auth pages must not load the restricted HO authority CSS.
  // The marker is set by middleware, never trusted from caller headers.
  if (normalizeHostname(host) === HO_STAGING_HOSTNAME &&
      ["/staff-login", "/staff-password/change"].includes(request.nextUrl.pathname)) {
    forwarded.set("x-pino-ho-auth-page", "1");
  }
  // PAP-1460 / PNR-TV: retired BO TV route must answer 404 before any
  // BO skeleton or old-host redirects; no login/HO redirect or domain fetch.
  if (/^\/bo\/tvs(?:\/|$)/i.test(request.nextUrl.pathname))
    return new NextResponse("Not Found", { status: 404, headers: { "cache-control": "no-store" } });
  const schoolRoute = boSkeletonRoute(host, request.nextUrl.pathname);
  if (schoolRoute === "redirect") {
    const target = request.nextUrl.clone();
    target.pathname = "/bo";
    return NextResponse.redirect(target, 307);
  }
  const ordinaryDecision = decideHostBoundary(host, request.nextUrl.pathname, request.method);
  // PAP-1612: navigation only. The page still enforces server flag, auth and Center proof.
  const cameraSurface=host===CAMERA_STAGE_HOST.TOS&&request.nextUrl.pathname===CAMERA_STAGE_PATH.TOS?"TOS":
    host===CAMERA_STAGE_HOST.BO&&request.nextUrl.pathname===CAMERA_STAGE_PATH.BO?"BO":null;
  const cameraRequested=!!cameraSurface&&request.nextUrl.searchParams.has("cameraReview")&&["GET","HEAD"].includes(request.method);
  const cameraUrl=new URL(request.nextUrl.href);
  if(request.headers.get("rsc")==="1")cameraUrl.searchParams.delete("_rsc");
  const cameraRoute=cameraRequested&&cameraSurface?parseCameraStageReview(cameraSurface,cameraUrl,{APP_ENV:"staging",BO_CAMERA_M1_REVIEW:"enabled",TOS_CAMERA_M1_REVIEW:"enabled"}):null;
  if(cameraRequested&&!cameraRoute)return new NextResponse("Not Found",{status:404,headers:{"cache-control":"no-store"}});
  const decision=cameraRoute?.surface==="TOS"&&ordinaryDecision.action==="redirect"&&ordinaryDecision.pathname==="/tos-v4"?{action:"next" as const}:ordinaryDecision;

  if (decision.action === "next") {
    if (normalizeHostname(host) === HO_STAGING_HOSTNAME && request.nextUrl.pathname.startsWith("/ho") && !request.cookies.get("pino_staff_password_session")?.value) {
      const login = new URL("/staff-login", request.url);
      const ret = staffCombinedEnabled?staffCombinedReturnTo:safeHoReturnTo(request.nextUrl.pathname + request.nextUrl.search);
      if (ret) login.searchParams.set("returnTo", ret);
      return NextResponse.redirect(login, 307);
    }
    if (requiresTosStaffSession(host, request.nextUrl.pathname) && !request.cookies.get("pino_support_session")?.value && !request.cookies.get("pino_staff_password_session")?.value) {
      const login = new URL(request.url); login.pathname = "/staff-login"; login.search = "";
      if(normalizeHostname(host)===TOS_STAGING_RETURN_HOST&&["GET","HEAD"].includes(request.method)){
        const ret=safeTosStagingReturnTo(request.nextUrl.pathname+request.nextUrl.search);
        if(ret)login.searchParams.set("returnTo",ret);
      }
      return NextResponse.redirect(login, 307);
    }
    // Before React starts streaming: an async layout redirect can otherwise be HTTP 200.
    if ((requiresBoStaffPasswordSession(host, request.nextUrl.pathname) || requiresBoStagingPageSession(host, request.nextUrl.pathname)) && !request.cookies.get("pino_staff_password_session")?.value) {
      const login = new URL(request.url); login.pathname = "/staff-login"; login.search = "";
      if (normalizeHostname(host) === BO_STAGING_RETURN_HOST && ["GET","HEAD"].includes(request.method)) {
        const ret = safeBoStagingReturnTo(request.nextUrl.pathname + request.nextUrl.search,checklistSyntax);
        if (ret) login.searchParams.set("returnTo",ret);
      }
      return NextResponse.redirect(login, 307);
    }
    if (isBoStagingHost(host) && request.nextUrl.pathname===RC_REVIEW_PATH && ["GET","HEAD"].includes(request.method)) {
      const params=new URLSearchParams(request.nextUrl.searchParams);if(request.headers.get("rsc")==="1")params.delete("_rsc");
      if(parseRunningClassStageQuery(params)===null&&!checklistSyntax)return new NextResponse("Not Found",{status:404,headers:{"cache-control":"no-store"}});
    }
    if(checklistTarget&&!checklistSyntax)return new NextResponse("Not Found",{status:404,headers:{"cache-control":"no-store"}});
    // PAP-2386: reject invalid canonical native Post links before streaming.
    if (normalizeHostname(host) === BO_STAGING_RETURN_HOST && request.nextUrl.pathname === "/bo/piner-posts" && ["GET","HEAD"].includes(request.method)) {
      const params=new URLSearchParams(request.nextUrl.searchParams);
      // Next internal RSC cache key is transport metadata, not fixture state.
      if(request.headers.get("rsc")==="1")params.delete("_rsc");
      if(!parseNativePostQuery(params))return new NextResponse("Not Found",{status:404,headers:{"cache-control":"no-store"}});
    }
    // PAP-2288: exact native Lead navigation; no synthetic record can become a real ID.
    if(normalizeHostname(host)===BO_STAGING_RETURN_HOST&&request.nextUrl.pathname==="/bo/sales/leads"&&["GET","HEAD"].includes(request.method)){
      const params=new URLSearchParams(request.nextUrl.searchParams);
      if(request.headers.get("rsc")==="1")params.delete("_rsc");
      if(canonicalLeadStageQuery(params)===null)return new NextResponse("Not Found",{status:404,headers:{"cache-control":"no-store"}});
    }
    // PAP-2395: once native Staff is admitted, reject malformed links before streaming.
    if(staffCombinedEnabled?!staffCombinedSyntax:invalidStaffPhaseOneRequest(normalizeHostname(host),request.nextUrl.pathname,request.method,request.nextUrl.searchParams,request.headers.get("rsc")))
      return new NextResponse("Not Found",{status:404,headers:{"cache-control":"no-store"}});
    // PAP-2369: exact canonical synthetic-only HO preview, reject invalid links before streaming.
    if(normalizeHostname(host)===HO_STAGING_HOSTNAME && request.nextUrl.pathname==="/ho/learning-spaces" && ["GET","HEAD"].includes(request.method)){
      const params=new URLSearchParams(request.nextUrl.searchParams);
      if(request.headers.get("rsc")==="1")params.delete("_rsc");
      if(!safeHoReturnTo(request.nextUrl.pathname+(params.size?"?"+params.toString():"")))return new NextResponse("Not Found",{status:404,headers:{"cache-control":"no-store"}});
    }
    // PAP-2373: reject retired Role fixtures and malformed native links before streaming.
    if(normalizeHostname(host)===HO_STAGING_HOSTNAME && request.nextUrl.pathname==="/ho/system/roles" && ["GET","HEAD"].includes(request.method)){
      const params=new URLSearchParams(request.nextUrl.searchParams);
      if(request.headers.get("rsc")==="1")params.delete("_rsc");
      if(!safeHoReturnTo(request.nextUrl.pathname+(params.size?"?"+params.toString():"")))return new NextResponse("Not Found",{status:404,headers:{"cache-control":"no-store"}});
    }
    // PAP-2394: exact canonical Mission M1-B query validation before streaming.
    if(normalizeHostname(host)===HO_STAGING_HOSTNAME && request.nextUrl.pathname==="/ho/learning/missions" && ["GET","HEAD"].includes(request.method)){
      const params=new URLSearchParams(request.nextUrl.searchParams);
      if(request.headers.get("rsc")==="1")params.delete("_rsc");
      if(!safeHoReturnTo(request.nextUrl.pathname+(params.size?"?"+params.toString():"")))return new NextResponse("Not Found",{status:404,headers:{"cache-control":"no-store"}});
    }
    return NextResponse.next({ request: { headers: forwarded } });
  }
  if (decision.action === "not_found") {
    return new NextResponse("Not Found", { status: 404, headers: { "cache-control": "no-store" } });
  }

  const destination = new URL(request.url);
  destination.host = request.headers.get("host") ?? request.nextUrl.host;
  destination.pathname = decision.pathname;
  destination.search = "";
  return NextResponse.redirect(destination, 307);
}
