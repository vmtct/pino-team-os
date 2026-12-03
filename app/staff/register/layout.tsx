import type { ReactNode } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { HO_STAGING_HOSTNAME, normalizeHostname } from "@/lib/host-boundary";

export const dynamic = "force-dynamic";
export default async function StaffRegistrationLayout({ children }: { children: ReactNode }) {
  // PAP-2488: M1 is closed; keep a defensive HO deny even behind the host fence.
  const incoming = await headers();
  if (normalizeHostname(incoming.get("host") ?? "") === HO_STAGING_HOSTNAME) notFound();
  return children;
}
