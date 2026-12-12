import { callBoAccessCoreWithCredential, type BoAccessCoreBinding, type BoAccessRequest } from "./bo-core";
import { teamCredential, TeamAuthError, type TeamAccessEnv } from "./team-auth";
import {m11BoNativeBeEnabled,m11NativeParentApiAllowed,type BoM11NativeEnv} from "./bo-m11-native-be";
import {targetsM11PassApi,m11PassAssignRequest,parseM11PassAssign,projectM11Pass,projectM11PassInventory} from "./bo-m11-pass-contract";
import {authorizeM11PassRequest} from "./bo-m11-workforce-auth";
import {BoShellGateError} from "./bo-shell-gate";
import {targetsM11ParentApi} from "./bo-m11-guest-parent-contract";
import { BO_STAGING_HOSTNAME, normalizeHostname } from "./host-boundary";
import {handleRunningClassCommand,runningClassCommandMethod} from "./running-class-command-handler";

export interface BoWriteEnv extends TeamAccessEnv,BoM11NativeEnv {
  PINO_BO_CORE: BoAccessCoreBinding;
  APP_ENV?: string;
}

const STAFF_ONBOARDING_PATH = "workforce/staff-onboarding";
const PAP21_LEGACY_IMPORT_DRY_RUN = "legacy-imports/pap21/dry-run";
const PAP21_LEGACY_IMPORT_EXECUTE = "legacy-imports/pap21/execute";
const TV_DEVICE_CREATE = "tv/devices";
const TV_POLICY_POST = new Set(["pinoria/tv-config/policy/drafts","pinoria/tv-config/policy/publish","pinoria/tv-config/policy/revert"]);
const MISSION_CATALOG_CREATE = "learning/missions";
const MISSION_CATALOG_UPDATE = /^learning\/missions\/[0-9a-f-]{36}$/;
const TV_DIALOGUE_CONFIG_POST = new Set(["pinoria/tv-config/dialogue/drafts","pinoria/tv-config/dialogue/publish","pinoria/tv-config/dialogue/revert"]);
const TV_SPATIAL_CONFIG_POST = new Set(["pinoria/tv-config/spatial/drafts","pinoria/tv-config/spatial/publish","pinoria/tv-config/spatial/revert"]);
const TV_DEVICE_UPDATE = /^tv\/devices\/[0-9a-f-]{36}\/update$/;
const STAFF_REGISTRATION_SETTINGS_PATH = "workforce/staff-registration-settings";
const STAFF_REGISTRATION_REVIEW_PATH = /^workforce\/staff-registration-requests\/[0-9a-f-]{36}\/(approve|reject)$/;
const LEARNING_SYLLABUS_CREATE = "learning/syllabi";
const LEARNING_SYLLABUS_COMMAND = /^learning\/syllabi\/[0-9a-f-]{36}\/(draft|publish|next-draft|archive)$/;
const LEARNING_SYLLABUS_PROFILE = /^learning\/syllabi\/versions\/[0-9a-f-]{36}\/(artchitect-profile|pianohouse-profile|little-piner-profile)$/;
const ACCESS_ROLE_PATH = "access/roles";
const ACCESS_ROLE_DUPLICATE_PATH = /^access\/roles\/[0-9a-f-]{36}\/duplicate$/;
const ACCESS_ROLE_UPDATE_PATH = /^access\/roles\/[0-9a-f-]{36}\/update$/;
const ACCESS_ROLE_ARCHIVE_PATH = /^access\/roles\/[0-9a-f-]{36}\/archive$/;
const ACCESS_ASSIGNMENT_PATH = "access/assignments";
const ACCESS_ASSIGNMENT_REMOVE_PATH = "access/assignments/remove";
const FOUNDER_MANAGER_POLICY_PATHS = new Set(["access/founder-manager-policy/admit","access/founder-manager-policy/revoke","access/founder-manager-policy/expand"]);
const FOUNDER_MANAGER_POLICY = "PAP-2025-STUDENT-OPERATIONAL-V1";
const FOUNDER_MANAGER_POLICY_V2 = "PAP-2065-OPERATIONAL-V2-PLT-ATTR-2090";
const ACCESS_USER_STATUS_PATH = "access/users/status";
const ACCESS_SUPPORT_SESSION_PATH = "access/support-sessions";
const STAFF_PASSWORD_RESET_PATH = /^access\/users\/[0-9a-f-]{36}\/staff-password\/reset$/;
const STAFF_RECORD_PATH = /^workforce\/staff-records\/[0-9a-f-]{36}$/;
const STAFF_STATUS_PATH = /^workforce\/staff-records\/[0-9a-f-]{36}\/status$/;
const TIMEKEEPING_CORRECTION_PATH = /^workforce\/timekeeping\/[0-9a-f-]{36}\/corrections$/;
const TIMEKEEPING_MISSED_CHECKOUT_PATH = /^workforce\/timekeeping\/[0-9a-f-]{36}\/resolve-missed-checkout$/;
const DELIVERY_POST_PATHS = new Set([
  "delivery/terms",
  "delivery/term-weeks",
  "delivery/learning-spaces",
  "delivery/running-classes",
  "delivery/running-class-blocks",
  "delivery/materializations",
  "delivery/calendar-exclusions",
  "policies/delivery/materialization.v1/versions",
]);
const TERM_WEEK_COMMAND = /^delivery\/term-weeks\/[0-9a-f-]{36}\/(update|delete)$/;
const TERM_NEUTRALIZE_COMMAND = /^delivery\/terms\/[0-9a-f-]{36}\/neutralize$/;
const RUNNING_CLASS_PATCH = /^delivery\/running-classes\/[0-9a-f-]{36}$/;
const STUDENT_PROFILE_PATCH = /^students\/[0-9a-f-]{36}$/;
const STUDENT_GENDER_PATCH = /^students\/[0-9a-f-]{36}\/gender$/;
const STUDENT_BIRTH_PATCH = /^students\/[0-9a-f-]{36}\/birth-profile$/;
const DELIVERY_CONFIG_LIFECYCLE = /^delivery\/(?:learning-spaces|running-classes)\/[0-9a-f-]{36}\/lifecycle$/;
const DELIVERY_FUTURE_RESERVATION_POLICY_VERSION = "policies/delivery/future_reservation.v1/versions";
const DELIVERY_FUTURE_RESERVATION_POLICY_PUBLISH = /^policies\/delivery\/future_reservation\.v1\/versions\/[0-9a-f-]{36}\/publish$/;
const MATERIALIZATION_PUBLISH = /^policies\/delivery\/materialization\.v1\/versions\/[0-9a-f-]{36}\/publish$/;
const LEARNING_OWNER_PATH = /^sessions\/[0-9a-f-]{36}\/learning-owner$/;
const SESSION_SYLLABUS_BINDING_PATH = /^delivery\/sessions\/[0-9a-f-]{36}\/syllabus-binding$/;
const CALENDAR_EXCLUSION_COMMAND = /^delivery\/calendar-exclusions\/[0-9a-f-]{36}$/;
const PARENT_PIN_PATH = /^identity\/parents\/[0-9a-f-]{36}\/pin\/(issue-initial|reset)$/;
const AFTERSCHOOL_PIN_PATH = /^identity\/afterschool-users\/[0-9a-f-]{36}\/pin\/(issue-initial|reset)$/;
const PERSON_AFTER_SCHOOL_ACTIVATION_PATH = /^identity\/afterschool-users\/person\/[0-9a-f-]{36}\/pin\/issue-initial$/;
const STUDENT_COMPANION_FEED_PATH = /^students\/[0-9a-f-]{36}\/pinoria\/companions\/[0-9a-f-]{36}\/feed$/;
const STUDENT_VISIT_CHECK_IN = "student-visits/check-in";
const STUDENT_VISIT_COMMAND = /^student-visits\/[0-9a-f-]{36}\/(check-out|correct)$/;
const STUDENT_INTAKE_PATH = "student-intakes";
const STUDENT_INTAKE_CENTER_PATH = "student-intakes/center"; // PAP-1908 / SCH-STUDENT-MGMT
const PARENT_CREATE_PATH = "identity/parents";
const PARENT_NAME_PATCH = /^identity\/parents\/[0-9a-f-]{36}$/; // PAP-1763 / SCH-PARENTS-GUARDIANS
// PAP-1181 / PAP-435: narrow Staging QA fixture transport. Core enforces Staging-only, actor+Center ACL and immutable proof.
const STAGING_CENTER_AFFILIATION_FIXTURE_PATH = "staging-fixtures/center-affiliations";
const STUDENT_INTAKE_VOID_PATH = /^student-intakes\/[0-9a-f-]{36}\/void$/;
const ACQUISITION_INTENT_CREATE = "acquisition/intents";
const ACQUISITION_INTENT_COMMAND = /^acquisition\/intents\/[0-9a-f-]{36}\/(contacted|verify-contact|close)$/;
const ACQUISITION_LEAD_ARCHIVE = /^acquisition\/leads\/[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/archive$/;
const PANCAKE_CHANNEL_CONFIG = /^acquisition\/pancake\/channels\/[0-9a-f-]{36}\/configure$/;
const PANCAKE_SETTINGS_COMMAND = "acquisition/pancake/settings";
const BILLING_SALE_PATH = "billing/sales";
const BILLING_TRANSACTION_PATH = /^billing\/bills\/[0-9a-f-]{36}\/transactions$/;
const BILLING_BILL_VOID_PATH = /^billing\/bills\/[0-9a-f-]{36}\/void$/;
const BILLING_TRANSACTION_VOID_PATH = /^billing\/transactions\/[0-9a-f-]{36}\/void$/;
const CATALOG_PATH_CREATE = "catalog/paths";
const CATALOG_PATH_UPDATE = /^catalog\/paths\/([0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/;
const SPECIALTY_FAMILY_CREATE_PATH = "catalog/specialty-families";
const SPECIALTY_MODULE_CREATE_PATH = "catalog/specialty-modules";
const SPECIALTY_OFFER_CREATE_PATH = "specialty/offers";
const SPECIALTY_OFFER_CONFIG_PATH = /^specialty\/offers\/([0-9a-f-]{36})\/configure$/;
const SPECIALTY_RELIC_CREATE_PATH = "specialty/relics";
const SPECIALTY_REWARD_CREATE_PATH = "specialty/rewards";
const SPECIALTY_PURCHASE_EVALUATE_PATH = "specialty/purchases/evaluate";
const SPECIALTY_PURCHASE_CREATE_PATH = "specialty/purchases";
const SPECIALTY_CLAIM_PATH = /^specialty\/allocations\/[0-9a-f-]{36}\/claims$/;
const SPECIALTY_COMPLETE_PATH = /^specialty\/allocations\/[0-9a-f-]{36}\/complete$/;
const SPECIALTY_PHYSICAL_FULFILL_PATH = /^specialty\/physical-rewards\/[0-9a-f-]{36}\/fulfill$/;
const SPECIALTY_POLICY_VERSION = /^policies\/specialty\/(purchase\.v1|session_settlement\.v1|completion\.v1|reward\.v1)\/versions$/;
const SPECIALTY_POLICY_PUBLISH = /^policies\/specialty\/(purchase\.v1|session_settlement\.v1|completion\.v1|reward\.v1)\/versions\/[0-9a-f-]{36}\/publish$/;
const SUBSCRIPTION_CREATE_PATH = "subscriptions";
const SUBSCRIPTION_COMMAND_PATH = /^subscriptions\/[0-9a-f-]{36}\/(activate|renew|supersede|cancel|neutralize|service-grants|pauses|renewal-grace)$/;
const SUBSCRIPTION_NEUTRALIZE_PATH = /^subscriptions\/[0-9a-f-]{36}\/neutralize$/;
const SUBSCRIPTION_PAUSE_CANCEL_PATH = /^subscription-pauses\/[0-9a-f-]{36}\/cancel$/;
const RENEWAL_GRACE_REVOKE_PATH = /^renewal-grace\/[0-9a-f-]{36}\/revoke$/;
const ENROLLMENT_CREATE_PATH = "enrollments";
const ENROLLMENT_COMMAND_PATH = /^enrollments\/[0-9a-f-]{36}\/(transfer|end)$/;
const ENROLLMENT_BULK_PATHS = new Set(["enrollments/bulk-preflight", "enrollments/bulk-place"]);
const OPEN_STUDIO_LISTING_CREATE = "open-studio/listings";
const OPEN_STUDIO_LISTING_COMMAND = /^open-studio\/listings\/[0-9a-f-]{36}\/(publish|close|cancel)$/;
const OPEN_STUDIO_CENTER_COMMAND = /^open-studio\/(member-path-centers|member-centers)\/(assign|reassign)$/;
const OPEN_STUDIO_PASS_ISSUE = new Set(["open-studio/passes/issue-monthly-path", "open-studio/passes/issue-bring-a-friend"]);
const OPEN_STUDIO_PASS_REVOKE = /^open-studio\/passes\/[0-9a-f-]{36}\/revoke$/;
const OPEN_STUDIO_ADMISSION = "open-studio/admission";
const WORKFORCE_POLICY_VERSION = /^policies\/workforce\/(AVAILABILITY_ELIGIBILITY|TIMEKEEPING_ELIGIBILITY|AVAILABILITY_WINDOW_V1|PLANNING_WINDOW_V1)\/versions$/;
const WORKFORCE_POLICY_PUBLISH = /^policies\/workforce\/(AVAILABILITY_ELIGIBILITY|TIMEKEEPING_ELIGIBILITY|AVAILABILITY_WINDOW_V1|PLANNING_WINDOW_V1)\/versions\/[0-9a-f-]{36}\/publish$/;
const OPEN_STUDIO_POLICY_VERSION = /^policies\/open_studio\/(monthly_path_pass\.v1|bring_a_friend\.v1|public_acquisition\.v1|cancellation\.v1)\/versions$/;
const OPEN_STUDIO_POLICY_PUBLISH = /^policies\/open_studio\/(monthly_path_pass\.v1|bring_a_friend\.v1|public_acquisition\.v1|cancellation\.v1)\/versions\/[0-9a-f-]{36}\/publish$/;
const PRACTICE_REPERTOIRE_GRANT = "practice/repertoire-access/grants";
const PRACTICE_REPERTOIRE_REVOKE = /^practice\/repertoire-access\/grants\/[0-9a-f-]{36}\/revoke$/;
const PRACTICE_RESOURCE_CREATE = "practice/resources";
const PRACTICE_RESOURCE_DRAFT = /^practice\/resources\/[0-9a-f-]{36}\/drafts$/;
const PRACTICE_VERSION_COMMAND = /^practice\/versions\/[0-9a-f-]{36}(?:\/(?:pages|publish))?$/;
const WARD_CATALOG_WRITE = /^pinoria\/ward\/catalog\/(items|variants)(?:\/[0-9a-f-]{36})?$/;
const WARD_SET_WRITE = /^pinoria\/ward\/sets(?:\/[0-9a-f-]{36}(?:\/members)?)?$/;
const WARD_SET_MEDIA = "pinoria/ward/set-webm-assets";
const WEB_CMS_WRITE = /^web-cms\/slots\/[0-9a-f-]{36}\/(draft|publish|rollback)$/;
const WARD_LEARNER_WRITE = /^pinoria\/ward\/learners\/[0-9a-f-]{36}\/(grants|revocations|loadout|accessories)$/;
const PINORIA_ONBOARDING_SET_WRITE = /^pinoria\/onboarding\/sets\/[0-9a-f-]{36}$/;
const PINORIA_ONBOARDING_GRANT_WRITE = /^pinoria\/onboarding\/(students|staff)\/[0-9a-f-]{36}\/grant$/;
const PINORIA_WORLD_WRITE = /^(?:pinoria\/worlds|pinoria\/worlds\/[0-9a-f-]{36}|pinoria\/worlds\/[0-9a-f-]{36}\/scenes|pinoria\/worlds\/scenes\/[0-9a-f-]{36}|pinoria\/worlds\/scenes\/[0-9a-f-]{36}\/layers|pinoria\/worlds\/layers\/[0-9a-f-]{36}|pinoria\/worlds\/learners\/[0-9a-f-]{36}\/instances|pinoria\/worlds\/instances\/[0-9a-f-]{36}(?:\/(?:set-live|revoke|reactivate))?|pinoria\/worlds\/instances\/[0-9a-f-]{36}\/scenes\/[0-9a-f-]{36}|pinoria\/worlds\/instances\/[0-9a-f-]{36}\/layers\/[0-9a-f-]{36})$/;
const PINORIA_WORLD_MEDIA = "pinoria/worlds/media";

function isAllowedPinoriaWorldMethod(method: string, path: string): boolean {
  if (method === "POST") return /^pinoria\/worlds\/learners\/[0-9a-f-]{36}\/instances$/.test(path)
    || /^pinoria\/worlds\/instances\/[0-9a-f-]{36}\/(?:set-live|revoke|reactivate)$/.test(path);
  if (method === "PUT") return /^pinoria\/worlds\/instances\/[0-9a-f-]{36}\/(?:scenes|layers)\/[0-9a-f-]{36}$/.test(path);
  if (method === "DELETE") return /^pinoria\/worlds\/instances\/[0-9a-f-]{36}$/.test(path);
  return false;
}

export async function handleBoWriteRequest(
  request: Request,
  env: BoWriteEnv,
  path: string,
  _legacyKeyResolver?: unknown,
): Promise<Response> {
  try {
    const passUrl=new URL(request.url);
    if(passUrl.hostname==="bo.pinohouse.art"&&targetsM11PassApi(passUrl.pathname,request.headers)){
      if(path!=="open-studio/walkin/assign"||!m11PassAssignRequest(passUrl,request.method,request.headers))return json({error:{code:"PLATFORM_NOT_FOUND"}},404);
      return await handleNativePassAssign(request,env,path);
    }
    // PAP-1043 / PAP-2225: exact scoped Staging commands, never generic legacy writes.
    if(runningClassCommandMethod(path))return handleRunningClassCommand(request,env,path);
    // PAP-2097 / PNR-WORLD: definition writes belong to HO. Reject before body, auth or RPC.
    if (/^pinoria\/worlds(?:\/|$)/.test(path) && !isAllowedPinoriaWorldMethod(request.method, path)) {
      return json({ error: { code: "ACCESS_PERMISSION_DENIED", message: "World definition writes are restricted to Head Office" } }, 403);
    }
    // PAP-2050: narrow private service-binding transport; Core authenticates
    // the canonical Founder and owns policy admission, CAS and audit.
    if (/^access\/founder-manager-policy(?:\/|$)/i.test(path)) {
      const url = new URL(request.url);
      if (!FOUNDER_MANAGER_POLICY_PATHS.has(path) || env.APP_ENV !== "staging" ||
          url.protocol !== "https:" || url.host !== BO_STAGING_HOSTNAME ||
          normalizeHostname(request.headers.get("host") || url.hostname) !== BO_STAGING_HOSTNAME ||
          url.pathname !== "/api/bo/"+path || url.search || url.hash || url.username || url.password) {
        return json({error:{code:"PLATFORM_NOT_FOUND",message:"Not found"}},404);
      }
      if (request.method !== "POST") return json({error:{code:"PLATFORM_METHOD_NOT_ALLOWED",message:"Method not allowed"}},405);
      if (request.headers.get("origin") !== "https://"+BO_STAGING_HOSTNAME ||
          request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
        return json({error:{code:"PLATFORM_FORBIDDEN",message:"Same-origin JSON required"}},403);
      }
      const credential=await teamCredential(request,env,"BO");
      if (credential.kind !== "password") return json({error:{code:"PLATFORM_FORBIDDEN",message:"Authenticated session required"}},403);
      let raw:unknown;
      try {
        const text=await request.text();
        if(text.length>512) return json({error:{code:"PLATFORM_INVALID_INPUT",message:"Invalid policy command"}},400);
        raw=JSON.parse(text);
      } catch {return json({error:{code:"PLATFORM_INVALID_INPUT",message:"Invalid policy command"}},400);}
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return json({error:{code:"PLATFORM_INVALID_INPUT",message:"Invalid policy command"}},400);
      const form=raw as Record<string,unknown>;
      const expansion=path==="access/founder-manager-policy/expand";
      const exactPolicy=expansion ? FOUNDER_MANAGER_POLICY_V2 : FOUNDER_MANAGER_POLICY;
      if(Object.keys(form).length!==2 || form.policy!==exactPolicy ||
         typeof form.expectedRevision!=="number" || !Number.isSafeInteger(form.expectedRevision) ||
         (expansion ? form.expectedRevision!==1 : path.endsWith("/admit") ? form.expectedRevision!==0 : form.expectedRevision<1)) {
        return json({error:{code:"PLATFORM_INVALID_INPUT",message:"Exact policy and expected revision required"}},400);
      }
      const result=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{
        method:"POST",path,body:{policy:exactPolicy,expectedRevision:form.expectedRevision},
      },credential);
      return json(result.body,result.status,{"x-request-id":result.requestId});
    }

    if ((path === MISSION_CATALOG_CREATE && request.method !== "POST")
      || (MISSION_CATALOG_UPDATE.test(path) && request.method !== "PUT")
      || (TV_POLICY_POST.has(path) && request.method !== "POST")) {
      return json({ error: { code: "PLATFORM_METHOD_NOT_ALLOWED", message: "Method not allowed" } }, 405);
    }
    if ((path === CATALOG_PATH_CREATE && request.method !== "POST") || (CATALOG_PATH_UPDATE.test(path) && request.method !== "PATCH")) {
      return json({ error: { code: "PLATFORM_METHOD_NOT_ALLOWED", message: "Method not allowed" } }, 405);
    }
    if (
      request.method !== "POST"
      && !(request.method === "PATCH" && (CATALOG_PATH_UPDATE.test(path) || RUNNING_CLASS_PATCH.test(path) || STUDENT_PROFILE_PATCH.test(path) || PARENT_NAME_PATCH.test(path) || STUDENT_GENDER_PATCH.test(path) || STUDENT_BIRTH_PATCH.test(path) || WARD_CATALOG_WRITE.test(path) || WARD_SET_WRITE.test(path) || PINORIA_WORLD_WRITE.test(path)))
      && !(request.method === "PUT" && (WARD_SET_WRITE.test(path) || WARD_LEARNER_WRITE.test(path) || PINORIA_ONBOARDING_SET_WRITE.test(path) || PINORIA_WORLD_WRITE.test(path) || MISSION_CATALOG_UPDATE.test(path)))
      && !(request.method === "DELETE" && (PINORIA_ONBOARDING_GRANT_WRITE.test(path) || PINORIA_WORLD_WRITE.test(path)))
    ) return json({ error: { code: "PLATFORM_METHOD_NOT_ALLOWED", message: "Method not allowed" } }, 405);
    if (!isAllowedPostPath(path) && !(request.method === "PATCH" && (RUNNING_CLASS_PATCH.test(path) || STUDENT_PROFILE_PATCH.test(path) || PARENT_NAME_PATCH.test(path) || STUDENT_GENDER_PATCH.test(path))) && !(request.method === "PATCH" && STUDENT_BIRTH_PATCH.test(path))) return json({ error: { code: "PLATFORM_NOT_FOUND", message: "BO operation not found" } }, 404);

    const nativeParent=m11BoNativeBeEnabled(env,"bo.pinohouse.art")&&targetsM11ParentApi("/api/bo/"+path,request.method)&&(new URL(request.url).hostname==="bo.pinohouse.art"||request.headers.get("host")==="bo.pinohouse.art");
    if(nativeParent&&!m11NativeParentApiAllowed(request,env))return json({error:{code:"PLATFORM_NOT_FOUND"}},404);
    const credential = await teamCredential(request, env, "BO");
    if(nativeParent&&(credential.kind!=="password"||request.headers.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session="))))return json({error:{code:"ACCESS_PERMISSION_DENIED"}},403);

    const idempotencyKey = request.headers.get("idempotency-key")?.trim();
    if (((TV_SPATIAL_CONFIG_POST.has(path) || TV_DIALOGUE_CONFIG_POST.has(path)) || TV_POLICY_POST.has(path) || path === MISSION_CATALOG_CREATE || MISSION_CATALOG_UPDATE.test(path) || path === PAP21_LEGACY_IMPORT_EXECUTE || path === BILLING_SALE_PATH || BILLING_TRANSACTION_PATH.test(path) || path === SPECIALTY_PURCHASE_CREATE_PATH || SPECIALTY_CLAIM_PATH.test(path) || SPECIALTY_COMPLETE_PATH.test(path) || SUBSCRIPTION_NEUTRALIZE_PATH.test(path) || path === STAFF_ONBOARDING_PATH || path === PARENT_CREATE_PATH || path === STUDENT_INTAKE_PATH || path === STUDENT_INTAKE_CENTER_PATH || path === STAGING_CENTER_AFFILIATION_FIXTURE_PATH || path === STUDENT_VISIT_CHECK_IN || STUDENT_VISIT_COMMAND.test(path) || path === "delivery/calendar-exclusions" || STUDENT_INTAKE_VOID_PATH.test(path) || path === "delivery/terms" || path === "delivery/term-weeks" || TERM_WEEK_COMMAND.test(path) || TERM_NEUTRALIZE_COMMAND.test(path) || path === ACQUISITION_INTENT_CREATE || ACQUISITION_INTENT_COMMAND.test(path) || ACQUISITION_LEAD_ARCHIVE.test(path) || path === PANCAKE_SETTINGS_COMMAND || PANCAKE_CHANNEL_CONFIG.test(path) || STAFF_REGISTRATION_REVIEW_PATH.test(path) || STAFF_PASSWORD_RESET_PATH.test(path) || LEARNING_OWNER_PATH.test(path) || SESSION_SYLLABUS_BINDING_PATH.test(path) || STUDENT_COMPANION_FEED_PATH.test(path) || isPracticeWritePath(path) || isLearningSyllabusPostPath(path) || WEB_CMS_WRITE.test(path) || TIMEKEEPING_CORRECTION_PATH.test(path) || TIMEKEEPING_MISSED_CHECKOUT_PATH.test(path) || WORKFORCE_POLICY_VERSION.test(path) || WORKFORCE_POLICY_PUBLISH.test(path)) && !idempotencyKey) {
      return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Idempotency-Key is required" } }, 400);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "A JSON request body is required" } }, 400);
    }

    if ((PARENT_PIN_PATH.test(path) || STAFF_PASSWORD_RESET_PATH.test(path)) && (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body as Record<string, unknown>).length !== 0)) {
      return json({ error: { code: "PLATFORM_INVALID_INPUT", message: STAFF_PASSWORD_RESET_PATH.test(path) ? "Staff password reset body must be empty" : "Parent PIN command body must be empty" } }, 400);
    }

    if (STUDENT_COMPANION_FEED_PATH.test(path) && (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body as Record<string, unknown>).length !== 0)) {
      return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Companion Feed request body must be empty" } }, 400);
    }

    const specialtyOfferConfig = SPECIALTY_OFFER_CONFIG_PATH.exec(path);
    // PAP-1426: selected Center is an explicit resource constraint, never a role/grant.
    // Reject malformed, missing or ambiguous Center and any legacy status payload.
    let studentProfileResource: { centerId: string } | undefined;
    const editingGender = STUDENT_GENDER_PATCH.test(path);
    const editingBirth = STUDENT_BIRTH_PATCH.test(path);
    if (request.method === "PATCH" && (STUDENT_PROFILE_PATCH.test(path) || editingGender || editingBirth)) {
      const query = new URL(request.url).searchParams;
      const ids = query.getAll("centerId");
      if ([...query.keys()].length !== 1 || ids.length !== 1 ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ids[0]!)) {
        return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Exactly one authorized Center selection is required" } }, 400);
      }
      if (!editingBirth && (!body || typeof body !== "object" || Array.isArray(body) ||
          Object.keys(body).length !== 2 ||
          Object.keys(body).some(key => key !== (editingGender ? "gender" : "displayName") && key !== "expectedVersion") ||
          (editingGender && !["MALE", "FEMALE"].includes((body as {gender:string}).gender)))) {
        return json({ error: { code: "PLATFORM_INVALID_INPUT", message: editingGender ? "Student gender edit requires MALE or FEMALE and expectedVersion" : "Student name-only edit requires displayName and expectedVersion" } }, 400);
      }
      studentProfileResource = { centerId: ids[0]! };
    }
    let afterschoolPinResource: { centerId: string } | undefined;
    if (request.method === "POST" && (AFTERSCHOOL_PIN_PATH.test(path) || PERSON_AFTER_SCHOOL_ACTIVATION_PATH.test(path))) {
      const query = new URL(request.url).searchParams;
      const ids = query.getAll("centerId");
      if ([...query.keys()].length !== 1 || ids.length !== 1 ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ids[0]!))
        return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Exactly one selected Center is required" } }, 400);
      if (PERSON_AFTER_SCHOOL_ACTIVATION_PATH.test(path)) {
        if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 0)
          return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Person activation accepts an empty body" } }, 400);
      } else if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 1 ||
          !Object.hasOwn(body, "confirmedPhone") ||
          typeof (body as Record<string, unknown>).confirmedPhone !== "string") {
        return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Only confirmedPhone is accepted" } }, 400);
      }
      afterschoolPinResource = { centerId: ids[0]! };
    }

    // PAP-1763: selected Center required on name-only Parent PATCH.
    let parentNameResource: { centerId: string } | undefined;
    if (request.method === "PATCH" && PARENT_NAME_PATCH.test(path)) {
      const query = new URL(request.url).searchParams;
      const ids = query.getAll("centerId");
      if ([...query.keys()].length !== 1 || ids.length !== 1 ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ids[0]!))
        return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Exactly one selected Center is required" } }, 400);
      if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 2 ||
          Object.keys(body).some(key => key !== "displayName" && key !== "expectedVersion") ||
          typeof (body as Record<string, unknown>).displayName !== "string" ||
          !(body as {displayName: string}).displayName.trim() ||
          !Number.isSafeInteger((body as Record<string, unknown>).expectedVersion) ||
          Number((body as Record<string, unknown>).expectedVersion) < 1)
        return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Parent name-only edit requires displayName and expectedVersion" } }, 400);
      parentNameResource = { centerId: ids[0]! };
    }
    // PAP-1550: never infer Parent Center from a body or an unscoped URL.
    let parentCreateResource: { centerId: string } | undefined;
    if (request.method === "POST" && path === PARENT_CREATE_PATH) {
      const query = new URL(request.url).searchParams;
      const ids = query.getAll("centerId");
      if ([...query.keys()].length !== 1 || ids.length !== 1 ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ids[0]!)) {
        return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Exactly one selected Center is required" } }, 400);
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Parent Create form is invalid" } }, 400);
      }
      const form = body as Record<string, unknown>;
      if (Object.keys(form).some(key => key !== "displayName" && key !== "contacts") ||
          typeof form.displayName !== "string" || !form.displayName.trim() ||
          !Array.isArray(form.contacts) || form.contacts.length < 1 || form.contacts.length > 5 ||
          form.contacts.some((raw: unknown) => {
            if (!raw || typeof raw !== "object" || Array.isArray(raw)) return true;
            const value = raw as Record<string, unknown>;
            return Object.keys(value).some(key => !["identifierType", "value", "isPrimary"].includes(key)) ||
              !["PHONE", "EMAIL"].includes(String(value.identifierType)) ||
              typeof value.value !== "string" || !value.value.trim() ||
              (value.isPrimary !== undefined && typeof value.isPrimary !== "boolean");
          })) return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Parent Create form is invalid" } }, 400);
      parentCreateResource = { centerId: ids[0]! };
    }
    // PAP-1908: selected Center Intake uses Core's independent CENTER_ONLY permission.
    // The legacy GLOBAL Founder student-intakes endpoint remains unchanged.
    let studentIntakeCenterResource: { centerId: string } | undefined;
    if (request.method === "POST" && path === STUDENT_INTAKE_CENTER_PATH) {
      const query = new URL(request.url).searchParams;
      const ids = query.getAll("centerId");
      if ([...query.keys()].length !== 1 || ids.length !== 1 ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ids[0]!)) {
        return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Exactly one selected Center is required" } }, 400);
      }
      if (!body || typeof body !== "object" || Array.isArray(body) ||
          Object.keys(body).some(key => !["displayName", "birthYear", "birthMonth", "birthDay",
            "birthPrecision", "relationshipType", "effectiveFrom", "existingParentUserId",
            "guardianDisplayName", "contactType", "contactValue"].includes(key))) {
        return json({ error: { code: "PLATFORM_INVALID_INPUT", message: "Invalid Student Intake payload" } }, 400);
      }
      studentIntakeCenterResource = { centerId: ids[0]! };
    }
    let staffRegistrationResource: {centerId:string}|undefined;
    if (STAFF_REGISTRATION_REVIEW_PATH.test(path)) {
      const query=new URL(request.url).searchParams;
      if(query.size) {
        const ids=query.getAll("centerId");
        if(query.size!==1||ids.length!==1||!/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(ids[0]!))
          return json({error:{code:"PLATFORM_INVALID_INPUT",message:"Exactly one selected Center is required"}},400);
        if(!body||typeof body!=="object"||Array.isArray(body)) return json({error:{code:"PLATFORM_INVALID_INPUT",message:"Invalid review payload"}},400);
        const form=body as Record<string,unknown>;
        const approve=path.endsWith("/approve");
        if(Object.keys(form).some(k=>!(approve?["assignments","pinoriaIdentity","expectedVersion"]:["reason","expectedVersion"]).includes(k))||
            !Number.isSafeInteger(form.expectedVersion)||Number(form.expectedVersion)<1)
          return json({error:{code:"PLATFORM_INVALID_INPUT",message:"Invalid Center review version or payload"}},400);
        staffRegistrationResource={centerId:ids[0]!};
      }
    }
    const coreRequest: BoAccessRequest = specialtyOfferConfig ? {
      method: "PATCH",
      path: `specialty/offers/${specialtyOfferConfig[1]}`,
      body,
    } : {
      method: request.method,
      path,
      body,
      ...(studentProfileResource ? { resource: studentProfileResource } : {}),
      ...(studentIntakeCenterResource ? { resource: studentIntakeCenterResource } : {}),
      ...(parentCreateResource ? { resource: parentCreateResource } : {}),
      ...(parentNameResource ? { resource: parentNameResource } : {}),
      ...(afterschoolPinResource ? { resource: afterschoolPinResource } : {}),
      ...(staffRegistrationResource ? { resource: staffRegistrationResource } : {}),
      ...(idempotencyKey ? { idempotencyKey } : {}),

    };
    const result = await callBoAccessCoreWithCredential(env.PINO_BO_CORE, coreRequest, credential);
    return json(result.body, result.status, { "x-request-id": result.requestId });
  } catch (error) {
    if (error instanceof TeamAuthError) {
      return json({ error: { code: "IDENTITY_AUTHENTICATION_FAILED", message: error.message } }, error.status);
    }
    console.error("BO write facade failure", error instanceof Error ? error.message : "unknown");
    return json({ error: { code: "PLATFORM_INTERNAL_ERROR", message: "An unexpected error occurred" } }, 500);
  }
}

export function shouldReconcileTosAccess(path: string): boolean {
  return path === STAFF_ONBOARDING_PATH
    || (STAFF_REGISTRATION_REVIEW_PATH.test(path) && path.endsWith("/approve"))
    || ACCESS_ROLE_UPDATE_PATH.test(path)
    || ACCESS_ROLE_ARCHIVE_PATH.test(path)
    || path === ACCESS_ASSIGNMENT_PATH
    || path === ACCESS_ASSIGNMENT_REMOVE_PATH
    || path === ACCESS_USER_STATUS_PATH
    || path === ACCESS_SUPPORT_SESSION_PATH
    || STAFF_STATUS_PATH.test(path);
}

export function isPracticeWritePath(path: string): boolean {
  return path === PRACTICE_REPERTOIRE_GRANT || PRACTICE_REPERTOIRE_REVOKE.test(path) || path === PRACTICE_RESOURCE_CREATE || PRACTICE_RESOURCE_DRAFT.test(path) || PRACTICE_VERSION_COMMAND.test(path);
}

export function isLearningSyllabusPostPath(path: string): boolean {
  return path === LEARNING_SYLLABUS_CREATE || LEARNING_SYLLABUS_COMMAND.test(path)
    || LEARNING_SYLLABUS_PROFILE.test(path);
}

export function isOpenStudioPostPath(path: string): boolean {
  return path === OPEN_STUDIO_LISTING_CREATE
    || OPEN_STUDIO_LISTING_COMMAND.test(path)
    || OPEN_STUDIO_CENTER_COMMAND.test(path)
    || OPEN_STUDIO_PASS_ISSUE.has(path)
    || ["open-studio/walkin/batches","open-studio/walkin/assign","open-studio/walkin/revoke","open-studio/walkin/parent-contact-lookup","open-studio/walkin/parent-center-proofs"].includes(path)
    || OPEN_STUDIO_PASS_REVOKE.test(path)
    || path === OPEN_STUDIO_ADMISSION
    || OPEN_STUDIO_POLICY_VERSION.test(path)
    || OPEN_STUDIO_POLICY_PUBLISH.test(path);
}

export function isAllowedPostPath(path: string): boolean {
  return (TV_SPATIAL_CONFIG_POST.has(path) || TV_DIALOGUE_CONFIG_POST.has(path))
    || TV_POLICY_POST.has(path)
    || path === MISSION_CATALOG_CREATE
    || MISSION_CATALOG_UPDATE.test(path)
    || path === PAP21_LEGACY_IMPORT_DRY_RUN
    || path === PAP21_LEGACY_IMPORT_EXECUTE
    || path === TV_DEVICE_CREATE
    || TV_DEVICE_UPDATE.test(path)
    || path === STAFF_ONBOARDING_PATH
    || path === STAFF_REGISTRATION_SETTINGS_PATH
    || STAFF_REGISTRATION_REVIEW_PATH.test(path)
    || path === ACCESS_ROLE_PATH
    || ACCESS_ROLE_DUPLICATE_PATH.test(path)
    || ACCESS_ROLE_UPDATE_PATH.test(path)
    || ACCESS_ROLE_ARCHIVE_PATH.test(path)
    || path === ACCESS_ASSIGNMENT_PATH
    || path === ACCESS_ASSIGNMENT_REMOVE_PATH
    || path === ACCESS_USER_STATUS_PATH
    || path === ACCESS_SUPPORT_SESSION_PATH
    || STAFF_PASSWORD_RESET_PATH.test(path)
    || STAFF_RECORD_PATH.test(path)
    || STAFF_STATUS_PATH.test(path)
    || TIMEKEEPING_CORRECTION_PATH.test(path)
    || TIMEKEEPING_MISSED_CHECKOUT_PATH.test(path)
    || DELIVERY_POST_PATHS.has(path)
    || TERM_WEEK_COMMAND.test(path)
    || TERM_NEUTRALIZE_COMMAND.test(path)
    || DELIVERY_CONFIG_LIFECYCLE.test(path)
    || MATERIALIZATION_PUBLISH.test(path)
    || path === DELIVERY_FUTURE_RESERVATION_POLICY_VERSION
    || DELIVERY_FUTURE_RESERVATION_POLICY_PUBLISH.test(path)
    || LEARNING_OWNER_PATH.test(path)
    || SESSION_SYLLABUS_BINDING_PATH.test(path)
    || CALENDAR_EXCLUSION_COMMAND.test(path)
    || PARENT_PIN_PATH.test(path)
    || AFTERSCHOOL_PIN_PATH.test(path)
    || PERSON_AFTER_SCHOOL_ACTIVATION_PATH.test(path)
    || STUDENT_COMPANION_FEED_PATH.test(path)
    || path === PARENT_CREATE_PATH || path === STUDENT_INTAKE_PATH || path === STUDENT_INTAKE_CENTER_PATH
    || path === STAGING_CENTER_AFFILIATION_FIXTURE_PATH
    || path === STUDENT_VISIT_CHECK_IN
    || STUDENT_VISIT_COMMAND.test(path)
    || STUDENT_INTAKE_VOID_PATH.test(path)
    || path === ACQUISITION_INTENT_CREATE
    || ACQUISITION_INTENT_COMMAND.test(path)
    || ACQUISITION_LEAD_ARCHIVE.test(path)
    || path === PANCAKE_SETTINGS_COMMAND
    || PANCAKE_CHANNEL_CONFIG.test(path)
    || path === SUBSCRIPTION_CREATE_PATH
    || SUBSCRIPTION_COMMAND_PATH.test(path)
    || SUBSCRIPTION_PAUSE_CANCEL_PATH.test(path)
    || RENEWAL_GRACE_REVOKE_PATH.test(path)
    || path === ENROLLMENT_CREATE_PATH
    || ENROLLMENT_COMMAND_PATH.test(path)
    || isPracticeWritePath(path)
    || ENROLLMENT_BULK_PATHS.has(path)
    || isLearningSyllabusPostPath(path)
    || WORKFORCE_POLICY_VERSION.test(path)
    || WORKFORCE_POLICY_PUBLISH.test(path)
    || isOpenStudioPostPath(path)
    || WORKFORCE_POLICY_VERSION.test(path)
    || WORKFORCE_POLICY_PUBLISH.test(path)
    || WARD_CATALOG_WRITE.test(path)
    || WARD_SET_WRITE.test(path)
    || WARD_LEARNER_WRITE.test(path)
    || PINORIA_ONBOARDING_SET_WRITE.test(path)
    || PINORIA_ONBOARDING_GRANT_WRITE.test(path)
    || PINORIA_WORLD_WRITE.test(path)
    || path === PINORIA_WORLD_MEDIA
    || path === WARD_SET_MEDIA
    || path === BILLING_SALE_PATH
    || BILLING_TRANSACTION_PATH.test(path)
    || BILLING_BILL_VOID_PATH.test(path)
    || BILLING_TRANSACTION_VOID_PATH.test(path)
    || path === CATALOG_PATH_CREATE
    || CATALOG_PATH_UPDATE.test(path)
    || path === SPECIALTY_FAMILY_CREATE_PATH
    || path === SPECIALTY_MODULE_CREATE_PATH
    || path === SPECIALTY_OFFER_CREATE_PATH
    || SPECIALTY_OFFER_CONFIG_PATH.test(path)
    || path === SPECIALTY_RELIC_CREATE_PATH
    || path === SPECIALTY_REWARD_CREATE_PATH
    || path === SPECIALTY_PURCHASE_EVALUATE_PATH
    || path === SPECIALTY_PURCHASE_CREATE_PATH
    || SPECIALTY_CLAIM_PATH.test(path)
    || SPECIALTY_COMPLETE_PATH.test(path)
    || SPECIALTY_PHYSICAL_FULFILL_PATH.test(path)
    || SPECIALTY_POLICY_VERSION.test(path)
    || SPECIALTY_POLICY_PUBLISH.test(path)
    || WEB_CMS_WRITE.test(path);
}

/** Compatibility export for the existing onboarding facade tests/callers. */
export const handleBoStaffOnboardingRequest = handleBoWriteRequest;

function json(body: unknown, status: number, headers: HeadersInit = {}): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
}

/** Existing Core atomic assignment; no claim of durable replay where Core has none. */
async function handleNativePassAssign(request:Request,env:BoWriteEnv,path:string){
 let payload:ReturnType<typeof parseM11PassAssign>;try{const raw=await request.text();if(raw.length>2048)throw Error();payload=parseM11PassAssign(JSON.parse(raw));}catch{return json({error:{code:"PLATFORM_INVALID_INPUT"}},400);}
 let dispatched=false;const unknown=()=>json({error:{code:"PASS_ASSIGNMENT_OUTCOME_UNVERIFIED"}},503);
 try{
  const actor=await authorizeM11PassRequest(request,env,payload.centerId,true),credential=await teamCredential(request,env,"BO");
  if(credential.kind!=="password")return json({error:{code:"ACCESS_PERMISSION_DENIED"}},403);
  dispatched=true;
  const result=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{method:"POST",path,body:payload,idempotencyKey:request.headers.get("idempotency-key")!},credential);
  if(result.status!==200)return result.status>=500?unknown():json({error:{code:"PASS_ASSIGNMENT_DENIED_OR_CONFLICT"}},result.status,{"x-request-id":result.requestId});
  const receipt=projectM11Pass((result.body as {data?:unknown}|null)?.data,payload.centerId);
  if(receipt.status!=="ASSIGNED"||receipt.parent_user_id!==payload.parentId||receipt.path_code!==payload.path)return unknown();
  const fresh=await authorizeM11PassRequest(request,env,payload.centerId,true);if(fresh.userId!==actor.userId||fresh.staffMemberId!==actor.staffMemberId)return unknown();
  const reread=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{method:"GET",path:"open-studio/walkin/inventory?centerId="+payload.centerId},credential);
  if(reread.status!==200)return unknown();
  const rows=projectM11PassInventory((reread.body as {data?:unknown}|null)?.data,payload.centerId);
  if(rows.filter(r=>r.id===receipt.id&&r.code===receipt.code&&r.status==="ASSIGNED"&&r.parent_user_id===payload.parentId&&r.path_code===payload.path).length!==1)return unknown();
  const final=await authorizeM11PassRequest(request,env,payload.centerId,true);if(final.userId!==actor.userId||final.staffMemberId!==actor.staffMemberId)return unknown();
  return json({data:receipt},200,{"x-request-id":result.requestId});
 }catch(e){return dispatched?unknown():json({error:{code:"PASS_AUTHORITY_DENIED"}},e instanceof BoShellGateError||e instanceof TeamAuthError?e.status:503);}
}
