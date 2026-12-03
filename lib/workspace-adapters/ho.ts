import type { FieldSchema } from "../workspace-schema";
import type { SurfaceOptions } from "./contracts";
import { surfaceSession } from "./session";
import { bindSurface } from "./adapter";
import { HO_PRODUCTION_ORIGIN } from "../ho-production-admission";
import { adapterError } from "./session";
/** Existing staging host + server Founder gate; never converts BO grants into HO access. */
export async function createHoTddAdapter<F extends readonly FieldSchema[]>(options: SurfaceOptions<F>, signal: AbortSignal) {
  const session = surfaceSession("HO", options.origin, options.fetcher);
  try {
    if (session.origin === HO_PRODUCTION_ORIGIN && (options.definition.key !== "centers" || options.definition.capabilities.create || options.definition.capabilities.edit || options.provider.mutation || options.definition.fields.some(field => !field.readOnly || field.capabilities.inlineEdit))) throw adapterError(403);
    return await bindSurface(session, options, signal);
  } catch (error) { session.dispose(); throw error; }
}
