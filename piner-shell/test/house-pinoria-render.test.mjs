import assert from "node:assert/strict";
import {test} from "node:test";
import vm from "node:vm";
import {renderMemberDestinations} from "../src/member-destinations.mjs";
import {housePinoriaClient} from "../src/house-pinoria-render.mjs";
import worker from "../src/staging-worker.mjs";

test("House mode marks only the loaded renderer and initial markup contains no Avatar or Wardrobe samples",async()=>{
  const model={person:{displayName:"QA",code:"QA"},worldAvatarHtml:"",wardrobe:[],banners:[],houseRuntime:true};
  const html=renderMemberDestinations(model,"/piner/house");
  assert.match(html,/data-house-pinoria-runtime/);
  assert.doesNotMatch(html,/data-world-style|data-ward-item=/);
  assert.doesNotMatch(renderMemberDestinations({...model,houseRuntime:false},"/piner/mytime"),/data-house-pinoria-runtime/);
  const url="https://app.staging.pinohouse.art/piner-member-destinations.js";
  const env={APP_ENV:"staging",PINER_MEMBER_DESTINATIONS_REVIEW_ENABLED:"true"};
  const off=await worker.fetch(new Request(url),env,{});
  assert.doesNotMatch(await off.text(),/data-house-pinoria-runtime/);
  const on=await worker.fetch(new Request(url),{...env,PINER_HOUSE_PINORIA_READ_ENABLED:"true"},{});
  const script=await on.text();
  assert.ok(script.includes(housePinoriaClient));
  assert.doesNotThrow(()=>new vm.Script(script));
});
