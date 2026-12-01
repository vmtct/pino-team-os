import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boParentTddPilotAllowed } from "./bo-parent-tdd-preview";

const staging = { APP_ENV: "staging", BO_UI_ONLY: "enabled" };
test("PAP-1075: preview only on exact BO Staging host with explicit option", () => {
  assert.equal(boParentTddPilotAllowed(staging, "bo.staging.pinohouse.art", "parents", "tdd"), true);
  for (const host of [
    "bo.pinohouse.art", "ho.staging.pinohouse.art", "tos.staging.pinohouse.art",
    "bo.staging.pinohouse.art.attacker.test", "localhost:3000", "pino-team-os.minhtri-van42.workers.dev",
  ]) assert.equal(boParentTddPilotAllowed(staging, host, "parents", "tdd"), false, host);
  for (const env of [
    { APP_ENV: "production", BO_UI_ONLY: "enabled" },
    { APP_ENV: "staging", BO_UI_ONLY: undefined },
    { APP_ENV: "development", BO_UI_ONLY: "enabled" },
    {},
  ]) assert.equal(boParentTddPilotAllowed(env, "bo.staging.pinohouse.art", "parents", "tdd"), false);
  for (const query of [undefined, null, "", "0", "true", ["1", "1"]])
    assert.equal(boParentTddPilotAllowed(staging, "bo.staging.pinohouse.art", "parents", query), false);
  assert.equal(boParentTddPilotAllowed(staging, "bo.staging.pinohouse.art", "students", "tdd"), false);
  assert.equal(boParentTddPilotAllowed(staging, "bo.staging.pinohouse.art", "subscriptions", "tdd"), false);
});
test("PAP-1543 / PAP-1316: canonical BO Parents never renders the unscoped directory", () => {
  const page = readFileSync("app/bo/page.tsx", "utf8");
  const runtime = readFileSync("app/bo/components/registration/BoRuntimeBoundary.tsx", "utf8");
  const native = readFileSync("app/bo/parents/ParentDirectoryDsa.tsx", "utf8");
  const data = readFileSync("app/bo/parents/parent-native-data.ts", "utf8");

  // Normal /bo?module=parents is now the exact same Center-bound reader as
  // the former pilot. A query flag must not decide whether identity is scoped.
  assert.match(page, /<BoRuntimeEntry moduleKey=/);
  assert.doesNotMatch(page, /parentTddPilot|boParentTddPilotAllowed/);
  assert.match(runtime, /if \(moduleKey === "parents"\) return <BoRegistrationWorkspace currentUser=\{currentUser\}/);
  assert.match(runtime, /source=\{unifiedBoWorkspaceSource\} moduleKey="parents" options=\{options\}/);
  assert.match(runtime, /content=\{<ParentDirectoryDsa \/>\} \/>;/);
  assert.doesNotMatch(runtime, /parentTddPilot|isParentPilot/);
  assert.doesNotMatch(runtime, /content=\{moduleKey === "parents"/);

  // The replacement provider is server-attested, not a client-side filter.
  assert.match(data, /data\.scopeCenterId !== centerId/);
  assert.match(data, /new URLSearchParams\(\{ centerId, limit: "100", offset:/);
  // PAP-2387/PAP-2389: live canonical route proves the same Center and actor before directory reads.
  assert.match(native, /liveScope.centerId!==centerId/);
  assert.match(native, /return loadNativeParentLiveGrants\(liveScope,signal\)/);
  assert.match(native, /return loadNativeParentContext\(centerId,signal\)/);
  assert.match(native, /readNativeParentWithProof\(ctl\.signal,reattest,\(\)=>\{return loadNativeParentDirectory\(centerId,ctl\.signal\);\}\)\.then\(\(\{value,grants\}\)=>\{ctl\.signal\.throwIfAborted\(\);setGrants\(grants\);return value;\}\)/);
  assert.match(data, /signal\.throwIfAborted\(\);\s*await reattest\(signal\);\s*signal\.throwIfAborted\(\);\s*const value=await readValue\(\);\s*signal\.throwIfAborted\(\);\s*const grants=await reattest\(signal\);\s*signal\.throwIfAborted\(\);\s*return \{value,grants\};/);
  assert.match(data, /loadNativeParentContext\(scope.centerId,signal,fetcher,scope.actorId\)/);
  assert.match(data, /raw.userId !== expectedActorId/);
  assert.match(data, /scopes.centers.some\(c => c.id === centerId\)/);
  const entry = readFileSync("app/bo/parents/ParentStagingEntry.tsx", "utf8");
  assert.match(entry, /loadNativeParentLiveGrants\(scope,ctl.signal\)/);
  assert.match(entry, /<ParentLiveScope.Provider value=\{scope\}>/);
  assert.doesNotMatch(entry, /ParentStagingFixtureProvider|ParentM1Provider/);
  assert.match(native, /loadNativeParentDirectory\(centerId,ctl.signal\)/);
  assert.doesNotMatch(native, /TddRegistry|SurfaceWorkspace|createBoTddAdapter|TddRenderer|ParentTdd/);

  // PAP-1853 / PAP-1491 is keeping: Founder approved the Center-owned
  // native read-only Subscription DSA. The unscoped legacy writer must stay blocked.
  assert.match(runtime, /if \(moduleKey === "subscriptions"\) return <BoRegistrationWorkspace/);
  assert.match(runtime, /content=\{<SubscriptionDirectoryDsa \/>\}/);
  assert.doesNotMatch(runtime, /data-testid="bo-subscription-center-contract-pending"/);
  assert.doesNotMatch(runtime, /<BoSubscriptionsView embedded \/>/);
  assert.doesNotMatch(page, /\.\.\.query/);
});
