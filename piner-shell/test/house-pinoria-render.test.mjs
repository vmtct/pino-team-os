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

const selectedId = "01900000-0000-7000-8000-000000000001";
const sceneId = "01900000-0000-7000-8000-000000000002";
const itemId = number => "01900000-0000-7000-8000-" + String(number).padStart(12, "0");
const itemPath = number => "/api/piner/house/pinoria/" + selectedId + "/item/" + itemId(number);
const characterLayer = (number, slot) => ({
  itemId: itemId(number), slot, positionX: 0.2, positionY: -0.1, scale: 1.25, rotationDegrees: null,
});

async function runHouseRenderer(mode, layers, { opaque = null, navigateAfter = null } = {}) {
  const draws = [], transforms = [], sources = [], windowEvents = new Map();
  const location = { hash: "#pinoria-avatar" };
  let triggerNavigation = () => {};
  const element = tag => ({
    tag, children: [], attrs: {},
    setAttribute(name, value) { this.attrs[name] = value; },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    getContext() {
      if (this.width === 8) {
        let image;
        return {
          drawImage(img) { image = img; },
          getImageData() { return { data: [0, 0, 0, image.src === opaque ? 255 : 0] }; },
        };
      }
      return {
        save() {}, restore() {}, rotate() {}, scale() {}, fillRect() {},
        translate(...args) { transforms.push(args); },
        drawImage(img) { draws.push(img.src); },
      };
    },
  });
  const avatar = element("avatar");
  const wardrobe = element("wardrobe");
  const root = {
    querySelector: () => ({ dataset: { studentId: selectedId } }),
    addEventListener() {},
  };
  const pinoria = {
    closest: () => root,
    querySelector: selector => selector.includes("avatar") ? avatar : wardrobe,
  };
  class TestImage {
    set src(value) {
      this.value = value;
      sources.push(value);
      queueMicrotask(() => {
        if (value === navigateAfter) triggerNavigation();
        this.onload?.();
      });
    }
    get src() { return this.value; }
    removeAttribute(name) { if (name === "src") this.value = null; }
  }
  triggerNavigation = () => {
    location.hash = "#pinoria-wish";
    windowEvents.get("hashchange")();
  };
  vm.runInNewContext(housePinoriaClient, {
    document: { querySelector: () => pinoria, createElement: element },
    window: { addEventListener(name, listener) { windowEvents.set(name, listener); } },
    location, AbortController, Image: TestImage, queueMicrotask,
    fetch: async () => ({
      ok: true,
      json: async () => ({ data: {
        avatar: { scenes: [{ id: sceneId, displayName: "House" }], characterMode: mode, characterLayers: layers },
        wardrobe: [],
      } }),
    }),
  });
  await new Promise(resolve => setImmediate(resolve));
  return { avatar, draws, transforms, sources };
}

test("House avatar draws the loadout around the published base with canonical coordinates", async () => {
  const { avatar, draws, transforms, sources } = await runHouseRenderer("LOADOUT", [
    characterLayer(3, "BACK"),
    { ...characterLayer(4, "FACE"), assetUrl: "https://external.invalid/image.png" },
  ]);
  assert.deepEqual(sources, [itemPath(3), "https://assets.pinohouse.art/pinoria/char-base.png", itemPath(4)]);
  assert.deepEqual(draws, sources);
  assert.deepEqual(transforms, [[162, 216], [162, 216]]);
  const [scene, canvas] = avatar.children[0].children;
  assert.equal(scene.tag, "img");
  assert.equal(canvas.tag, "canvas");
  assert.equal(canvas.attrs["aria-label"], "Avatar Pinoria");
});

test("House avatar displays a Set only when all foreground sprites remain usable", async () => {
  const layers = [characterLayer(3, "OUTFIT"), characterLayer(4, "HAIR"), characterLayer(5, "FACE")];
  const available = await runHouseRenderer("SET", layers);
  assert.deepEqual(available.draws.slice(1), [itemPath(3), itemPath(4), itemPath(5)]);
  assert.equal(available.avatar.children[0].children.at(-1).tag, "canvas");
  const rejected = await runHouseRenderer("SET", layers, { opaque: itemPath(4) });
  assert.deepEqual(rejected.avatar.children[0].children.map(node => node.tag), ["img"]);
});

test("leaving the House avatar aborts pending images without painting a stale frame", async () => {
  const result = await runHouseRenderer("LOADOUT", [characterLayer(3, "BACK")], { navigateAfter: itemPath(3) });
  assert.deepEqual(result.sources, [itemPath(3)]);
  assert.deepEqual(result.draws, []);
  assert.deepEqual(result.avatar.children, []);
});
