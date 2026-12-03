import type { FieldSchema } from "../workspace-schema";
import type { SurfaceOptions } from "./contracts";
import { adapterError, hoProductionCentersSession, surfaceSession } from "./session";
import { bindSurface } from "./adapter";
/** Existing staging host + server Founder gate; never converts BO grants into HO access. */
export async function createHoTddAdapter<F extends readonly FieldSchema[]>(options: SurfaceOptions<F> & { readonly productionCenters?: boolean }, signal: AbortSignal) {
  // Only the server-rendered read-only Centers entry opts in. Never infer it from origin alone.
  if (options.productionCenters && (options.definition.key !== "centers" || options.definition.capabilities.create || options.definition.capabilities.edit || options.provider.mutation || options.definition.fields.some(field => !field.readOnly || field.capabilities.inlineEdit))) throw adapterError(403);
  const session = options.productionCenters
    ? hoProductionCentersSession(options.origin, options.fetcher)
    : surfaceSession("HO", options.origin, options.fetcher);
  try {
    return await bindSurface(session, options, signal);
  } catch (error) { session.dispose(); throw error; }
}
