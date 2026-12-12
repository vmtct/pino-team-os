import { authorizeHoProductionRead, authorizeHoShell, targetsHoProduction, type HoEnv } from "./ho-auth";
import { isHoProductionAccessReadApi } from "./ho-production-admission";
import { BoShellGateError } from "./bo-shell-gate";
import { BO_STAGING_HOSTNAME, HO_STAGING_HOSTNAME } from "./host-boundary";
import { hoAccessReadAllowed, validateHoAuditQuery, projectHoAuditResponse } from "./ho-access-guard";
import {validateHoA1Query} from "./ho-a1-query";
import { callBoAccessCoreWithCredential, type BoAccessRequest } from "./bo-core";
import { teamCredential, TeamAuthError } from "./team-auth";
import {m11BoNativeBeEnabled,m11NativeParentApiAllowed,type BoM11NativeEnv} from "./bo-m11-native-be";
import {guardM11DirectoryRead,guardM11SchoolRead,authorizeM11StaffRead,authorizeM11DiaryRead,authorizeM11MissionRequest,authorizeM11PassRequest} from "./bo-m11-workforce-auth";
import {targetsM11PassApi,m11PassReadApi,projectM11PassInventory,projectM11PassHistory} from "./bo-m11-pass-contract";
import {targetsM11MissionApi,m11MissionReadApi,m11MissionId} from "./bo-m11-mission-contract";
import {parseMissionAssignment,parseLinkedMissionDiaryPage} from "./bo-mission-assignments";
import {projectMissionHistoryPage} from "./mission-history";
import {targetsM11StaffScopedRead,verifyM11StaffCompensation} from "./bo-m11-staff-contract";
import {targetsM11IssuedBill,m11IssuedBillQuery} from "./bo-m11-school-contract";
import {assertBillDraft} from "./bo-bills-api";
import {targetsM11ParentApi} from "./bo-m11-guest-parent-contract";
import { AFTERSCHOOL_HISTORY_READ, afterschoolHistoryCoreRequest, validateAfterschoolHistoryPage } from "./bo-afterschool-history";
import { boPublicViewCoreRoute } from "./bo-public-view-route-guard";

export type BoReadEnv = HoEnv & BoM11NativeEnv;

const DELIVERY_FUTURE_RESERVATION_POLICY_READ = /^policies\/delivery\/future_reservation\.v1\/(effective|stream)$/;
const OPEN_STUDIO_POLICY_READ = /^policies\/open_studio\/(monthly_path_pass\.v1|bring_a_friend\.v1|public_acquisition\.v1|cancellation\.v1)\/(effective|stream)$/;
const WORKFORCE_POLICY_READ = /^policies\/workforce\/(AVAILABILITY_ELIGIBILITY|TIMEKEEPING_ELIGIBILITY|AVAILABILITY_WINDOW_V1|PLANNING_WINDOW_V1)\/(effective|stream)$/;
const PRACTICE_RESOURCE_READ = /^practice\/resources\/[0-9a-f-]{36}$/;
const TV_POLICY_READ = new Set(["pinoria/tv-config/policy/head","pinoria/tv-config/policy/versions","pinoria/tv-config/policy/version","pinoria/tv-config/policy/active"]);
const MISSION_CATALOG_READ = /^learning\/missions(?:\/[0-9a-f-]{36})?$/;
const MISSION_ASSIGNMENT_READ = /^learning\/mission-assignments(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/(?:diaries|history))?)?$/i;
/** PAP-1220: Center/day-scoped BO Diary reads; PAP-2261 adds exact student scope. */
const BO_DIARY_READ = /^learning\/path-diaries(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/mission-links)?)?$/i;
const BO_STUDENT_DIARY_READ = /^learning\/students\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/path-diaries$/i;
const TV_DIALOGUE_CONFIG_READ = new Set(["pinoria/tv-config/dialogue/head","pinoria/tv-config/dialogue/versions","pinoria/tv-config/dialogue/version","pinoria/tv-config/dialogue/active"]);
const TV_SPATIAL_CONFIG_READ = new Set(["pinoria/tv-config/spatial/head","pinoria/tv-config/spatial/versions","pinoria/tv-config/spatial/version","pinoria/tv-config/spatial/active"]);
const WEB_CMS_SLOT_READ = /^web-cms\/slots\/[0-9a-f-]{36}(?:\/history)?$/;
const SESSION_SYLLABUS_BINDING_READ = /^delivery\/sessions\/[0-9a-f-]{36}\/syllabus-binding$/;
const SUBSCRIPTION_PROJECTED_COMPLETION_READ = /^subscriptions\/[0-9a-f-]{36}\/projected-completion$/;
// PAP-1035: Enrollment read routes explicitly admitted after FC E2E found
// BFF 404 before Core. No wildcard write/read admission.
const S3_SUBSCRIPTION_READ = /^subscriptions\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/(?:enrollments|placement))?$/;
const PAP1334_CENTER_DETAIL_READ = /^subscriptions\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/center-detail$/;
// PAP-1334 / PAP-1491: exact immutable owning-Center Subscription directory.
const PAP1334_OWNER_DIRECTORY_READ = "subscriptions/center-directory";
// PAP-1871 / PAP-1350 — exact Center+Student eligible-payer GET, never Parent directory fallback.
const PAP1871_ELIGIBLE_PAYER_READ = "billing/sales/eligible-payers";
const S3_ENROLLMENT_RECORD_READ = /^enrollments\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const S3_ENROLLMENT_CAPACITY_READ = "enrollments/capacity";
const S3_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const AFTERSCHOOL_DIRECTORY_READ = "identity/afterschool-users";
const PERSON_PICKER_READ = "identity/afterschool-users/person-options";
const S3_LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

const BILLING_BILL_READ = /^billing\/bills\/[0-9a-f-]{36}$/;
const SPECIALTY_STUDENT_READ = /^specialty\/students\/[0-9a-f-]{36}$/;
const STUDENT_VISIT_DETAIL_READ = /^student-visits\/[0-9a-f-]{36}$/;
const SPECIALTY_POLICY_READ = /^policies\/specialty\/(purchase\.v1|session_settlement\.v1|completion\.v1|reward\.v1)\/(effective|stream)$/;
/** PAP-1407 / PAP-220: exact BO Center Staff application list and pending Drawer detail. */
const STAFF_CENTER_APPLICATION_READ = /^workforce\/staff-center-registration-requests(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$/i;

function afterschoolDirectoryRequest(url: URL, personPicker = false): BoAccessRequest {
  const cursorKey = personPicker ? "afterPersonId" : "afterParentId";
  const params = url.searchParams;
  for (const key of params.keys()) {
    if (!["centerId", "limit", cursorKey].includes(key) || params.getAll(key).length !== 1) {
      throw new RangeError("Invalid Afterschool directory query");
    }
  }
  const centerId = params.get("centerId");
  const limit = params.get("limit");
  const afterParentId = params.get(cursorKey);
  if (!centerId || !S3_UUID.test(centerId) ||
      (limit !== null && !/^(?:[1-9]|[1-4][0-9]|50)$/.test(limit)) ||
      (afterParentId !== null && !S3_UUID.test(afterParentId))) {
    throw new RangeError("Invalid Afterschool directory scope or cursor");
  }
  const paging = new URLSearchParams();
  if (limit !== null) paging.set("limit", limit);
  if (afterParentId !== null) paging.set(cursorKey, afterParentId);
  return {
    method: "GET",
    path: (personPicker ? PERSON_PICKER_READ : AFTERSCHOOL_DIRECTORY_READ) + (paging.size ? "?" + paging.toString() : ""),
    resource: { centerId },
  };
}

export async function handleBoOperationalReadRequest(
  request: Request,
  env: BoReadEnv,
  path: string,
  _legacyKeyResolver?: unknown,
): Promise<Response> {
  try {
    if (request.method !== "GET") return json({ error: { code: "PLATFORM_METHOD_NOT_ALLOWED", message: "Method not allowed" } }, 405);
    if (!isOperationalReadPath(path)) return json({ error: { code: "PLATFORM_NOT_FOUND", message: "BO operation not found" } }, 404);
    const url = new URL(request.url);
    if (targetsHoProduction(request, url)) {
      const apiPath = "/api/bo/" + path;
      if (path !== "centers" && !isHoProductionAccessReadApi(apiPath)) return json({ error: { code: "PLATFORM_NOT_FOUND" } }, 404);
      await authorizeHoProductionRead(request, url, env, apiPath);
      if (path === "access/audit") validateHoAuditQuery(url.searchParams);
    } else if (url.hostname === HO_STAGING_HOSTNAME) {
      if (!hoAccessReadAllowed(path)) return json({ error: { code: "PLATFORM_NOT_FOUND" } }, 404);
      await authorizeHoShell(request.headers, env);
      const auditRead = path === "access/audit";
      if (auditRead) validateHoAuditQuery(url.searchParams);
      validateHoA1Query(path,url.searchParams);
    }
    if(path===AFTERSCHOOL_DIRECTORY_READ||AFTERSCHOOL_HISTORY_READ.test(path)){const denied=await guardM11DirectoryRead(request,env);if(denied)return denied;}
    const nativeParent=m11BoNativeBeEnabled(env,"bo.pinohouse.art")&&targetsM11ParentApi("/api/bo/"+path,request.method)&&(url.hostname==="bo.pinohouse.art"||request.headers.get("host")==="bo.pinohouse.art");
    if(nativeParent&&!m11NativeParentApiAllowed(request,env))return json({error:{code:"PLATFORM_NOT_FOUND"}},404);
    const nativePass=url.hostname==="bo.pinohouse.art"&&targetsM11PassApi(url.pathname,request.headers);
    const passScope=nativePass?m11PassReadApi(url,request.method):null;
    if(nativePass&&(!passScope||url.pathname!=="/api/bo/"+path))return json({error:{code:"PLATFORM_NOT_FOUND"}},404);
    const passActor=passScope?await authorizeM11PassRequest(request,env,passScope.centerId):null;
    const nativeMission=url.hostname==="bo.pinohouse.art"&&targetsM11MissionApi(url.pathname,request.headers);
    const missionScope=nativeMission?m11MissionReadApi(url,request.method):null;
    if(nativeMission&&(!missionScope||url.pathname!=="/api/bo/"+path))return json({error:{code:"PLATFORM_NOT_FOUND"}},404);
    const missionActor=missionScope?await authorizeM11MissionRequest(request,env,missionScope.centerId):null;
    const nativeDiary=url.hostname==="bo.pinohouse.art"&&BO_DIARY_READ.test(path);
    const diaryProof=nativeDiary?await authorizeM11DiaryRead(request,env):null;
    const credential = await teamCredential(request, env, "BO");
    if((missionActor||passActor)&&credential.kind!=="password")return json({error:{code:"ACCESS_PERMISSION_DENIED"}},403);
    if(diaryProof&&(credential.kind!=="password"||url.pathname!=="/api/bo/"+path))return json({error:{code:"ACCESS_PERMISSION_DENIED"}},403);
    if(nativeParent&&(credential.kind!=="password"||request.headers.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session="))))return json({error:{code:"ACCESS_PERMISSION_DENIED"}},403);
    // PAP-1886 · BO Users TDD / PAP-1832 Piner Identity.
    if (path === AFTERSCHOOL_DIRECTORY_READ || path === PERSON_PICKER_READ) {
      const directoryRequest = afterschoolDirectoryRequest(url, path === PERSON_PICKER_READ);
      const result = await callBoAccessCoreWithCredential(env.PINO_BO_CORE, directoryRequest, credential);
      const body = result.body as { data?: { scopeCenterId?: unknown } } | null;
      if (result.status === 200 && body?.data?.scopeCenterId !== directoryRequest.resource?.centerId) {
        return json({ error: { code: "PLATFORM_INTERNAL_ERROR", message: "Unverified Center scope" } }, 502);
      }
      return json(result.body, result.status, { "x-request-id": result.requestId });
    }
    if (AFTERSCHOOL_HISTORY_READ.test(path)) {
      if (url.hostname !== BO_STAGING_HOSTNAME && url.hostname !== "bo.pinohouse.art") return json({error:{code:"PLATFORM_NOT_FOUND"}},404);
      const history=afterschoolHistoryCoreRequest(path,url);
      const result=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,history.request,credential);
      if(result.status!==200) return json({error:{code:"AFTERSCHOOL_HISTORY_UNAVAILABLE",message:"History unavailable"}},result.status,{"x-request-id":result.requestId});
      try {
        const body=result.body as {data?:unknown}|null;
        const page=validateAfterschoolHistoryPage(body?.data,history.parentId,[],history.cursor,history.limit);
        return json({data:page},200,{"x-request-id":result.requestId});
      } catch {
        return json({error:{code:"PLATFORM_INTERNAL_ERROR",message:"Unverified History response"}},502);
      }
    }

    const readBody = missionScope?.operation==="learners"?{limit:Number(url.searchParams.get("limit")??"100"),...(url.searchParams.has("beforeStudentId")?{beforeStudentId:url.searchParams.get("beforeStudentId")}: {})}:readQueryBody(path, url);
    const nativeBill=m11BoNativeBeEnabled(env,url.hostname)&&targetsM11IssuedBill(url,request.method);
    if(nativeBill){
      const denied=await guardM11SchoolRead(request,env);if(denied)return denied;
      const scope=m11IssuedBillQuery(url,request.method);
      const reject=(status:number)=>json({error:{code:"BILL_RELATION_UNVERIFIED"}},status);
      if(!scope||path!=="billing/bills/"+scope.billId||credential.kind!=="password")return reject(403);
      const resource={centerId:scope.centerId};
      // Never infer issued-Draft ownership from caller Center or from a globally readable Bill.
      // Verify the source Draft with the same private credential, then request the linked Bill only.
      const proof=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{method:"GET",path:"billing/bill-drafts/"+scope.draftId,resource},credential);
      if(proof.status!==200)return reject([401,403,404,409,429,503].includes(proof.status)?proof.status:502);
      const source=(proof.body as {data?:unknown}|null)?.data;
      try{assertBillDraft(source,scope.centerId,scope.draftId);}catch{return reject(403);}
      if(source.status!=="ISSUED"||source.issuedBillId!==scope.billId)return reject(403);
      const summary=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{method:"GET",path,resource},credential);
      if(summary.status!==200)return reject([401,403,404,409,429,503].includes(summary.status)?summary.status:502);
      const data=(summary.body as {data?:{bill?:{id?:string;payerParentUserId?:string;currency?:string};items?:{billId?:string;subscriptionId?:string;studentProfileId?:string}[];specialtyItems?:{billId?:string}[];transactions?:{billId?:string}[]}}|null)?.data;
      if(data?.bill?.id!==scope.billId||data.bill.payerParentUserId!==source.payerParentUserId||data.bill.currency!==source.currency||!Array.isArray(data.items)||!Array.isArray(data.specialtyItems)||!Array.isArray(data.transactions))return reject(502);
      if(data.items.length!==source.items.length||data.specialtyItems.length!==0||data.items.some(item=>!item||item.billId!==scope.billId||!source.items.some(line=>line.subscriptionId===item.subscriptionId&&line.studentProfileId===item.studentProfileId))||new Set(data.items.map(item=>item.subscriptionId)).size!==data.items.length||data.transactions.some(tx=>!tx||tx.billId!==scope.billId))return reject(502);
      return json(summary.body,200,{"x-request-id":summary.requestId});
    }
    const nativeStaff=url.hostname==="bo.pinohouse.art"&&targetsM11StaffScopedRead(url,request.headers);
    const staffProof=nativeStaff?await authorizeM11StaffRead(request,env):null;
    if(staffProof&&(credential.kind!=="password"||url.pathname!=="/api/bo/"+path))return json({error:{code:"ACCESS_PERMISSION_DENIED"}},403);
    const readResource = staffProof?{centerId:staffProof.scope.centerId}:readQueryResource(path, url);
    // PAP-1536: the exact Center query is forwarded to the mounted Core
    // membership reader. Release only after its exact serving contract is verified.
    const corePath = readCorePath(path, url);
    const result = await callBoAccessCoreWithCredential(env.PINO_BO_CORE, { method: "GET", path: corePath, ...(readResource ? { resource: readResource } : {}), ...(readBody ? { body: readBody } : {}) }, credential);
    if(passScope&&passActor&&result.status===200){
      const fresh=await authorizeM11PassRequest(request,env,passScope.centerId);
      if(fresh.userId!==passActor.userId||fresh.staffMemberId!==passActor.staffMemberId)return json({error:{code:"ACCESS_PERMISSION_DENIED"}},403);
      try{const raw=(result.body as {data?:unknown}|null)?.data;
       if(passScope.operation==="inventory")return json({data:projectM11PassInventory(raw,passScope.centerId,Number(url.searchParams.get("limit")??"100"))},200,{"x-request-id":result.requestId});
       if(passScope.operation==="history")return json({data:projectM11PassHistory(raw,passScope.centerId)},200,{"x-request-id":result.requestId});
       if(!raw||typeof raw!=="object"||!("scopeCenterId" in raw)||raw.scopeCenterId!==passScope.centerId)throw Error("Unverified Parent scope");
      }catch{return json({error:{code:"UNVERIFIED_PASS_SCOPE"}},502);}
    }
    if(missionScope&&missionActor&&result.status===200){
      const fresh=await authorizeM11MissionRequest(request,env,missionScope.centerId);
      if(fresh.userId!==missionActor.userId||fresh.staffMemberId!==missionActor.staffMemberId)return json({error:{code:"ACCESS_PERMISSION_DENIED"}},403);
      try{
        const data=(result.body as {data?:unknown}|null)?.data,centerId=missionScope.centerId,assignmentId=missionScope.assignmentId;
        if(missionScope.operation==="list"){
          if(!Array.isArray(data)||data.length>Number(url.searchParams.get("limit")??"50"))throw Error("Invalid Mission list");
          const rows=data.map(r=>parseMissionAssignment(r,centerId));if(new Set(rows.map(r=>r.id)).size!==rows.length||rows.some(r=>url.searchParams.has("studentId")&&r.studentId!==url.searchParams.get("studentId")||url.searchParams.has("missionId")&&r.missionId!==url.searchParams.get("missionId")||url.searchParams.has("status")&&r.status!==url.searchParams.get("status")))throw Error("Invalid Mission list scope");
          return json({data:rows},200,{"x-request-id":result.requestId});
        }
        if(missionScope.operation==="detail")return json({data:parseMissionAssignment(data,centerId,assignmentId!)},200,{"x-request-id":result.requestId});
        if(missionScope.operation==="diaries")parseLinkedMissionDiaryPage(data,centerId,assignmentId!);
        if(missionScope.operation==="history")projectMissionHistoryPage(data,{type:"student_mission_assignment",id:assignmentId!});
        if(missionScope.operation==="learners"){
          if(!Array.isArray(data)||data.length>Number(url.searchParams.get("limit")??"100")||data.some(r=>!r||!m11MissionId(r.id)||typeof r.displayName!=="string"||!r.displayName.trim()||r.displayName.length>500)||new Set(data.map(r=>r.id)).size!==data.length)throw Error("Invalid learner name projection");
          return json({data:data.map(r=>({id:r.id,displayName:r.displayName}))},200,{"x-request-id":result.requestId});
        }
      }catch{return json({error:{code:"UNVERIFIED_MISSION_SCOPE"}},502);}
    }
    if(diaryProof&&result.status===200){
      const fresh=await authorizeM11DiaryRead(request,env);
      if(fresh.actor.userId!==diaryProof.actor.userId||fresh.actor.staffMemberId!==diaryProof.actor.staffMemberId)return json({error:{code:"ACCESS_PERMISSION_DENIED"}},403);
      const data=(result.body as {data?:unknown}|null)?.data as any,centerId=diaryProof.scope.centerId;
      if(path==="learning/path-diaries"){
        if(!data||data.centerId!==centerId||data.localDate!==url.searchParams.get("localDate")||!Array.isArray(data.diaries)||data.diaries.length>100||data.diaries.some((r: any)=>!r||r.centerId!==centerId))return json({error:{code:"UNVERIFIED_DIARY_SCOPE"}},502);
      }else if(path.endsWith("/mission-links")){
        const diaryId=path.split("/")[2];if(!Array.isArray(data)||data.length>100||data.some(r=>!r||r.diaryId!==diaryId))return json({error:{code:"UNVERIFIED_DIARY_RELATION"}},502);
      }else if(!data||data.id!==path.split("/")[2]||data.centerId!==centerId)return json({error:{code:"UNVERIFIED_DIARY_SCOPE"}},502);
    }
    if(staffProof&&result.status===200){
      const fresh=await authorizeM11StaffRead(request,env);
      if(fresh.actor.userId!==staffProof.actor.userId||fresh.actor.staffMemberId!==staffProof.actor.staffMemberId)return json({error:{code:"ACCESS_PERMISSION_DENIED"}},403);
      if(staffProof.scope.staffMemberId){
        const membership=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{method:"GET",path:"workforce/staff-records",resource:{centerId:staffProof.scope.centerId}},credential);
        const members=(membership.body as {data?:unknown}|null)?.data;
        if(membership.status!==200||!Array.isArray(members)||members.filter(m=>m&&typeof m==="object"&&m.id===staffProof.scope.staffMemberId&&Object.keys(m).sort().join(",")==="department,displayLabel,id,roleLabel,status").length!==1)return json({error:{code:"ACCESS_PERMISSION_DENIED"}},403);
        try{const rows=(result.body as {data?:unknown}|null)?.data;const verified=verifyM11StaffCompensation(rows,staffProof.scope.staffMemberId);return json({data:verified},200,{"x-request-id":result.requestId});}
        catch{return json({error:{code:"PLATFORM_INTERNAL_ERROR",message:"Unverified compensation response"}},502);}
      }
    }
    if (path === "workforce/staff-records" && readResource?.centerId && result.status === 200) {
      // Never expose unexpected private fields or an invalid projection.
      const rows = (result.body as { data?: unknown } | null)?.data;
      const fields = ["department", "displayLabel", "id", "roleLabel", "status"];
      if (!Array.isArray(rows) || !rows.every(row => row && typeof row === "object" &&
        Object.keys(row).sort().join(",") === fields.join(",") && typeof row.id === "string" && S3_UUID.test(row.id) &&
        typeof row.displayLabel === "string" && (row.status === "active" || row.status === "inactive") &&
        (row.department === null || typeof row.department === "string") && (row.roleLabel === null || typeof row.roleLabel === "string"))) {
        return json({ error: { code: "PLATFORM_INTERNAL_ERROR", message: "Unverified Staff directory response" } }, 502);
      }
      return json({ data: rows }, 200, { "x-request-id": result.requestId });
    }
    return json((url.hostname === HO_STAGING_HOSTNAME || targetsHoProduction(request, url)) && path === "access/audit" && result.status === 200 ? projectHoAuditResponse(result.body) : result.body, result.status, { "x-request-id": result.requestId });
  } catch (error) {
    if (error instanceof BoShellGateError) return json({ error: { code: "HO_ACCESS_DENIED", message: error.message } }, error.status);
    if (error instanceof RangeError) return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Invalid directory filter" } }, 400);
    if (error instanceof TeamAuthError) {
      return json({ error: { code: "IDENTITY_AUTHENTICATION_FAILED", message: error.message } }, error.status);
    }
    console.error("BO operational read facade failure", error instanceof Error ? error.message : "unknown");
    return json({ error: { code: "PLATFORM_INTERNAL_ERROR", message: "An unexpected error occurred" } }, 500);
  }
}

export function isPracticeReadPath(path: string): boolean {
  return path === "practice/authoring-context" || path === "practice/repertoire-access/context" || path === "practice/repertoire-access" || path === "practice/resources" || PRACTICE_RESOURCE_READ.test(path);
}

export function isOpenStudioReadPath(path: string): boolean {
  return path.startsWith("open-studio/") || OPEN_STUDIO_POLICY_READ.test(path);
}

export function isStaffRegistrationProtectedReadPath(path: string): boolean {
  return path === "workforce/staff-registration-settings" || path === "workforce/staff-registration-requests" || path === "workforce/staff-registration-eligible-roles";
}

export function isStaffCompensationPath(path: string): boolean {
  const p=path.split("/");
  return (p.length===5||p.length===6) && p[0]==="workforce" && p[1]==="staff-records"
    && /^[0-9a-f-]{36}$/.test(p[2]??"") && p[3]==="private" && p[4]==="compensation"
    && (p.length===5||/^[0-9a-f-]{36}$/.test(p[5]??""));
}

const RUNNING_CLASS_ENROLLMENT_READ = /^delivery\/running-classes\/[0-9a-f-]{36}\/enrollments$/;

export function isOperationalReadPath(path: string): boolean {
  return path === "audit/subject"
    || path === "subscriptions"
    || S3_SUBSCRIPTION_READ.test(path)
    || PAP1334_CENTER_DETAIL_READ.test(path)
    || path === PAP1334_OWNER_DIRECTORY_READ
    || S3_ENROLLMENT_RECORD_READ.test(path)
    || path === S3_ENROLLMENT_CAPACITY_READ
    || path === "billing/product-plans"
    || path === PAP1871_ELIGIBLE_PAYER_READ
    || BILLING_BILL_READ.test(path)
    || path === "specialty/catalog"
    || SPECIALTY_STUDENT_READ.test(path)
    || path === "centers"
    || path === "acquisition/intents"
    || /^acquisition\/intents\/[0-9a-f-]{36}$/.test(path)
    || path === "acquisition/pancake/settings"
    || path === "acquisition/pancake/channels"
    || RUNNING_CLASS_ENROLLMENT_READ.test(path)
    || path === "delivery/bootstrap-state"
    || path === "delivery/calendar-scope"
    || path === "delivery/calendar-exclusions"
    || path === "delivery/calendar-exclusions/preview"
    || path === "path-programs"
    || Boolean(boPublicViewCoreRoute(path, "GET"))
    || path === "running-classes"
    || path === "syllabi"
    || path === "learning/syllabi"
    || MISSION_CATALOG_READ.test(path)
    || MISSION_ASSIGNMENT_READ.test(path)
    || BO_DIARY_READ.test(path)
    || BO_STUDENT_DIARY_READ.test(path)
    || TV_POLICY_READ.has(path)
    || path === "learning/syllabi/owners"
    || path === "learning/syllabi/media"
    || /^learning\/syllabi\/[0-9a-f-]{36}$/.test(path)
    || /^learning\/syllabi\/versions\/[0-9a-f-]{36}\/(artchitect-profile|pianohouse-profile|little-piner-profile)$/.test(path)
    || path === "sessions"
    || path === "classroom/day-headcounts"
    || /^sessions\/[0-9a-f-]{36}\/roster$/.test(path)
    || SESSION_SYLLABUS_BINDING_READ.test(path)
    || path === "tv/displays"
    || path === "tv/devices"
    || path === "tv/operator-health"
    || path === "access/roles"
    || /^access\/roles\/[0-9a-f-]{36}$/.test(path)
    || path === "access/permissions"
    || path === "access/audit"
    || path === "access/users"
    || path === "workforce/staff-records"
    || STAFF_CENTER_APPLICATION_READ.test(path)
    || (isStaffCompensationPath(path) && path.split("/").length===5)
    || path === "workforce/timekeeping"
    || path === "workforce/timekeeping/centers"
    || path === "workforce/staff-registration-settings"
    || path === "workforce/staff-registration-requests"
    || path === "workforce/staff-registration-eligible-roles"
    || TV_SPATIAL_CONFIG_READ.has(path) || TV_DIALOGUE_CONFIG_READ.has(path)
    || path === "pinoria/avatars"
    || path === "pinoria/effects/catalog"
    || path === "pinoria/ward/catalog"
    || path === "pinoria/ward/sets"
    || path === "pinoria/ward/learners"
    || /^pinoria\/ward\/learners\/[0-9a-f-]{36}(?:\/accessories)?$/.test(path)
    || path === "pinoria/ward/set-webm-assets"
    || path === "pinoria/worlds"
    || path === "pinoria/worlds/instances"
    || path === "pinoria/worlds/learners"
    || /^pinoria\/worlds\/learners\/[0-9a-f-]{36}$/.test(path)
    || /^pinoria\/worlds\/instances\/[0-9a-f-]{36}$/.test(path)
    || /^pinoria\/worlds\/students\/[0-9a-f-]{36}\/live$/.test(path)
    || path === "pinoria/onboarding/sets"
    || /^pinoria\/onboarding\/(students|staff)\/[0-9a-f-]{36}$/.test(path)
    || path === "web-cms/slots"
    || WEB_CMS_SLOT_READ.test(path)
    || path === "learners"
    || path === "student-visits"
    || STUDENT_VISIT_DETAIL_READ.test(path)
    || path === "identity/parents"
    || path === "identity/parents/center-search"
    || path === PERSON_PICKER_READ || path === AFTERSCHOOL_DIRECTORY_READ
    || AFTERSCHOOL_HISTORY_READ.test(path)
    || path === "identity/parents/directory"
    || /^identity\/parents\/[0-9a-f-]{36}\/detail$/.test(path)
    || path === "practice/authoring-context"
    || path === "practice/repertoire-access/context"
    || path === "practice/repertoire-access"
    || path === "practice/resources"
    || PRACTICE_RESOURCE_READ.test(path)
    || path === "open-studio/operations"
    || path === "open-studio/listing-catalog"
    || path === "open-studio/learners"
    || path === "open-studio/passes"
    || path === "open-studio/walkin/inventory"
    || path === "open-studio/walkin/history"
    || DELIVERY_FUTURE_RESERVATION_POLICY_READ.test(path)
    || SPECIALTY_POLICY_READ.test(path)
    || OPEN_STUDIO_POLICY_READ.test(path)
    || WORKFORCE_POLICY_READ.test(path)
    || /^open-studio\/passes\/[0-9a-f-]{36}\/claim-eligibility$/.test(path)
    || /^open-studio\/students\/[0-9a-f-]{36}\/lifecycle$/.test(path)
    || /^students\/[0-9a-f-]{36}\/lifecycle$/.test(path)
    || /^students\/[0-9a-f-]{36}\/pinoria$/.test(path)
    || SUBSCRIPTION_PROJECTED_COMPLETION_READ.test(path)
    || /^access\/roles\/[0-9a-f-]{36}$/.test(path)
    || /^workforce\/staff-records\/[0-9a-f-]{36}(?:\/(?:pinoria|private))?$/.test(path)
    || /^sessions\/[0-9a-f-]+\/registrations$/.test(path)
    || /^sessions\/[0-9a-f-]{36}\/learning-owner$/.test(path);
}

/** PAP-1871: one immutable Center claim and one Student; never infer scope or echo arbitrary query fields. */
function eligiblePayerQuery(url:URL):{centerId:string;studentProfileId:string}{
  const params=url.searchParams;
  const keys=[...params.keys()];
  if(keys.length!==2||keys.some(key=>key!=="centerId"&&key!=="studentProfileId"))
    throw new RangeError("Exactly Center and Student are required");
  const centers=params.getAll("centerId"),students=params.getAll("studentProfileId");
  if(centers.length!==1||students.length!==1||!S3_UUID.test(centers[0]!)||!S3_UUID.test(students[0]!))
    throw new RangeError("Invalid Sale payer Center or Student");
  return {centerId:centers[0]!,studentProfileId:students[0]!};
}

export function readCorePath(path: string, url: URL): string {
  if(path===PAP1871_ELIGIBLE_PAYER_READ){
    const {centerId,studentProfileId}=eligiblePayerQuery(url);
    const params=new URLSearchParams({centerId,studentProfileId});
    return path+"?"+params.toString();
  }
  if (MISSION_ASSIGNMENT_READ.test(path)) {
    const params = url.searchParams;
    const collection = path === "learning/mission-assignments";
    const allowed = collection ? ["centerId", "studentId", "missionId", "status", "limit", "offset"] :
        path.endsWith("/diaries") ? ["centerId", "limit", "offset"] : path.endsWith("/history") ? ["centerId", "limit", "cursor"] : ["centerId"];
    for (const key of params.keys()) if (!allowed.includes(key) || params.getAll(key).length !== 1) throw new RangeError("Invalid assignment query");
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuid.test(params.get("centerId") ?? "")) throw new RangeError("Center required");
    for (const key of ["studentId", "missionId"]) if (params.has(key) && !uuid.test(params.get(key)!)) throw new RangeError("Invalid assignment identity");
    if (params.has("status") && !["ASSIGNED", "CANCELLED"].includes(params.get("status")!)) throw new RangeError("Invalid assignment status");
    for (const key of ["limit", "offset"]) if (params.has(key)) {
      const value = params.get(key)!;
      if (!/^(0|[1-9]\d*)$/.test(value) || !Number.isSafeInteger(Number(value)) || (key === "limit" && (Number(value) < 1 || Number(value) > 100))) throw new RangeError("Invalid assignment pagination");
    }
    if (path.endsWith("/history")) {
      const limit = params.get("limit");
      const cursor = params.get("cursor");
      if ((limit !== null && (!/^[1-9][0-9]*$/.test(limit) || Number(limit) > 50)) ||
          (cursor !== null && !/^[A-Za-z0-9_-]{20,2048}$/.test(cursor)))
        throw new RangeError("Invalid protected Mission history pagination");
    }
    return path + "?" + params.toString();
  }
  if (BO_STUDENT_DIARY_READ.test(path)) {
    const studentId=path.split("/")[2];
    if(!studentId||!S3_UUID.test(studentId))throw new RangeError("Student Diary identity required");
    const allowed=["centerId","limit","offset"];
    for(const key of url.searchParams.keys())
      if(!allowed.includes(key)||url.searchParams.getAll(key).length!==1)throw new RangeError("Invalid student Diary query");
    const centerId=url.searchParams.get("centerId");
    if(!centerId||!S3_UUID.test(centerId))throw new RangeError("Student Diary Center required");
    const query=new URLSearchParams({centerId});
    for(const [name,max,min] of [["limit",100,1],["offset",10000,0]] as const){
      const value=url.searchParams.get(name);
      if(value===null)continue;
      if(!/^(0|[1-9][0-9]*)$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)<min||Number(value)>max)
        throw new RangeError("Invalid student Diary pagination");
      query.set(name,value);
    }
    return path+"?"+query.toString();
  }
  if (BO_DIARY_READ.test(path)) {
    const detail = path !== "learning/path-diaries";
    const allowed = detail ? ["centerId"] : ["centerId", "localDate", "limit", "offset"];
    for (const key of url.searchParams.keys())
      if (!allowed.includes(key) || url.searchParams.getAll(key).length !== 1) throw new RangeError("Invalid Diary query");
    const centerId = url.searchParams.get("centerId");
    if (!centerId || !S3_UUID.test(centerId)) throw new RangeError("Diary Center required");
    const query = new URLSearchParams({ centerId });
    if (!detail) {
      const date = url.searchParams.get("localDate");
      if (!date || !S3_LOCAL_DATE.test(date) || !Number.isFinite(Date.parse(date + "T00:00:00Z")) ||
          new Date(date + "T00:00:00Z").toISOString().slice(0, 10) !== date) throw new RangeError("Valid Diary localDate required");
      query.set("localDate", date);
      for (const [name,max,min] of [["limit",100,1],["offset",10000,0]] as const) {
        const value = url.searchParams.get(name);
        if (value === null) continue;
        if (!/^(0|[1-9][0-9]*)$/.test(value) || !Number.isSafeInteger(Number(value)) ||
          Number(value) < min || Number(value) > max) throw new RangeError("Invalid Diary pagination");
        query.set(name,value);
      }
    }
    return path + "?" + query.toString();
  }
  if (path === "open-studio/walkin/history") {
    const params=new URLSearchParams();
    for(const key of url.searchParams.keys()) if(!["passId","centerId"].includes(key)||url.searchParams.getAll(key).length!==1) throw new RangeError("Invalid Pass history query");
    for(const key of ["passId","centerId"]) {
      const v=url.searchParams.get(key);
      if(!v||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) throw new RangeError("Invalid Pass history identifier");
      params.set(key,v);
    }
    return path+"?"+params.toString();
  }
  if (path === "open-studio/walkin/inventory") {
    const query = new URLSearchParams();
    for (const key of url.searchParams.keys()) if (!["centerId","limit"].includes(key) || url.searchParams.getAll(key).length !== 1) throw new RangeError("Invalid Pass inventory query");
    for (const key of ["centerId","limit"]) { const value=url.searchParams.get(key);if(value !== null) query.set(key,value); }
    const encoded=query.toString();return encoded ? path+"?"+encoded : path;
  }
  if (path === "web-cms/slots") {
    const params = new URLSearchParams();
    for (const key of ["site", "page", "includeRetired"] as const) { const value = url.searchParams.get(key); if (value !== null) params.set(key, value); }
    const query = params.toString();
    return query ? `${path}?${query}` : path;
  }
  if (path === "practice/repertoire-access") {
    const params = new URLSearchParams();
    for (const key of ["studentProfileId", "pathProgramId", "effectiveAt"] as const) {
      const value = url.searchParams.get(key);
      if (value !== null) params.set(key, value);
    }
    const query = params.toString();
    return query ? `${path}?${query}` : path;
  }
  if (path === "practice/resources") {
    const pathProgramId = url.searchParams.get("pathProgramId")?.trim() ?? "";
    return pathProgramId ? `${path}?pathProgramId=${encodeURIComponent(pathProgramId)}` : path;
  }
  if (path === "learning/missions") {
    // Core parses the Mission catalog filters from the request path, not the
    // BO facade resource. Strip caller-controlled user/permission fields.
    const params = new URLSearchParams();
    for (const key of ["search", "status", "level", "pathProgramId", "limit", "offset"] as const) {
      const value = url.searchParams.get(key);
      if (value !== null) params.set(key, value);
    }
    const query = params.toString();
    return query ? path + "?" + query : path;
  }
  if (path === "learning/syllabi") {
    const params = new URLSearchParams();
    const ownerType = url.searchParams.get("ownerType");
    const ownerId = url.searchParams.get("ownerId");
    if (ownerType !== null) params.set("ownerType", ownerType);
    if (ownerId !== null) params.set("ownerId", ownerId);
    const query = params.toString();
    return query ? `${path}?${query}` : path;
  }
  return path;
}

export function readQueryResource(path: string, url: URL): BoAccessRequest["resource"] | undefined {
  if (path === "workforce/staff-registration-requests" || path === "workforce/staff-registration-eligible-roles") {
    const params=url.searchParams;
    if (!params.size && path==="workforce/staff-registration-requests") return undefined; // Founder-only legacy in Core.
    const ids=params.getAll("centerId");
    if(params.size!==1 || ids.length!==1 || !S3_UUID.test(ids[0]!)) throw new RangeError("Exactly one selected Center is required");
    return {centerId:ids[0]!};
  }
  if (path === "classroom/day-headcounts") {
    // PAP-1939: this scope is a selector only; Core independently reauthorizes.
    const body = readQueryBody(path, url);
    return { centerId: String(body?.centerId) };
  }
  // PAP-1908: only one explicit authorized Center; never infer GLOBAL from missing Center.
  if (path === "identity/parents/center-search") {
    const params = url.searchParams;
    if ([...params.keys()].some(key => !["centerId", "query", "limit"].includes(key)) ||
        params.getAll("centerId").length !== 1 ||
        params.getAll("query").length > 1 ||
        params.getAll("limit").length > 1) throw new RangeError("Invalid Student Intake Parent search Center");
    const centerId = params.get("centerId")!;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(centerId))
      throw new RangeError("One canonical selected Center is required");
    return { centerId };
  }
  if(path===PAP1871_ELIGIBLE_PAYER_READ){
    // One selector; Core independently authorizes billing.manage, Student view and affiliation.
    const {centerId}=eligiblePayerQuery(url);
    return {centerId};
  }
  // PAP-1334: exact Center claim is only a selector. Core checks immutable ownership and effective ACL.
  if (path === PAP1334_OWNER_DIRECTORY_READ) {
    const centers = url.searchParams.getAll("centerId");
    if (centers.length !== 1 || !S3_UUID.test(centers[0]!)) throw new RangeError("Selected Center required");
    return {centerId:centers[0]!};
  }
  // PAP-1334 / PAP-1491: one explicit selected Center, never a browser
  // permission claim. Core verifies Subscription ownership and effective ACL.
  if (PAP1334_CENTER_DETAIL_READ.test(path)) {
    const keys=[...url.searchParams.keys()];
    const centers=url.searchParams.getAll("centerId");
    if(keys.length!==1||keys[0]!=="centerId"||centers.length!==1||
       !S3_UUID.test(centers[0]!)) throw new RangeError("Selected Subscription Center required");
    return {centerId:centers[0]!};
  }
  // PAP-1536 / Epic PAP-220: forward exactly one canonical Center to
  // Core authorization and membership filtering. Legacy no-Center read
  // remains unchanged; never infer a GLOBAL grant.
  if (path === "workforce/staff-records") {
    const keys = [...url.searchParams.keys()];
    if (!keys.length) return undefined;
    const centers = url.searchParams.getAll("centerId");
    if (keys.length !== 1 || keys[0] !== "centerId" || centers.length !== 1 || !S3_UUID.test(centers[0]!))
      throw new RangeError("Invalid Staff directory Center query");
    return { centerId: centers[0]! };
  }
  if (STAFF_CENTER_APPLICATION_READ.test(path)) {
    // PAP-1407: mandatory single Center, no identity/query overrides.
    const keys = [...url.searchParams.keys()];
    const centers = url.searchParams.getAll("centerId");
    if (keys.length !== 1 || keys[0] !== "centerId" || centers.length !== 1 || !S3_UUID.test(centers[0]!))
      throw new RangeError("Staff application Center is required");
    return { centerId: centers[0]! };
  }
  if (path === "tv/operator-health") {
    const keys=[...url.searchParams.keys()];
    const ids=url.searchParams.getAll("centerId");
    if (keys.length!==1 || keys[0]!=="centerId" || ids.length!==1 ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ids[0]!)) {
      throw new RangeError("Invalid TV Health Center query");
    }
    return {centerId:ids[0]!};
  }

  // PAP-1177: explicit Parent Center is a read constraint, not an ACL grant.
  // The Core Parent Directory and Detail independently verify three scoped
  // permissions and bind SQL to the selected Center before returning a receipt.
  if (path === "identity/parents/directory" || /^identity\/parents\/[0-9a-f-]{36}\/detail$/.test(path)) {
    const ids = url.searchParams.getAll("centerId");
    if (ids.length > 1 || (path !== "identity/parents/directory" && [...url.searchParams.keys()].some(key => key !== "centerId")))
      throw new RangeError("Invalid Parent Center query");
    if (!ids.length) return undefined;
    const centerId = ids[0]!;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(centerId))
      throw new RangeError("Invalid Parent Center");
    return { centerId };
  }
  // PAP-982: resource scope is a selected CENTER reauthorized by Core, not a client grant.
  if (path === "pinoria/avatars") {
    const centerId = url.searchParams.get("centerId");
    return centerId ? { centerId } : undefined;
  }
  // The Core delivery bootstrap accepts an explicit Center resource. Do not
  // invent GLOBAL access for Manager or forward caller-supplied principal fields.
  if (path === "delivery/bootstrap-state" || path === "delivery/calendar-scope") {
    const centers = url.searchParams.getAll("centerId");
    if (centers.length > 1) throw new RangeError("Ambiguous Center");
    const centerId = centers[0]?.trim();
    if (centerId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(centerId)) {
      throw new RangeError("Invalid Center");
    }
    return centerId ? { centerId } : undefined;
  }
  if (isStaffCompensationPath(path)) {
    const centerId=url.searchParams.get("centerId")?.trim();
    return centerId?{centerId}:undefined;
  }
  if (path === "learners" || path === "open-studio/learners" || path === "student-visits" || STUDENT_VISIT_DETAIL_READ.test(path) || /^(?:open-studio\/)?students\/[0-9a-f-]{36}\/lifecycle$/.test(path)) {
    const centerId = url.searchParams.get("centerId")?.trim();
    return centerId ? { centerId } : undefined;
  }
  return undefined;
}

export function readQueryBody(path: string, url: URL): Record<string, unknown> | undefined {
  if (path === "classroom/day-headcounts") {
    const params = url.searchParams;
    if ([...params.keys()].some(key => !["centerId", "localDate"].includes(key)) ||
        params.getAll("centerId").length !== 1 || params.getAll("localDate").length !== 1)
      throw new RangeError("Exact Center and date required");
    const centerId = params.get("centerId")!, localDate = params.get("localDate")!;
    if (!S3_UUID.test(centerId) || !S3_LOCAL_DATE.test(localDate) ||
        !Number.isFinite(Date.parse(localDate + "T00:00:00Z")) ||
        new Date(localDate + "T00:00:00Z").toISOString().slice(0, 10) !== localDate)
      throw new RangeError("Invalid Center/date");
    return { centerId, localDate };
  }
  if (path === "identity/parents/center-search") {
    // BFF does not trust caller-supplied actor/scope; Core separately checks both permissions.
    readQueryResource(path, url); // rejects unknown, duplicate or malformed Center and filters.
    const query = url.searchParams.get("query") ?? "";
    const rawLimit = url.searchParams.get("limit") ?? "20";
    if (query.length > 160 || !/^(?:[1-9]|1[0-9]|2[0-5])$/.test(rawLimit))
      throw new RangeError("Invalid Student Intake Parent search bounds");
    return { query, limit: Number(rawLimit) };
  }
  // PAP-1334: only forward the selected Center and bounded filters. Never call the legacy affiliation directory.
  if (path === PAP1334_OWNER_DIRECTORY_READ) {
    const params = url.searchParams;
    const allowed = new Set(["centerId","query","lifecycle","pathProgramId","limit","beforeCreatedAt","beforeSubscriptionId"]);
    for (const key of params.keys()) if (!allowed.has(key) || params.getAll(key).length !== 1)
      throw new RangeError("Invalid Center Subscription directory query");
    const centerId = params.get("centerId");
    if (!centerId || !S3_UUID.test(centerId)) throw new RangeError("Selected Subscription Center required");
    const body:Record<string,unknown> = {centerId};
    const query = params.get("query");
    if (query !== null) {
      if (query.length > 120 || [...query].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127))
        throw new RangeError("Invalid Subscription search");
      body.query = query;
    }
    const lifecycle = params.get("lifecycle");
    if (lifecycle !== null) {
      if (!["DRAFT","ACTIVE","COMPLETED","SUPERSEDED","CANCELLED"].includes(lifecycle))
        throw new RangeError("Invalid Subscription lifecycle");
      body.lifecycle = lifecycle;
    }
    const pathProgramId = params.get("pathProgramId");
    if (pathProgramId !== null) {
      if (!S3_UUID.test(pathProgramId)) throw new RangeError("Invalid Subscription path");
      body.pathProgramId = pathProgramId;
    }
    const limit = params.get("limit");
    if (limit !== null) {
      if (!/^[1-9][0-9]*$/.test(limit) || !Number.isSafeInteger(Number(limit)) || Number(limit) > 100)
        throw new RangeError("Invalid Subscription page size");
      body.limit = Number(limit);
    }
    const beforeCreatedAt = params.get("beforeCreatedAt");
    const beforeSubscriptionId = params.get("beforeSubscriptionId");
    if ((beforeCreatedAt === null) !== (beforeSubscriptionId === null))
      throw new RangeError("Incomplete Subscription cursor");
    if (beforeCreatedAt !== null && beforeSubscriptionId !== null) {
      if (beforeCreatedAt.length > 48 || !/^\d{4}-\d{2}-\d{2}T/.test(beforeCreatedAt) ||
          !Number.isFinite(Date.parse(beforeCreatedAt)) || !S3_UUID.test(beforeSubscriptionId))
        throw new RangeError("Invalid Subscription cursor");
      body.beforeCreatedAt = beforeCreatedAt;
      body.beforeSubscriptionId = beforeSubscriptionId;
    }
    return body;
  }
  if (path === "pinoria/avatars") {
    const allowed = new Set(["centerId","limit","cursor","q","subjectType","avatarStatus","subjectStatus"]);
    for (const key of url.searchParams.keys()) {
      if (!allowed.has(key) || url.searchParams.getAll(key).length !== 1) throw new RangeError("Invalid Self Directory query field");
    }
    const centerId = url.searchParams.get("centerId");
    if (centerId !== null && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(centerId)) throw new RangeError("Invalid Self Directory Center");
    const body: Record<string, unknown> = {};
    const n = url.searchParams.get("limit");
    if (n !== null) {
      if (!/^[1-9][0-9]*$/.test(n) || !Number.isSafeInteger(Number(n)) || Number(n)>100) throw new RangeError("Invalid Self Directory limit");
      body.limit=Number(n);
    }
    for (const key of ["cursor","q","subjectType","avatarStatus","subjectStatus"] as const) {
      const v=url.searchParams.get(key);
      if (v !== null) body[key]=v;
    }
    if (typeof body.cursor === "string" && (!body.cursor.length || body.cursor.length>4096)) throw new RangeError("Invalid Self Directory cursor");
    if (typeof body.q === "string" && (body.q.length>120 || [...body.q].some(c => c.charCodeAt(0)<32 || c.charCodeAt(0)===127))) throw new RangeError("Invalid Self Directory search");
    if (body.subjectType !== undefined && !["ALL","STAFF","LEARNER"].includes(String(body.subjectType))) throw new RangeError("Invalid Self Directory role");
    if (body.avatarStatus !== undefined && !["ALL","IDENTITY_UNLINKED","SELF_MISSING","NEEDS_REPAIR","NOT_STARTED","IN_PROGRESS","READY"].includes(String(body.avatarStatus))) throw new RangeError("Invalid Self Directory avatar status");
    if (body.subjectStatus !== undefined && !["ALL","ACTIVE","INACTIVE","ARCHIVED","MIXED"].includes(String(body.subjectStatus))) throw new RangeError("Invalid Self Directory subject status");
    return Object.keys(body).length?body:undefined;
  }
  if (RUNNING_CLASS_ENROLLMENT_READ.test(path)) {
    for (const key of url.searchParams.keys()) {
      if (!["limit","beforeFrom","beforeId","beforeRank","asOfLocalDate"].includes(key) || url.searchParams.getAll(key).length !== 1)
        throw new RangeError("Invalid Running Class Enrollment query");
    }
    const n=url.searchParams.get("limit")??"50";
    const limit=Number(n),beforeFrom=url.searchParams.get("beforeFrom"),beforeId=url.searchParams.get("beforeId"),beforeRank=url.searchParams.get("beforeRank"),asOfLocalDate=url.searchParams.get("asOfLocalDate");
    const completeCursor=[beforeFrom,beforeId,beforeRank,asOfLocalDate].every(value=>value===null)||[beforeFrom,beforeId,beforeRank,asOfLocalDate].every(value=>value!==null);
    if (!/^[0-9]+$/.test(n)||!Number.isSafeInteger(limit)||limit<1||limit>100||
        !completeCursor||
        (beforeRank!==null&&(!/^[012]$/.test(beforeRank)))||
        (asOfLocalDate!==null&&!/^\d{4}-\d{2}-\d{2}$/.test(asOfLocalDate))||
        (beforeFrom!==null&&!/^\d{4}-\d{2}-\d{2}$/.test(beforeFrom))||
        (beforeId!==null&&!/^[0-9a-f-]{36}$/.test(beforeId)))
      throw new RangeError("Invalid Running Class Enrollment cursor or limit");
    return {limit,...(beforeFrom===null?{}:{beforeFrom,beforeId,beforeRank:Number(beforeRank),asOfLocalDate})};
  }
  if (path === "audit/subject") {
    const allowed = ["subject_type", "subject_id", "query", "cursor", "limit"];
    for (const key of url.searchParams.keys()) {
      if (!allowed.includes(key) || url.searchParams.getAll(key).length !== 1) throw new RangeError("Invalid audit query");
    }
    const type = url.searchParams.get("subject_type"), id = url.searchParams.get("subject_id");
    const query = url.searchParams.get("query") ?? "", cursor = url.searchParams.get("cursor");
    const limitText = url.searchParams.get("limit") ?? "50", limit = Number(limitText);
    if (!(type === "student_profile" || type === "running_class" || type === "subscription")
      || !id || !/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)
      || query.length > 120 || [...query].some(c => c.charCodeAt(0) < 32)
      || !/^[0-9]+$/.test(limitText) || !Number.isSafeInteger(limit) || limit < 1 || limit > 50
      || (cursor !== null && (cursor.length === 0 || cursor.length > 2048))) throw new RangeError("Invalid audit query");
    return { subject_type: type, subject_id: id, query, cursor, limit };
  }
  if (TV_SPATIAL_CONFIG_READ.has(path) || TV_DIALOGUE_CONFIG_READ.has(path) || TV_POLICY_READ.has(path)) {
    const supported = path.endsWith("/active") ? ["centerId"] : path.endsWith("/version") ? ["scope","centerId","versionId"] : ["scope","centerId"];
    for (const key of url.searchParams.keys()) if (!supported.includes(key)) throw new RangeError("Unknown spatial config query key");
    const centerId = url.searchParams.get("centerId")?.trim();
    if (path.endsWith("/active")) {
      if (!centerId) throw new RangeError("centerId is required");
      return { centerId };
    }
    const kind = url.searchParams.get("scope");
    if (kind !== "DEFAULT" && kind !== "CENTER") throw new RangeError("Invalid spatial config scope");
    if (kind === "DEFAULT" && centerId) throw new RangeError("Unexpected Center on default scope");
    if (kind === "CENTER" && !centerId) throw new RangeError("Center scope requires centerId");
    const body: Record<string, unknown> = { scope: kind === "DEFAULT" ? {kind:"DEFAULT"} : {kind:"CENTER",centerId} };
    if (path.endsWith("/version")) {
      const versionId = url.searchParams.get("versionId")?.trim();
      if (!versionId) throw new RangeError("versionId is required");
      body.versionId = versionId;
    }
    return body;
  }
  if (S3_SUBSCRIPTION_READ.test(path) || S3_ENROLLMENT_RECORD_READ.test(path) || path === S3_ENROLLMENT_CAPACITY_READ) {
    const params = url.searchParams;
    const placement = path.endsWith("/placement");
    const capacity = path === S3_ENROLLMENT_CAPACITY_READ;
    const allowed = capacity
      ? new Set(["runningClassId","targetLocalDate","subscriptionId","plannedEntryLocalTime","plannedDurationMinutes"])
      : placement ? new Set(["targetLocalDate"]) : new Set<string>();
    for (const key of params.keys()) {
      if (!allowed.has(key) || params.getAll(key).length !== 1) throw new RangeError("Invalid S3 Enrollment query key");
    }
    if (!placement && !capacity) return undefined;
    const targetLocalDate = params.get("targetLocalDate");
    if (!targetLocalDate || !S3_LOCAL_DATE.test(targetLocalDate) ||
        Number.isNaN(Date.parse(targetLocalDate+"T00:00:00Z")) ||
        new Date(targetLocalDate+"T00:00:00Z").toISOString().slice(0,10)!==targetLocalDate) {
      throw new RangeError("Invalid targetLocalDate");
    }
    if (placement) return {targetLocalDate};
    const runningClassId = params.get("runningClassId");
    if (!runningClassId || !S3_UUID.test(runningClassId)) throw new RangeError("Invalid runningClassId");
    const body:Record<string,unknown> = {runningClassId,targetLocalDate};
    const subscriptionId = params.get("subscriptionId");
    if (subscriptionId !== null) {
      if (!S3_UUID.test(subscriptionId)) throw new RangeError("Invalid subscriptionId");
      body.subscriptionId = subscriptionId;
    }
    const plannedEntryLocalTime = params.get("plannedEntryLocalTime");
    if (plannedEntryLocalTime !== null) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(plannedEntryLocalTime)) throw new RangeError("Invalid plannedEntryLocalTime");
      body.plannedEntryLocalTime = plannedEntryLocalTime;
    }
    const duration = params.get("plannedDurationMinutes");
    if (duration !== null) {
      if (!/^[1-9]\d*$/.test(duration) || !Number.isSafeInteger(Number(duration)) || Number(duration)>1440) throw new RangeError("Invalid plannedDurationMinutes");
      body.plannedDurationMinutes = Number(duration);
    }
    return body;
  }
  if (path === "subscriptions") { const result:Record<string,unknown>={}; for(const key of ["query","lifecycle","pathProgramId","centerId","beforeCreatedAt","beforeSubscriptionId"]){ const value=url.searchParams.get(key); if(value!==null&&value!=="")result[key]=value; } const limit=url.searchParams.get("limit"); if(limit!==null&&/^\d+$/.test(limit))result.limit=Number(limit); return result; }
  if (path === "pinoria/worlds/instances") {
    const permitted=["query","worldId","status","limit","offset","sortKey","sortDirection"];
    for(const key of url.searchParams.keys()) if(!permitted.includes(key)) throw new RangeError("Invalid World instance directory query key");
    const body:Record<string,unknown>={};
    for(const key of ["query","worldId","status","sortKey","sortDirection"]) {
      const value=url.searchParams.get(key);
      if(value!==null && value!=="") body[key]=value;
    }
    for(const key of ["limit","offset"]) {
      const value=url.searchParams.get(key);
      if(value!==null) {
        if(!/^(?:0|[1-9][0-9]*)$/.test(value)) throw new RangeError("Invalid directory page");
        body[key]=Number(value);
      }
    }
    if(body.limit!==undefined && ((body.limit as number)<1||(body.limit as number)>100)) throw new RangeError("Invalid directory limit");
    if(body.status && !["LIVE","INACTIVE","REVOKED"].includes(String(body.status))) throw new RangeError("Invalid directory status");
    if(body.sortKey && !["grantedAt","studentName","worldName","status","label"].includes(String(body.sortKey))) throw new RangeError("Invalid directory sort key");
    if(body.sortDirection && !["ASC","DESC"].includes(String(body.sortDirection))) throw new RangeError("Invalid directory sort direction");
    return body;
  }

  if (path === "student-visits" || STUDENT_VISIT_DETAIL_READ.test(path)) {
    const body: Record<string, unknown> = {};
    for (const key of ["centerId", "studentProfileId", "query", "status", "startAt", "endBefore", "sort", "order"] as const) {
      const value = url.searchParams.get(key);
      if (value !== null && value !== "") body[key] = value;
    }
    for (const key of ["limit", "offset"] as const) {
      const value = url.searchParams.get(key);
      if (value !== null && value !== "") body[key] = Number(value);
    }
    return body;
  }
  if (/^pinoria\/onboarding\/(students|staff)\/[0-9a-f-]{36}$/.test(path)) {
    const centerId = url.searchParams.get("centerId")?.trim();
    return centerId ? { centerId } : undefined;
  }
  if (/^workforce\/staff-records\/[0-9a-f-]{36}\/private$/.test(path)) {
    const centerId = url.searchParams.get("centerId")?.trim();
    return centerId ? { centerId } : undefined;
  }
  if (path === "acquisition/intents") {
    const body: Record<string, unknown> = {};
    const status = url.searchParams.get("status");
    const limit = url.searchParams.get("limit");
    if (status) body.status = status;
    if (limit) body.limit = Number(limit);
    return Object.keys(body).length ? body : undefined;
  }
  if (path === "workforce/timekeeping") {
    const body: Record<string, unknown> = {};
    for (const key of ["centerId", "workDate", "startDate", "endDate", "staffMemberId", "status", "cursor"] as const) { const value = url.searchParams.get(key); if (value) body[key] = value; }
    const limit = url.searchParams.get("limit");
    const offset = url.searchParams.get("offset");
    if (limit) body.limit = Number(limit);
    if (offset) body.offset = Number(offset);
    return body;
  }
  if (path === "delivery/calendar-exclusions" || path === "delivery/calendar-exclusions/preview") {
    const body: Record<string, unknown> = {};
    for (const key of ["centerId", "status", "scopeType", "pathProgramId", "runningClassId", "startsOnLocalDate", "endsBeforeLocalDate", "effectiveAt"] as const) {
      const value = url.searchParams.get(key);
      if (value !== null && value !== "") body[key] = value;
    }
    return Object.keys(body).length ? body : undefined;
  }
  if (path === "specialty/catalog") {
    const pathProgramId = url.searchParams.get("pathProgramId")?.trim();
    return pathProgramId ? { pathProgramId } : undefined;
  }
  if (path === "access/audit") {
    const body: Record<string, unknown> = {};
    const limit = url.searchParams.get("limit");
    const offset = url.searchParams.get("offset");
    const query = url.searchParams.get("query");
    const outcome = url.searchParams.get("outcome");
    if (limit) body.limit = Number(limit);
    if (offset) body.offset = Number(offset);
    if (query) body.query = query;
    if (outcome) body.outcome = outcome;
    return Object.keys(body).length ? body : undefined;
  }
  if (path === "identity/parents/directory") {
    // Only normalized, unique numeric pagination reaches the authorized Core read.
    // Never silently ignore unknown/duplicate filters on a private PII directory.
    const allowed = new Set(["limit", "offset", "centerId"]);
    for (const key of url.searchParams.keys()) {
      if (!allowed.has(key) || url.searchParams.getAll(key).length !== 1) {
        throw new RangeError("Invalid Parent Directory query");
      }
    }
    const pageNumber = (key: "limit" | "offset", min: number, max: number) => {
      const value = url.searchParams.get(key);
      if (value === null) return undefined;
      if (!/^(?:0|[1-9][0-9]*)$/.test(value)) throw new RangeError("Invalid Parent Directory page");
      const number = Number(value);
      if (!Number.isSafeInteger(number) || number < min || number > max) {
        throw new RangeError("Invalid Parent Directory page");
      }
      return number;
    };
    const limit = pageNumber("limit", 1, 100);
    const offset = pageNumber("offset", 0, 10000);
    return { ...(limit === undefined ? {} : { limit }), ...(offset === undefined ? {} : { offset }) };
  }
  if (path === "identity/parents") return {
    ...(url.searchParams.get("query") ? { query: url.searchParams.get("query")! } : {}),
    ...(url.searchParams.get("limit") ? { limit: Number(url.searchParams.get("limit")) } : {}),
  };
  if (path === "learners" || path === "open-studio/learners") return {
    ...(url.searchParams.get("query") ? { query: url.searchParams.get("query")! } : {}),
    ...(url.searchParams.get("limit") ? { limit: Number(url.searchParams.get("limit")) } : {}),
    ...(url.searchParams.get("offset") ? { offset: Number(url.searchParams.get("offset")) } : {}),
  };
  if (SUBSCRIPTION_PROJECTED_COMPLETION_READ.test(path)) return { effectiveAt: url.searchParams.get("effectiveAt") };
  if (path === "open-studio/operations") return url.searchParams.get("centerId") ? { centerId: url.searchParams.get("centerId")! } : undefined;
  if (path === "open-studio/listing-catalog") return { ...(url.searchParams.get("centerId") ? { centerId: url.searchParams.get("centerId")! } : {}), ...(url.searchParams.get("effectiveAt") ? { effectiveAt: url.searchParams.get("effectiveAt")! } : {}) };
  if (path === "open-studio/passes") return { houseMembershipId: url.searchParams.get("houseMembershipId"), effectiveAt: url.searchParams.get("effectiveAt") };
  if (/^open-studio\/passes\/[0-9a-f-]{36}\/claim-eligibility$/.test(path)) return {
    listingId: url.searchParams.get("listingId"), participantMode: url.searchParams.get("participantMode"),
    studentProfileId: url.searchParams.get("studentProfileId"), effectiveAt: url.searchParams.get("effectiveAt"),
  };
  if (DELIVERY_FUTURE_RESERVATION_POLICY_READ.test(path) || SPECIALTY_POLICY_READ.test(path) || OPEN_STUDIO_POLICY_READ.test(path) || WORKFORCE_POLICY_READ.test(path)) {
    const targetType = url.searchParams.get("targetType");
    const targetId = url.searchParams.get("targetId");
    return {
      targetType,
      targetId: targetType === "CENTER" ? targetId : null,
      ...(path.endsWith("/effective") ? { effectiveAt: url.searchParams.get("effectiveAt") } : {}),
    };
  }
  return undefined;
}
function json(body: unknown, status: number, headers: HeadersInit = {}): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
}
