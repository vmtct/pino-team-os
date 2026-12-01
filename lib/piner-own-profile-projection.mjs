// PAP-2459: strict projection of the already-authorized Core own-profile read.
// Pure payload validation only; this function does not authenticate or authorize.
function exactRecord(value, keys) {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length
    && keys.every((key) => Object.hasOwn(value, key));
}

export function projectPinerOwnProfile(payload) {
  if (!exactRecord(payload, ["data"])) return null;
  const profile = payload.data;
  if (!exactRecord(profile, ["displayName", "code"])) return null;
  const name = profile.displayName;
  if (name !== null && (typeof name !== "string" || name.length > 160 || name.trim().length === 0)) return null;
  // No canonical Person profile code exists yet. Never substitute an identity ID.
  if (profile.code !== null) return null;
  return Object.freeze({ displayName: name, code: null });
}
