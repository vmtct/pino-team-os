// Only verified static wing artwork can flap. BACK also includes non-wing items.
// This digest is for the original Ward hologram-wings PNG, not a user's loadout.
const hologramWings = "e2f72e8b207d49287054d510b32fcaf8b67e32377ba9c1d02cede7c5ed0b326c";

const r04Ring = "7f98bcc8d5683daa765297f58708ab84cc26cb081d07778d8abe9d0e5cdff2b9";

export function isTvWing(slot: string, digest: string) {
  return slot === "BACK" && digest === hologramWings;
}

export async function markTvWing(image: SVGImageElement) {
  image.removeAttribute("data-tv-wing");
  image.removeAttribute("data-tv-ring");
  const src = image.getAttribute("href");
  const prefix = "data:image/png;base64,";
  if (!src?.startsWith(prefix) || !globalThis.crypto?.subtle) return;
  try {
    const bytes = Uint8Array.from(atob(src.slice(prefix.length)), c => c.charCodeAt(0));
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    const digest = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2,"0")).join("");
    if (!image.isConnected || image.getAttribute("href") !== src) return;
    const slot = image.parentElement?.getAttribute("data-wearing-slot") ?? "";
    if (isTvWing(slot,digest)) image.setAttribute("data-tv-wing","true");
    if (slot === "AURA_BACK" && digest === r04Ring) image.setAttribute("data-tv-ring","true");
  } catch {
    // Unsupported or undecodable media stays static. Never refetch an image.
  }
}
