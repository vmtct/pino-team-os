import test from "node:test";
import assert from "node:assert/strict";
import {selectAvatarMediaPath,selectAvatarLayers,avatarLayerSource,nextBlinkCycle,blinkTimerDelay} from "./pap2936-avatar-presentation";
test("SET WebM is a single exclusive media path; no SET or failed/unsupported media selects layers",()=>{
  const set={setId:"set-a",revision:"r1",src:"blob:verified",ready:true,supportsLean:false};
  assert.deepEqual(selectAvatarMediaPath("aura",set),{kind:"set-webm",src:set.src,revision:set.revision});
  assert.deepEqual(selectAvatarMediaPath("lean",set),{kind:"layers"});
  assert.deepEqual(selectAvatarMediaPath("lean",{...set,supportsLean:true}),{kind:"set-webm",src:set.src,revision:set.revision});
  for(const invalid of [null,undefined,{...set,ready:false},{...set,src:""}])assert.deepEqual(selectAvatarMediaPath("aura",invalid),{kind:"layers"});
});
const layers=["AURA_GROUND","AURA_BACK","BACK","CHAR_BASE","OUTFIT","HAIR","FACE","HEADWEAR","EYEWEAR","PATH_MARK"].map(slot=>({slot,src:slot,closeEyeSrc:slot+"-closed",x:123,y:9,scale:.26}));
test("lean retains ordinary equipment and original geometry/z-order; aura preserves all layers",()=>{
  const lean=selectAvatarLayers(layers,"lean");
  assert.deepEqual(lean,layers.slice(2));
  assert.strictEqual(lean[0],layers[2]);
  assert.strictEqual(selectAvatarLayers(layers,"aura"),layers);
});
test("aura back and bottom independent, neither conflated with wing",()=>{
  for(const aura of ["AURA_GROUND","AURA_BACK"]){
    const pair=layers.filter(l=>l.slot===aura||l.slot==="BACK");
    assert.deepEqual(selectAvatarLayers(pair,"aura").map(l=>l.slot),[aura,"BACK"]);
    assert.deepEqual(selectAvatarLayers(pair,"lean").map(l=>l.slot),["BACK"]);
  }
});
test("blink swaps only FACE with decoded, current alternate, preserving fallback",()=>{
  for(const mode of ["lean","aura"] as const)for(const layer of selectAvatarLayers(layers,mode)){
    assert.equal(avatarLayerSource(layer,true,layer.closeEyeSrc),layer.slot==="FACE"?"FACE-closed":layer.src);
    assert.equal(avatarLayerSource(layer,true,undefined),layer.src);
    assert.equal(avatarLayerSource(layer,true,"old-revision"),layer.src);
    assert.equal(avatarLayerSource(layer,false,layer.closeEyeSrc),layer.src);
  }
});
test("blink timing and independently chosen double blink",()=>{
  assert.deepEqual(nextBlinkCycle(()=>.9999),[{closed:false,durationMs:5000},{closed:true,durationMs:300}]);
  assert.deepEqual(nextBlinkCycle(()=>0),[{closed:false,durationMs:3000},{closed:true,durationMs:150},{closed:false,durationMs:130},{closed:true,durationMs:150}]);
});

test("paint allowance affects only closures, preserving open time and double gap",()=>{
 assert.deepEqual(nextBlinkCycle(()=>0).map(blinkTimerDelay),[3000,167,130,167]);
 assert.deepEqual(nextBlinkCycle(()=>.9999).map(blinkTimerDelay),[5000,283]);
 assert.equal(blinkTimerDelay({closed:true,durationMs:225}),225);
});
