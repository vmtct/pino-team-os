import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { posix } from "node:path";
import ts from "typescript";

function entries(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = posix.join(dir, entry.name);
    if (entry.isDirectory()) return entries(file);
    return /^(page|layout|loading|error|template|not-found|route)\.[jt]sx?$/.test(entry.name) ? [file] : [];
  });
}

test("BO and TOS entry points cannot depend on HO source through shared modules", () => {
  const queue = new Map<string, string>();
  for (const dir of ["app/bo", "app/tos"]) {
    const roots = entries(dir);
    assert.ok(roots.length, "Missing route roots in " + dir);
    for (const root of roots) queue.set(root, root);
  }
  for (const file of ["middleware.ts", "app/layout.tsx", ...entries("app/api")]) queue.set(file, file);
  const violations: string[] = [];
  for (const [file, chain] of queue) {
    const source = readFileSync(file, "utf8");
    for (const { fileName: spec } of ts.preProcessFile(source, true, true).importedFiles) {
      if (!spec.startsWith("@/") && !spec.startsWith(".")) continue;
      const base = spec.startsWith("@/") ? posix.normalize(spec.slice(2)) : posix.join(posix.dirname(file), spec);
      if (/^app\/ho(?:\/|$)/.test(base)) {
        violations.push(chain + " -> " + spec);
        continue;
      }
      const next = ["", ".tsx", ".ts", ".js", ".jsx", "/index.ts", "/index.tsx", "/index.js"]
        .map(ext => base + ext)
        .find(path => /\.[jt]sx?$/.test(path) && statSync(path, { throwIfNoEntry: false })?.isFile());
      if (next && !queue.has(next)) queue.set(next, chain + " -> " + next);
    }
  }
  assert.deepEqual(violations, []);
});
