/** PAP-1598: exact read-only presentation source shared by live pilot and offline review.
 * Transport authority remains with Core; this module never grants a permission. */
import type { BoWorkspaceSource } from "@/app/bo/components/registration/BoRegistrationWorkspace";
import { boScopedModuleHref } from "@/app/bo/components/registration/BoGlobalCenterPolicy";
import { unifiedBoWorkspaceSource } from "./bo-unified-workspace-source";
import { assertBoProductionNativeReadScope, isBoProductionNativeReadModule } from "@/lib/bo-production-native-read";

export function createBoProductionNativeReadSource(moduleKey: string, selected: string, authorizedIds: readonly string[]): BoWorkspaceSource {
  if (!isBoProductionNativeReadModule(moduleKey)) throw Error("BO_NATIVE_READ_SCOPE_DENIED");
  return {
    modules: { [moduleKey]: unifiedBoWorkspaceSource.modules[moduleKey] },
    readOnly: true,
    allowStudentCreate: false,
    // Existing Staging assignment-note writer is intentionally outside this read-only pilot.
    disableWorkforceAssignmentNoteEditor: true,
    scopeLabel: (key, opts) => unifiedBoWorkspaceSource.scopeLabel(key, opts),
    routeForModule: key => key === moduleKey ? boScopedModuleHref("/bo/" + moduleKey, key, selected, [...authorizedIds]) : "/bo",
    async load(key, fetcher, requestedOptions) {
      assertBoProductionNativeReadScope(moduleKey, key, selected, authorizedIds, requestedOptions.centerId);
      return unifiedBoWorkspaceSource.load(key, fetcher, { centerId: selected });
    },
  };
}
