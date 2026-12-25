import assert from "node:assert/strict";

const binding = "PINO_STAFF_PASSWORD_EMAIL";
const senderKey = "STAFF_PASSWORD_RESET_FROM_EMAIL";
const sender = "no-reply@pinohouse.art";

export function addStaffRecoveryMail(config) {
  assert.equal(config.name, "pino-team-os-staging");
  assert.equal(config.vars.APP_ENV, "staging");
  assert.equal(config.main, "worker.team-staging.mjs");
  assert.equal(config.send_email, undefined);
  assert.equal(config.vars[senderKey], undefined);
  assert.deepEqual(config.services.filter(x => x.binding === "PINO_STAFF_PASSWORD_CORE"),
    [{binding:"PINO_STAFF_PASSWORD_CORE",service:"pino-core-staging",entrypoint:"StaffPasswordControlPlane"}]);
  return {...config, vars:{...config.vars, [senderKey]:sender},
    send_email:[{name:binding, allowed_sender_addresses:[sender]}]};
}

export function verifyStaffRecoveryMail(bindings, required) {
  const mail = bindings.filter(x => x.type === "send_email" || x.name === binding);
  const from = bindings.filter(x => x.name === senderKey);
  if (!required && !mail.length && !from.length) return;
  assert.equal(mail.length, 1);
  assert.equal(mail[0].type, "send_email");
  assert.equal(mail[0].name, binding);
  assert.equal(from.length, 1);
  assert.equal(from[0].type, "plain_text");
  assert.equal(from[0].text, sender);
}
