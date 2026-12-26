import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("wrangler keeps production ingress gated outside source deploys and preserves private Core bindings", async () => {
  const source = await readFile("wrangler.jsonc", "utf8");
  assert.match(source, /"PINO_BO_CORE"[^\n]+"pino-core"[^\n]+"BoAccessControlPlane"/);
  assert.match(source, /"PINO_TOS_LEARNING_CORE"[^\n]+"pino-core"[^\n]+"TosLearningControlPlane"/);
  assert.doesNotMatch(source, /"(?:tos|bo|team)\.pinohouse\.art"/);
  assert.doesNotMatch(source, /"routes"\s*:/);
  assert.doesNotMatch(source, /"CF_ACCESS_BO_AUD"\s*:/);
});

test("BO facade uses only BO auth and PINO_BO_CORE", async () => {
  const sources = await Promise.all([
    readFile("app/api/bo/context/route.ts", "utf8"),
    readFile("lib/bo-context-handler.ts", "utf8"),
    readFile("lib/bo-core.ts", "utf8"),
  ]).then((items) => items.join("\n"));
  assert.match(sources, /PINO_BO_CORE/);
  assert.doesNotMatch(sources, /CF_ACCESS_|cloudflare_access|cf-access-jwt-assertion/i);
  assert.doesNotMatch(sources, /FOUNDER_EMAIL/);
  assert.doesNotMatch(sources, /FounderControlPlane|PINO_WORKFORCE_CORE|targetStaffMemberId|userId=|staffMemberId=/);
});

test("BO read plane stays bounded while the API exposes only governed BO writes", async () => {
  const readSources = await Promise.all([
    readFile("app/bo/layout.tsx", "utf8"),
    readFile("app/bo/page.tsx", "utf8"),
    readFile("app/bo/BoOperationalView.tsx", "utf8"),
    readFile("lib/bo-read-handler.ts", "utf8"),
  ]).then((items) => items.join("\n"));
  const apiSource = await readFile("lib/bo-api.ts", "utf8");
  const sources = `${readSources}\n${apiSource}`;

  assert.match(sources, /BoShell/);
  assert.match(sources, /\/api\/bo\//);
  assert.match(sources, /Running Classes|Sessions|Registrations|Syllabus \/ Programs/);
  assert.match(readSources, /f3DeliveryApi\.forCenter\(centerId\)/);
  assert.doesNotMatch(readSources, /f3DeliveryApi\.bootstrap\(\)/);
  assert.match(readSources, /scope\.centers\.some/);
  assert.doesNotMatch(readSources, /boApi\.(?:pathPrograms|runningClasses|syllabi|sessions)\(\)/);
  assert.match(readSources, /boApi\.registrations\(sessionId\)/);
  assert.doesNotMatch(sources, /founderApi|WorkforceWorkspace|\/founder|\/api\/workforce|NOTION|PINO_CORE|PINO_WORKFORCE_CORE/);
  assert.doesNotMatch(readSources, /method:\s*["'](?:POST|PUT|PATCH|DELETE)["']/);
  assert.doesNotMatch(apiSource, /method:\s*["']PATCH["']/);
  assert.equal((apiSource.match(/method:\s*["']POST["']/g) ?? []).length, 2);
  assert.match(apiSource, /grantStudentPinoriaOnboarding:[\s\S]*command<[^>]+>\("POST",[\s\S]*pinoria\/onboarding\/students/);
  assert.match(apiSource, /revokeStudentPinoriaOnboarding:[\s\S]*command<[^>]+>\("DELETE",[\s\S]*pinoria\/onboarding\/students/);
  assert.match(apiSource, /setPinoriaOnboardingStarterSet:[\s\S]*command<unknown>\("PUT",[\s\S]*pinoria\/onboarding\/sets/);
  assert.match(apiSource, /updateStaff:[\s\S]*workforce\/staff-records/);
  assert.match(apiSource, /setStaffStatus:[\s\S]*\/status/);
  assert.match(apiSource, /assignAccessRole:[\s\S]*access\/assignments/);
  assert.match(apiSource, /removeAccessAssignment:[\s\S]*access\/assignments\/remove/);
  assert.match(apiSource, /setAccessUserStatus:[\s\S]*access\/users\/status/);
  assert.doesNotMatch(apiSource, /configureStaffPin|resetStaffPin|\/api\/staff-pin/);
  assert.match(apiSource, /resetStaffPassword:[\s\S]*access\/users\/\$\{encodeURIComponent\(userId\)\}\/staff-password\/reset/);
  assert.match(apiSource, /onboardStaff:[\s\S]*write<BoStaffOnboardingResult>\("workforce\/staff-onboarding"/);
  assert.match(apiSource, /assignLearningOwner:[\s\S]*write<BoSessionLearningOwner>/);
});


test("Staff password reset UI binds permission and loaded profile to the selected Staff target", async () => {
  const source = await readFile("app/bo/staff/StaffManagementView.tsx", "utf8");
  assert.match(source, /let current = true/);
  assert.ok(source.includes("return () => { current = false; };"));
  assert.match(source, /profile\?\.id === selectedId/);
  assert.match(source, /accessUser.staffMemberId === selectedId/);
  assert.match(source, /selectedIdRef\.current !== targetStaffId/);
  assert.match(source, /passwordResetAttempts\[targetUserId\]/);
  assert.match(source, /onRowOpen=\{busy === "password-reset" \? undefined :/);
  assert.match(source, /passwordResetInFlightRef\.current = targetStaffId/);
  assert.match(source, /lockedId && !staff\.some/);
  assert.match(source, /const nextId = lockedId \?\?/);
  assert.match(source, /const refreshFence = refreshFenceRef\.current/);
  assert.match(source, /refreshFence !== refreshFenceRef\.current/);
  assert.ok((source.match(/refreshFenceRef\.current \+= 1/g) ?? []).length >= 2);
  assert.match(source, /access\.staff_password\.reset/);
  assert.doesNotMatch(source, /Staff PIN|Reset PIN|resetStaffPin|staff-pin\/reset/);
});

test("Staff BO surfaces derive scope catalogs from canonical delivery bootstrap", async () => {
  const apiSource = await readFile("lib/bo-api.ts", "utf8");
  const staffSources = await Promise.all([
    readFile("app/bo/staff/StaffManagementView.tsx", "utf8"),
    readFile("app/bo/staff/StaffRegistrationReviewQueue.tsx", "utf8"),
  ]).then((items) => items.join("\n"));

  assert.match(apiSource, /scopeCatalog:[\s\S]*delivery\/bootstrap-state/);
  assert.equal((staffSources.match(/boApi\.scopeCatalog\(\)/g) ?? []).length, 1);
  const queue = await readFile("app/bo/staff/StaffRegistrationReviewQueue.tsx", "utf8");
  assert.match(queue, /StaffRegistrationReviewQueue\(\{service=boApi,/);
  assert.match(queue, /service\.scopeCatalog\(\)/);
  assert.doesNotMatch(queue, /service\.(?:centers|pathPrograms|runningClasses)\(/);
  assert.doesNotMatch(staffSources, /boApi\.(?:centers|pathPrograms|runningClasses)\(/);
});

test("BO layout gates canonical authorization before rendering the shell", async () => {
  const source = await readFile("app/bo/layout.tsx", "utf8");
  assert.match(source, /dynamic\s*=\s*["']force-dynamic["']/);
  assert.match(source, /authorizeBoShell/);
  assert.match(source, /forbidden\(\)/);
  assert.match(source, /PINO_BO_CORE|BoShellGateEnv/);
  assert.ok(source.indexOf("authorizeBoShell") < source.indexOf("<BoApplicationShell"));
  assert.doesNotMatch(source, /<BoShell\b/);
});


test("Delivery Activation keeps Operating Cycle inputs explicit", async () => {
  const source = await readFile("app/bo/delivery-activation/DeliveryActivationView.tsx", "utf8");
  const api = await readFile("lib/f3-delivery-api.ts", "utf8");
  assert.match(source, /Create Term/);
  assert.match(api, /createTerm:[\s\S]*delivery\/terms/);
  assert.match(api, /createTermWeek:[\s\S]*delivery\/term-weeks/);
  assert.match(source, /Prefill code \+ ordinal/);
  assert.doesNotMatch(source, /addDays\(|setUTCDate|termWeekRhythm\] = useState\("BUILD"\)/);
  assert.match(source, /new Intl\.DateTimeFormat\("sv-SE", \{ timeZone/);
  assert.match(api, /idempotency-key/);
  assert.match(api, /neutralizeTerm:[\s\S]*delivery\/terms/);
  assert.match(api, /transitionLearningSpace:[\s\S]*learning-spaces/);
  assert.match(api, /transitionRunningClass:[\s\S]*running-classes/);
  assert.match(api, /activeLearningSpaces/);
  assert.match(api, /activeRunningClasses/);
  assert.match(source, /Neutralize Term/);
  assert.match(source, /Neutralized Learning Space history/);
  assert.match(source, /Neutralized Running Class history/);
});

test("PAP-893 Running Class PATCH proxy and typed client preserve Core authorization boundary", async () => {
  const proxy = await readFile("lib/bo-write-handler.ts", "utf8");
  const api = await readFile("lib/f3-delivery-api.ts", "utf8");
  assert.match(proxy, /const RUNNING_CLASS_PATCH =/);
  // PAP-1763 / SCH-PARENTS-GUARDIANS: Parent name-only PATCH has its own exact Center guard.
  assert.match(proxy, /request.method === "PATCH" && \(RUNNING_CLASS_PATCH.test\(path\) \|\| STUDENT_PROFILE_PATCH.test\(path\) \|\| PARENT_NAME_PATCH.test\(path\) \|\| STUDENT_GENDER_PATCH.test\(path\)\)/);
  assert.match(proxy, /CATALOG_PATH_UPDATE.test\(path\) \|\| RUNNING_CLASS_PATCH.test\(path\)/);
  assert.match(api, /updateRunningClass:[\s\S]*patchOne<F3RunningClass>/);
  assert.match(api, /method: "PATCH"/);
  assert.match(api, /throw new BoApiError\(response.status/);
});
