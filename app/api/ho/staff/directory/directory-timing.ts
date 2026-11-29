import type { BoAccessCoreBinding } from "@/lib/bo-core";

function directoryTimingSegment(path: string) {
  switch (path) {
    case "context":
      return "coreContextMs";
    case "ho/admission":
      return "hoAdmissionMs";
    case "ho/workforce/manual-staff/directory":
      return "coreDirectoryMs";
  }
}

export function observeStaffDirectoryCore(binding: BoAccessCoreBinding) {
  const durations: Partial<Record<NonNullable<ReturnType<typeof directoryTimingSegment>>, number>> = {};
  async function measure<T>(path: string, call: () => Promise<T>): Promise<T> {
    const segment = directoryTimingSegment(path);
    if (!segment) return call();
    const start = performance.now();
    try {
      return await call();
    } finally {
      durations[segment] = Math.round(performance.now() - start);
    }
  }

  const execute = binding.execute?.bind(binding);
  const observed: BoAccessCoreBinding = {
    executeWithStaffPassword: (request, token) =>
      measure(request.path, () => binding.executeWithStaffPassword(request, token)),
    ...(execute && { execute: (request, identity) =>
      measure(request.path, () => execute(request, identity)) }),
  };
  return { binding: observed, durations };
}
