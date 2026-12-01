import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boCenterSwitchHref } from "../app/bo/components/registration/BoGlobalCenterPolicy";
import { restoreParentCenter } from "../app/bo/parents/navigation";

const read = (path: string) => readFileSync(path, "utf8");
const centerA = { id: "0199f001-0000-7000-8000-000000000001", displayName: "Center A" };
const centerB = { id: "0199f001-0000-7000-8000-000000000002", displayName: "Center B" };

test("PAP-1301/PAP-1327: one global BO shell switcher retains canonical Center-scoped Parents native DSA", () => {
  const runtime = read("app/bo/components/registration/BoRuntimeBoundary.tsx");
  const shell = read("app/bo/components/registration/BoCenterSwitcher.tsx");
  const native = read("app/bo/parents/ParentDirectoryDsa.tsx");
  assert.match(runtime, /if \(moduleKey === "parents"\) return <BoRegistrationWorkspace currentUser=\{currentUser\}/);
  assert.match(runtime, /source=\{unifiedBoWorkspaceSource\} moduleKey="parents" options=\{options\}/);
  assert.match(runtime, /content=\{<ParentDirectoryDsa \/>\} \/>;/);
  assert.match(runtime, /RuntimeContext.Provider value=\{staging \? currentUser : null\}><BoCenterSelectionProvider>\{children\}<\/BoCenterSelectionProvider>/);
  assert.equal((runtime.match(/<BoCenterSelectionProvider>/g) ?? []).length, 1);
  assert.match(shell, /useBoCenterSelection\(\)/);
  assert.match(shell, /className="workspace-switcher"/);
  assert.match(shell, /role="listbox"/);
  assert.match(shell, /role="option"/);
  assert.match(shell, /aria-selected=\{c.id === selection.selected\}/);
  assert.match(shell, /tabIndex=\{-1\}/);
  assert.match(shell, /event.key === "ArrowUp" \? items.at\(-1\)/);
  assert.match(shell, /if \(open\) \{ close\(true\); return; \}/);
  assert.match(shell, /className="nav-workspace-logo"><img/);
  const context = read("app/bo/components/registration/BoCenterSelection.tsx");
  assert.match(context, /setError\(cause instanceof Error \? cause.message/);
  assert.match(context, /if \(loading \|\| !centers.length\) return/);
  assert.match(shell, /aria-expanded=\{open\}/);
  assert.match(shell, /Escape/);
  assert.match(shell, /ArrowDown/);
  assert.match(shell, /ArrowUp/);
  assert.match(shell, /pointerdown/);
  assert.match(shell, /disabled/);
  assert.doesNotMatch(native, /tdd-parent-center|TddRegistry|SurfaceWorkspace/);
  assert.match(native, /useBoCenterSelection\(\)/);
  assert.match(native, /useContext\(BoApplicationShellContext\)/);
  assert.match(native, /menu\?\.\("menu-btn"\)/);
  // PAP-2387: the canonical live branch reattests the same authorized Center and server actor.
  assert.match(native, /liveScope.centerId!==centerId/);
  assert.match(native, /return loadNativeParentLiveGrants\(liveScope,signal\)/);
  assert.match(native, /return loadNativeParentContext\(centerId,signal\)/);
  assert.match(native, /readNativeParentWithProof\(ctl\.signal,reattest,\(\)=>\{return loadNativeParentDirectory\(centerId,ctl\.signal\);\}\)\.then\(\(\{value,grants\}\)=>\{ctl\.signal\.throwIfAborted\(\);setGrants\(grants\);return value;\}\)/);
  const access = read("app/bo/parents/parent-native-data.ts");
  assert.match(access, /signal\.throwIfAborted\(\);\s*await reattest\(signal\);\s*signal\.throwIfAborted\(\);\s*const value=await readValue\(\);\s*signal\.throwIfAborted\(\);\s*const grants=await reattest\(signal\);\s*signal\.throwIfAborted\(\);\s*return \{value,grants\};/);
  assert.match(access, /loadNativeParentContext\(scope.centerId,signal,fetcher,scope.actorId\)/);
  assert.match(access, /raw.userId !== expectedActorId/);
  assert.match(access, /scopes.centers.some\(c => c.id === centerId\)/);
  assert.match(native, /return\(\)=>ctl.abort\(\)/);
});

test("PAP-1301: selection is restricted to Core-authorized candidate list and clears prior record state", () => {
  const provider = read("app/bo/components/registration/BoCenterSelection.tsx");
  assert.match(provider, /loadAuthorizedDirectoryCenters\(fetch, ctl.signal\)/);
  assert.match(provider, /if \(!centers.some\(c => c.id === centerId\)\) return/);
  assert.match(provider, /history\.replaceState\(state, "", boCenterSwitchHref\(new URL\(location\.href\), centerId\)\)/);
  assert.match(provider, /delete state\["pino:tdd:BO:parents"\]/);
  assert.match(provider, /window.addEventListener\("popstate", restore\)/);
  assert.match(provider, /localStorage.getItem\(BO_ACTIVE_CENTER_SESSION_KEY\)/);
  assert.match(provider, /localStorage.setItem\(BO_ACTIVE_CENTER_SESSION_KEY, centerId\)/);
  assert.match(provider, /restoreBoAuthorizedCenter\(result.centers.map\(c => c.id\), locationUrl.search, safeRecentCenter\(\)\)/);
  assert.match(provider, /saveRecentCenter\(centerId\)/);
  const policy = read("app/bo/components/registration/BoGlobalCenterPolicy.tsx");
  assert.match(policy, /authorizedIds.includes/);
  const initial = new URL("https://bo.staging.pinohouse.art/bo?module=parents&pilot=tdd");
  const chosen = new URL(boCenterSwitchHref(new URL(initial.href + "&record=previous#detail"), centerB.id), initial.origin);
  assert.equal(chosen.searchParams.has("record"), false);
  assert.equal(chosen.hash, "");
  assert.equal(restoreParentCenter([centerA, centerB], chosen), centerB.id);
  assert.equal(restoreParentCenter([centerA], chosen), "");
  chosen.searchParams.set("centerId", "forged");
  assert.equal(restoreParentCenter([centerA, centerB], chosen), "");
  assert.equal(restoreParentCenter([centerA, centerB], initial), "");
});

test("PAP-1301/PAP-1327: canonical Parent native DSA is always Center-scoped; unrelated unverified adapters are not auto-admitted", () => {
  const page = read("app/bo/page.tsx");
  const runtime = read("app/bo/components/registration/BoRuntimeBoundary.tsx");
  assert.doesNotMatch(page, /query\.pilot === "tdd"|parentTddPilot/);
  assert.match(runtime, /if \(moduleKey === "parents"\) return <BoRegistrationWorkspace currentUser=\{currentUser\}/);
  assert.match(runtime, /source=\{unifiedBoWorkspaceSource\} moduleKey="parents" options=\{options\}/);
  assert.match(runtime, /content=\{<ParentDirectoryDsa \/>\} \/>;/);
  assert.match(runtime, /boCenterModuleScope\(moduleKey\) === "CENTER"/);
  assert.match(runtime, /scopedBoReadFetcher\(key, fetcher, selected\)/);
  const policy = read("app/bo/components/registration/BoGlobalCenterPolicy.tsx");
  assert.match(policy, /MIXED_MODULES = new Set/);
  assert.match(policy, /return "UNVERIFIED"/);
  const layout = read("app/bo/layout.tsx");
  assert.match(layout, /if \(uiOnly\)/);
});


test("PAP-1301: Core 401 and 403 Center discovery remain distinguishable", async () => {
  const { loadAuthorizedDirectoryCenters } = await import("../app/bo/pinoria-avatars/centers");
  const controller = new AbortController();
  const unauthenticated = (async () => new Response(null, { status: 401 })) as typeof fetch;
  await assert.rejects(
    loadAuthorizedDirectoryCenters(unauthenticated, controller.signal),
    /Vui lòng đăng nhập lại/,
  );
  const calls: string[] = [];
  const forbidden = (async (url: RequestInfo | URL) => {
    calls.push(String(url));
    return new Response(null, { status: 403 });
  }) as typeof fetch;
  await assert.rejects(
    loadAuthorizedDirectoryCenters(forbidden, controller.signal),
    /Không có nguồn cơ sở được cấp quyền/,
  );
  assert.deepEqual(calls, ["/api/bo/centers", "/api/bo/workforce/planning/bootstrap"]);
});
