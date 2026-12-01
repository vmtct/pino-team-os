import assert from "node:assert/strict";
import { test } from "node:test";
import { projectPinerOwnProfile } from "./piner-own-profile-projection.mjs";

test("projects only the canonical own-profile display fields", () => {
  const result = projectPinerOwnProfile({ data: { displayName: "Synthetic Parent", code: null } });
  assert.deepEqual(result, { displayName: "Synthetic Parent", code: null });
  assert.ok(Object.isFrozen(result));
});

test("accepts a genuinely unavailable name without inventing profile data", () => {
  assert.deepEqual(projectPinerOwnProfile({ data: { displayName: null, code: null } }), { displayName: null, code: null });
});

test("rejects extraneous envelope or private identity fields", () => {
  for (const extra of ["id", "studentId", "personId", "phone", "pin", "session"]) {
    assert.equal(projectPinerOwnProfile({ data: { displayName: "QA", code: null, [extra]: "synthetic" } }), null);
  }
  assert.equal(projectPinerOwnProfile({ data: { displayName: "QA", code: null }, extra: true }), null);
});

test("rejects absent fields, malformed names and noncanonical codes", () => {
  for (const input of [null, {}, [], { data: null }, { data: [] }, { data: { displayName: "QA" } }, { data: { code: null } }]) {
    assert.equal(projectPinerOwnProfile(input), null);
  }
  for (const name of ["", "  ", "x".repeat(161), 42, {}]) {
    assert.equal(projectPinerOwnProfile({ data: { displayName: name, code: null } }), null);
  }
  assert.equal(projectPinerOwnProfile({ data: { displayName: "QA", code: "synthetic-id" } }), null);
});

test("preserves legitimate display text without trimming or reinterpretation", () => {
  const name = "  Ho Ten QA  ";
  assert.deepEqual(projectPinerOwnProfile({ data: { displayName: name, code: null } }), { displayName: name, code: null });
});
