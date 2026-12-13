import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decideHoProductionIngress } from "./ho-production-admission";

const text = readFileSync("wrangler.jsonc", "utf8");
const config = JSON.parse(text.replace(/^\s*\/\/.*$/gm, ""));
test("PAP-1017 Production worker entry is worker-first for every path with explicit none fallback", () => {
  assert.equal(config.name, "pino-team-os");
  assert.equal(config.main, "worker.ho-production.mjs");
  assert.deepEqual(config.assets, {
    binding: "ASSETS", directory: ".open-next/assets",
    run_worker_first: ["/*"], not_found_handling: "none",
  });
  const wrapper = readFileSync("worker.ho-production.mjs", "utf8");
  assert.match(wrapper, /handleHoProductionWorkerRequest\(request, env, invoke,/);
  assert.match(wrapper, /preserveProductionAssetFirst\(request, env, invoke\)/);
  assert.match(wrapper, /export \* from "\.\/\.open-next\/worker\.js"/);
});
test("PAP-1017 candidate is disabled even if retained vars supply production environment and old cohort", () => {
  assert.equal(config.vars.HO_PRODUCTION_ADMISSION, "disabled");
  assert.equal(config.vars.HO_PRODUCTION_FOUNDER_USER_IDS, "");
  assert.equal(Object.hasOwn(config.vars, "APP_ENV"), false,
    "Do not change non-HO environment behavior during ingress preparation");
  const env = { APP_ENV: "production", HO_PRODUCTION_ADMISSION: "enabled",
    HO_PRODUCTION_FOUNDER_USER_IDS: "retained-synthetic-cohort", ...config.vars };
  for (const path of ["/", "/ho/centers", "/_next/static/chunks/test.js", "/api/bo/centers", "/bo-skeleton/ho-scoped.css"]) {
    const req = new Request("https://ho.pinohouse.art"+path, {headers:{host:"ho.pinohouse.art"}});
    assert.equal(decideHoProductionIngress(req, env), "deny");
  }
  assert.equal(config.keep_vars, true);
  for (const field of ["routes","route","triggers","workers_dev","preview_urls"]) assert.equal(Object.hasOwn(config, field), false, "No implicit route activation or perimeter change: "+field);
});
test("PAP-1017 Production service, compatibility and email binding inventory preserved", () => {
  assert.equal(config.compatibility_date, "2026-08-11");
  assert.deepEqual(config.compatibility_flags, ["nodejs_compat"]);
  assert.deepEqual(config.observability, {enabled:true});
  assert.deepEqual(config.send_email, [{name:"PINO_STAFF_PASSWORD_EMAIL"}]);
  assert.deepEqual(config.services.map((s: {binding:string; service:string; entrypoint:string}) =>
    [s.binding,s.service,s.entrypoint].join("|")), [
    "PINO_CORE|pino-core|FounderControlPlane",
    "PINO_WORKFORCE_CORE|pino-core|WorkforceControlPlane",
    "PINO_BO_CORE|pino-core|BoAccessControlPlane",
    "PINO_STAFF_REGISTRATION_CORE|pino-core|StaffRegistrationControlPlane",
    "PINO_TOS_LEARNING_CORE|pino-core|TosLearningControlPlane",
    "PINO_STAFF_PASSWORD_CORE|pino-core|StaffPasswordControlPlane",
    "PINO_PINORIA_TV_CORE|pino-core|PinoriaTvControlPlane",
    "PINO_TV_RUNTIME_CORE|pino-core|DisplayRuntimeControlPlane",
    "PINO_ACCESS_SYNC|pino-access-evaluator|AccessSyncControlPlane",
  ]);
});
