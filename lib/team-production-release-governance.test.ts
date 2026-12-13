import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

const release = readFileSync(".github/workflows/team-runtime-production-release.yml", "utf8");
const coreAuthority = readFileSync("scripts/assert-core-production-authority.sh", "utf8");
const coreVerificationGuard = readFileSync("scripts/assert-no-core-verification-in-flight.sh", "utf8");
function decide(input: Record<string, string>) {
  return execFileSync(process.execPath, ["scripts/team-production-release-fence.mjs", JSON.stringify(input)], { encoding: "utf8" }).trim();
}
const base = { oldDeploymentId: "d-old", oldVersion: "v-old", candidateDeploymentId: "", candidateVersion: "v-new", candidateMarker: "run", currentDeploymentId: "d-new", currentVersion: "v-new", currentMarker: "run", previousDeploymentId: "d-old" };

test("PAP-863: Core production history guard skips never-started workflows without relaxing recovery safety", () => {
  // A skipped GitHub Actions workflow contains no executed job, so it cannot
  // have emitted an authenticated RECOVERY_ARMED marker. Failed and cancelled
  // runs still require exhaustive bot-owned recovery/rollback receipts.
  assert.ok(coreVerificationGuard.includes('case "$conclusion" in success|skipped) continue ;; esac'));
  assert.ok(coreVerificationGuard.includes('for status in queued in_progress; do'));
  assert.ok(coreVerificationGuard.includes('CORE_OVERLAP: production mutation/recovery workflow'));
  assert.ok(coreVerificationGuard.includes('RECOVERY_ARMED'));
  assert.ok(coreVerificationGuard.includes('WATCHDOG_RECOVERED'));
  assert.ok(coreVerificationGuard.includes('UNRESOLVED_RECOVERY'));
  assert.ok(coreVerificationGuard.includes('GH_TOKEN="$core_token" gh api'));
});

test("Team rollback restores only exact run-owned successor", () => {
  assert.equal(decide(base), "RESTORE");
  assert.equal(decide({ ...base, currentMarker: "external" }), "REFUSE");
  assert.equal(decide({ ...base, previousDeploymentId: "d-external" }), "REFUSE");
  assert.equal(decide({ ...base, candidateDeploymentId: "d-new" }), "RESTORE");
});

test("Team rollback refuses same-version external redeploy and different-version drift", () => {
  assert.equal(decide({ ...base, currentVersion: "v-old", currentDeploymentId: "d-old" }), "NOOP");
  assert.equal(decide({ ...base, currentVersion: "v-old", currentDeploymentId: "d-external" }), "REFUSE");
  assert.equal(decide({ ...base, currentVersion: "v-third" }), "REFUSE");
});

test("Team production workflow late-binds runtime main and immutable deployment identity", () => {
  for (const token of ["old_deployment_id", "OLD_DEPLOYMENT_ID", "main_predeploy", "main_postdeploy", "final_main", "candidate_deployment_id", "PINO_TEAM_PRODUCTION_RELEASE:", "team-production-release-fence.mjs", "promotion_attempted=1"]) {
    assert.ok(release.includes(token), );
  }
  assert.ok(release.indexOf("promotion_attempted=1") < release.indexOf('WRANGLER_OUTPUT_FILE_PATH="$deploy_output"'));
});

test("Team post-promotion verification converges boundedly on the exact run-owned deployment", () => {
  const pollAt = release.indexOf("promotion_visible=0");
  const deployAt = release.indexOf('versions deploy "${TEAM_VERSION}@100%"');
  assert.ok(pollAt > deployAt, "visibility polling must start only after the run-owned promotion attempt");
  assert.match(release, /for _ in \$\(seq 1 30\); do/);
  assert.match(release, /active_deployment.*candidate_deployment_id/);
  assert.match(release, /active_marker.*deployment_marker/);
  assert.match(release, /active.*TEAM_VERSION/);
  assert.match(release, /sleep 2/);
  assert.match(release, /did not converge to active 100% within bounded promotion verification/);
});

test("legacy TOS readiness probe is retired fail-closed on local-auth clean reset", () => {
  const retired = readFileSync(".github/workflows/tos-live-readiness.yml", "utf8");
  assert.match(retired, /RETIRED_FAIL_CLOSED/);
  assert.match(retired, /cannot prove the canonical production local-password path/);
  assert.doesNotMatch(retired, /cloudflare_access|D1_DATABASE_ID|CF_API_TOKEN/);
});

test("Team release binds exact Core authority and complete provider tuples", () => {
  for (const token of ["CORE_SHA", "CORE_DEPLOYMENT_ID", "CORE_RELEASE_ISSUE", "CORE_RELEASE_RUN_ID", "PINO_CORE_RELEASE_READ_TOKEN", "assert-team-core-authority.sh"]) assert.ok(release.includes(token), token);
  const wrangler = readFileSync("wrangler.jsonc", "utf8");
  const tuples = [...wrangler.matchAll(/\{"binding":"([^"]+)","service":"([^"]+)","entrypoint":"([^"]+)"\}/g)]
    .map(([, binding, service, entrypoint]) => `${binding}|${service}|${entrypoint}`);
  assert.equal(tuples.length, 9, "production service-binding inventory drifted");
  assert.doesNotMatch(wrangler, /PINO_STAFF_PIN_CORE|StaffPinControlPlane/);
  for (const tuple of tuples) assert.ok(release.includes(tuple), tuple);
  assert.match(release, /Core authority drifted before Team promotion/);
  assert.match(release, /Core authority drifted before Team PASS/);
  assert.match(coreAuthority, /core-production-release\.yml\/runs\?event=issues/);
  assert.match(coreAuthority, /superseded by a newer valid same-SHA release authority/);
  assert.match(coreAuthority, /candidate_issue/);
  assert.match(coreAuthority, /Cannot verify backing Core release issue/);
  assert.doesNotMatch(coreAuthority, /backing_issue=.*\|\| continue/);
  assert.match(coreAuthority, /\.title=="\[GPT\] Core production release"/);
  assert.ok(coreAuthority.includes(String.raw`gsub("\\\\n"; "\n")`));
});

test("Team release perimeter accepts Access or exact local-auth without exposing protected surfaces", () => {
  for (const token of [
    "assert_protected_surface",
    'assert_protected_surface "$TOS_HOST" "/dashboard"',
    'assert_protected_surface "$BO_HOST" "/bo"',
    'node scripts/team-release-auth-boundary.mjs "$location" "$host"',
    'case "$redirect_kind" in',
    "local Staff login returned unexpected HTTP",
    "became publicly reachable without an authentication boundary",
    "Cloudflare Access or exact PINO local Staff login",
  ]) assert.ok(release.includes(token), token);
  assert.match(release, /302\|303\|307\|308/);
  assert.match(release, /401\|403/);
});

test("Team hard-kill traffic recovery is durable and externally reconciled", () => {
  const watchdog = readFileSync(".github/workflows/production-release-recovery-watchdog.yml", "utf8");
  const recovery = readFileSync("scripts/recover-worker-promotion.sh", "utf8");
  const crossRepoFence = readFileSync("scripts/assert-no-core-verification-in-flight.sh", "utf8");
  const armedAt = release.indexOf("PINO_TEAM_PRODUCTION_RELEASE: **RECOVERY_ARMED**");
  const deployAt = release.indexOf("versions deploy \"${TEAM_VERSION}@100%\"");
  assert.ok(armedAt > 0 && deployAt > armedAt);
  assert.match(watchdog, /workflow_run:/);
  assert.match(watchdog, /Team Runtime Production Release/);
  assert.match(watchdog, /recover-worker-promotion\.sh/);
  assert.match(watchdog, /WATCHDOG_RECOVERED/);
  assert.match(watchdog, /assert-no-core-verification-in-flight\.sh/);
  assert.match(watchdog, /CORE_RELEASE_GH_TOKEN/);
  assert.match(watchdog, /overlap_clear/);
  assert.match(recovery, /current_marker/);
  assert.match(recovery, /previous_deployment/);
  assert.match(recovery, /REFUSE_OWNERSHIP/);
  assert.match(crossRepoFence, /pre-ga-production-local-auth-verification\.yml/);
  assert.match(crossRepoFence, /pre-ga-recovery-watchdog\.yml/);
  assert.match(release, /assert-no-core-verification-in-flight\.sh/);
});

test("Access evaluator runtime credential and provider authority are isolated and immutable", () => {
  const secretFlow = readFileSync(".github/workflows/access-sync-worker-secret.yml", "utf8");
  const evaluatorAuthority = readFileSync("scripts/assert-evaluator-provider-authority.sh", "utf8");
  assert.ok(evaluatorAuthority.includes('.status=="completed" and .conclusion=="success"'), "freshness must ignore skipped/IGNORED issue-event runs and select the latest successful canonical evaluator authority");
  const externalEval = readFileSync(".github/workflows/tos-canonical-external-eval.yml", "utf8");
  const policyTest = readFileSync("scripts/run-access-evaluator-policy-test.sh", "utf8");
  for (const token of ["CF_ACCESS_EVALUATOR_API_TOKEN", "CONTROL_PLANE_ACCESS_TOKEN", "EVALUATOR_ACCESS_TOKEN", "EVALUATOR_SHA", "versions upload", "--secrets-file", "Evaluator source", "Evaluator script etag", "must not reuse control-plane Access token", "GITHUB_RUN_ATTEMPT", "Evaluator version", "Evaluator deployment", "Evaluator deployment marker"]) assert.match(secretFlow, new RegExp(token));
  assert.doesNotMatch(secretFlow, /versions secret put/);
  for (const token of ["access-sync-worker-secret.yml", "run_attempt==1", "Authorization body hash", "Evaluator source", "resources.script.etag", "teamSha", "evaluatorSha", "workers/scripts/${worker}/deployments", "Evaluator live deployment drifted", "Evaluator live version drifted", "Evaluator deployment marker drifted"]) assert.ok(evaluatorAuthority.includes(token), token);
  assert.match(evaluatorAuthority, /endswith\(" @ "\+\$sha\)\)\)\] \| sort_by/);
  assert.equal((release.match(/grep -Ev '[^']*assert-evaluator-provider-authority[^']*'/g) ?? []).length, 2, "provider helper must be the only explicit runtime-drift exception in both release fences");
  assert.equal((release.match(/grep -Ev '[^']*team-production-release-governance[^']*'/g) ?? []).length, 2, "governance regression test must be the only explicit test-only drift exception in both release fences");
  for (const token of ["EVALUATOR_SECRET_ISSUE", "EVALUATOR_SECRET_RUN_ID", "assert-evaluator-provider-authority.sh", "CF_ACCESS_POLICY_TEST_TOKEN", "run-access-evaluator-policy-test.sh", "Credential-dependent Access policy test"]) assert.ok(externalEval.includes(token), token);
  assert.match(policyTest, /access\/policy-tests/);
  assert.match(policyTest, /status=="approved"/);
  assert.match(policyTest, /status=="blocked"/);
  assert.match(secretFlow, /group: pino-team-production/);
});

test("Team candidate producer is non-promoting and retroactive authorization is forbidden", () => {
  const boundary = JSON.parse(readFileSync("ops/team-production-build-boundary.json", "utf8"));
  const guardian = readFileSync(".github/workflows/cloudflare-build-guardian.yml", "utf8");
  const readme = readFileSync("README.md", "utf8");
  assert.equal(boundary.automaticTrafficPromotion, false);
  assert.equal(boundary.deployCommand, 'npx wrangler versions upload --tag "$WORKERS_CI_COMMIT_SHA" --message "pino-team-os candidate $WORKERS_CI_COMMIT_SHA"');
  assert.match(release, /builds\/workers\/\$\{worker_tag\}\/triggers/);
  assert.match(release, /canonical non-serving candidate command/);
  assert.match(release, /retroactive production authorization is forbidden/);
  assert.doesNotMatch(release, /PASS_ALREADY_ACTIVE/);
  assert.doesNotMatch(guardian, /reconcile_non_promoting_build/);
  assert.doesNotMatch(guardian, /-X PATCH/);
  assert.doesNotMatch(guardian, /commit_sha/);
  assert.match(guardian, /Require exact current main source/);
  assert.match(guardian, /guardian is read-only and will not repair production authority/);
  assert.match(guardian, /ops\/team-production-build-boundary\.json/);
  assert.doesNotMatch(readme, /^npx wrangler deploy$/m);
});

test("Access mutation recovery is run-owned and refuses blind overwrite", () => {
  const bo = readFileSync(".github/workflows/bo-manager-access-reconcile.yml", "utf8");
  const idp = readFileSync(".github/workflows/tos-google-idp-reconcile.yml", "utf8");
  const evalFlow = readFileSync(".github/workflows/tos-canonical-external-eval.yml", "utf8");
  const watchdog = readFileSync(".github/workflows/access-control-recovery-watchdog.yml", "utf8");
  assert.match(bo, /Recovery policy name:/);
  assert.match(bo, /\[run:\$\{GITHUB_RUN_ID\}\]/);
  assert.match(watchdog, /BO recovery policy name is not run-owned/);
  assert.match(idp, /Desired app payload b64:/);
  assert.match(evalFlow, /Desired policy payload b64:/);
  assert.match(watchdog, /live state no longer equals this run's desired state or baseline/);
  assert.match(watchdog, /policy no longer equals this run's desired state or baseline/);
});

test("superseded production operators are executable-disabled", () => {
  for (const file of [
    "a-d-team-production-release.yml", "arrival-v0-core-build.yml", "arrival-v0-team-promote.yml",
    "arrival-v0-tos-attach.yml", "tos-staff-access-reconcile.yml", "train1-plt-tos-bo-production-release.yml",
    "train2-wfm-onb-team-production-release.yml",
  ]) {
    const text = readFileSync(`.github/workflows/${file}`, "utf8");
    assert.match(text, /PINO_RETIRED_SUPERSEDED_OPERATOR/);
    assert.match(text, /if: \$\{\{ false \}\}/);
  }
});


test("H5 remediation builds and uploads the exact reviewed Team source under a pinned release recipe", () => {
  for (const token of [
    "actions/setup-node@v4", "node-version: 24.19.0", "git worktree add --detach",
    "npm ci", "npm run pino:verify", "npx opennextjs-cloudflare build",
    "wrangler@4.126.0 versions upload", "pino-team-trusted-${TEAM_SHA}",
    "External Team build UUID (signal only)",
  ]) assert.ok(release.includes(token), token);
  assert.doesNotMatch(release, /Expected exactly one Team Worker version for source/);
  assert.match(release, /PINORIA_TV_STAGING_BYPASS/);
  assert.match(release, /inherits forbidden PINORIA_TV_STAGING_BYPASS/);
});

test("TOS authorization closure rejects every allow path that can bypass the canonical evaluator", () => {
  const script = "scripts/assert-tos-evaluator-policy-closure.mjs";
  const evaluateUrl = "https://evaluator.example/evaluate";
  const keysUrl = "https://evaluator.example/keys";
  const canonical = {
    id: "canonical", name: "PINO Staff Canonical External Evaluation", decision: "allow", precedence: 50,
    include: [{ external_evaluation: { evaluate_url: evaluateUrl, keys_url: keysUrl } }], exclude: [], require: [],
  };
  const guardedSecondary = {
    id: "google", name: "Google staff", decision: "allow", precedence: 60,
    include: [{ email: { email: "staff@example.com" } }], exclude: [],
    require: [{ external_evaluation: { evaluate_url: evaluateUrl, keys_url: keysUrl } }],
  };
  const run = (result: unknown[]) => execFileSync(process.execPath, [script, "canonical", canonical.name, evaluateUrl, keysUrl], {
    input: JSON.stringify({ success: true, result }), encoding: "utf8",
  });
  assert.doesNotThrow(() => run([canonical, guardedSecondary]));
  assert.throws(() => run([canonical, { ...guardedSecondary, require: [] }]));
  assert.throws(() => run([{ ...canonical, include: [...canonical.include, { email: { email: "bypass@example.com" } }] }]));
  assert.throws(() => run([canonical, { id: "bypass", name: "Bypass", decision: "bypass", include: [{ everyone: {} }] }]));
  assert.throws(() => run([canonical, { id: "service", name: "Service", decision: "service_auth", include: [{ service_token: {} }] }]));
  const externalEval = readFileSync(".github/workflows/tos-canonical-external-eval.yml", "utf8");
  const googleIdp = readFileSync(".github/workflows/tos-google-idp-reconcile.yml", "utf8");
  assert.match(externalEval, /assert-tos-evaluator-policy-closure\.mjs/);
  assert.match(googleIdp, /assert-tos-evaluator-policy-closure\.mjs/);
});


test("PAP-865: bounded Core terminal history is attested, server-filtered, and provider failures are distinguishable", () => {
  assert.match(coreVerificationGuard, /39549944942/);
  assert.match(coreVerificationGuard, /CORE_RECOVERY_BASELINE_INVALID/);
  assert.ok(coreVerificationGuard.includes('github-actions[bot]'));
  assert.match(coreVerificationGuard, /terminal_conclusion in failure cancelled timed_out action_required neutral stale startup_failure/);
  assert.match(coreVerificationGuard, /created=>=2026-10-21T05:00:00Z/);
  assert.doesNotMatch(coreVerificationGuard, /event=issues&status=completed&per_page=100/);
  assert.match(coreVerificationGuard, /CORE_RECOVERY_GITHUB_RATE_LIMIT_OR_FORBIDDEN/);
  assert.match(coreVerificationGuard, /CORE_RECOVERY_GITHUB_PROVIDER_UNAVAILABLE/);
  assert.match(coreVerificationGuard, /CORE_RECOVERY_GITHUB_READ_FAILURE/);
  assert.ok(coreVerificationGuard.includes('CORE_OVERLAP: production mutation/recovery workflow'));
  assert.match(coreVerificationGuard, /UNRESOLVED_RECOVERY/);
});

test("PAP-1017 greenfield bridge requires separate exact authority and leaves HO disabled", () => {
  const bridge = readFileSync("scripts/assert-team-core-authority.sh", "utf8");
  assert.ok(bridge.includes('LEGACY) exec bash scripts/assert-core-production-authority.sh'));
  assert.ok(bridge.includes('GREENFIELD_OPEN_20261208) exec node scripts/assert-greenfield-core-production-authority.mjs'));
  assert.match(release, /RELEASE_TEAM_RUNTIME_AFTER_GREENFIELD/);
  assert.match(release, /Exact reviewed Team\/greenfield\/evaluator pins required/);
  assert.match(release, /HO admission must remain disabled in this Team release/);
  assert.match(release, /HO cohort must remain empty in this Team release/);
  assert.ok(release.indexOf("Exact greenfield Core proof failed before upload") < release.indexOf("versions upload -c wrangler.jsonc"));
  assert.equal((release.match(/bash scripts\/assert-team-core-authority\.sh/g) || []).length,4);
  const childEnv = {...process.env}; delete childEnv.NODE_TEST_CONTEXT;
  const report = execFileSync(process.execPath, ["--test","--test-reporter=tap","scripts/assert-greenfield-core-production-authority.test.mjs"], {encoding:"utf8",env:childEnv});
  assert.match(report, /^# tests 13$/m, "bridge tests must execute, not be skipped recursively");
  assert.match(report, /^# fail 0$/m);
});
