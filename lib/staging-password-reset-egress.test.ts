import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handleForgotPassword,type StaffPasswordRecoveryEnv} from './staff-password-recovery-handler';
test('wrong-origin staging recovery blocks before token issuance, provider access or recipient disclosure',async()=>{
 let accessed=0;
 const env={APP_ENV:'staging',get PINO_STAFF_PASSWORD_CORE(){accessed++;throw new Error('token issue forbidden');},get PINO_STAFF_PASSWORD_EMAIL(){accessed++;throw new Error('provider access forbidden');}} as unknown as StaffPasswordRecoveryEnv;
 const response=await handleForgotPassword(new Request('https://example.invalid/api/staff-auth/forgot-password',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'fixture@example.invalid'})}),env);
 assert.equal(response.status,503);assert.equal(accessed,0);assert.equal((await response.text()).includes('fixture@example.invalid'),false);
});

for (const scenario of ["verified", "unverified", "mismatch", "unknown", "provider failure"]) {
  test("Staging recovery " + scenario, async () => {
    const email = "qa@example.invalid";
    const sent:string[] = [];
    let cancelled = false;
    const env = {
      APP_ENV:"staging", STAFF_PASSWORD_RESET_FROM_EMAIL:"sender@example.invalid",
      PINO_STAFF_PASSWORD_CORE:{
        async requestPasswordReset(){return {delivery:scenario === "unknown" ? null : {
          email:scenario === "mismatch" ? "other@example.invalid" : email,
          token:"test-token", expiresAt:"future", stagingAccessVerified:scenario !== "unverified"
        }};},
        async cancelPasswordReset(){cancelled = true;}
      },
      PINO_STAFF_PASSWORD_EMAIL:{async send(message:{to:string;text:string}){
        sent.push(message.to + " " + message.text);
        if (scenario === "provider failure") throw new Error("fixture");
      }}
    } as unknown as StaffPasswordRecoveryEnv;
    const response = await handleForgotPassword(new Request("https://tos.staging.pinohouse.art/api/staff-auth/forgot-password",
      {method:"POST",body:JSON.stringify({email})}),env);
    assert.equal(response.status,202);
    assert.doesNotMatch(await response.text(),/test-token|example.invalid/);
    assert.equal(cancelled,["mismatch","unverified","provider failure"].includes(scenario));
    assert.equal(sent.length,["verified","provider failure"].includes(scenario) ? 1 : 0);
    if (sent.length) {
      assert.ok(sent[0].startsWith(email + " "));
      assert.ok(sent[0].includes("https://tos.staging.pinohouse.art/staff-password/reset#token=test-token"));
    }
  });
}
