/** PAP-2764: existing global public intake, BO Staging pilot only. */
export const STAFF_REGISTRATION_STAGING_URL =
  "https://pino-team-os-staging.minhtri-van42.workers.dev/staff/register";
const STAGING_BO_ORIGIN = "https://bo.staging.pinohouse.art";
const LOCAL_PREVIEW_ORIGINS = new Set([
  "http://desktop-isrdren:8800",
  "http://desktop-isrdren.tail3ee007.ts.net:8800",
]);

export function staffRegistrationShareUrl(origin: string, localPreview = false): string | null {
  if (origin === STAGING_BO_ORIGIN && !localPreview) return STAFF_REGISTRATION_STAGING_URL;
  if (localPreview && LOCAL_PREVIEW_ORIGINS.has(origin)) return STAFF_REGISTRATION_STAGING_URL;
  // Production and all other origins are not admitted by this Staging-only slice.
  return null;
}

export type StaffShareClipboard = Pick<Clipboard, "writeText">;
export async function copyStaffRegistrationShareUrl(
  url: string, clipboard: StaffShareClipboard | undefined, localPreview = false,
): Promise<"copied" | "manual" | "preview"> {
  if (url !== STAFF_REGISTRATION_STAGING_URL) return "manual";
  if (localPreview) return "preview";
  try {
    if (!clipboard) return "manual";
    await clipboard.writeText(url);
    return "copied";
  } catch {
    return "manual";
  }
}