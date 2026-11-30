// Served as external Staging assets. Use DOM text nodes for member data.
export const housePinoriaClient = String.raw`
(() => {
  const pinoria = document.querySelector("[data-house-pinoria-runtime]");
  if (!pinoria) return;
  const root = pinoria.closest("[data-member-destinations]");
  const avatar = pinoria.querySelector('[data-pinoria-view="avatar"]');
  const wardrobe = pinoria.querySelector(".destination-wardrobe");
  const id = value => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
  const make = (tag, text) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const selected = () => root.querySelector('[data-student-id][aria-selected="true"]')?.dataset.studentId;
  let pending, activeStudent, active = true;
  function status(message) {
    const notice = make("p", message);
    notice.setAttribute("role", "status");
    avatar.replaceChildren(notice);
    wardrobe.replaceChildren(make("li", message));
  }
  function clear() {
    pending?.abort();
    pending = undefined;
    activeStudent = undefined;
    avatar.replaceChildren();
    wardrobe.replaceChildren();
  }
  function image(src, alt) {
    const node = make("img");
    node.alt = alt;
    node.loading = "lazy";
    node.src = src;
    return node;
  }
  const characterWidth = 270, characterHeight = 480;
  const characterBase = "https://assets.pinohouse.art/pinoria/char-base.png";
  const backSlots = new Set(["AURA_GROUND", "AURA_BACK", "BACK"]);
  const characterSlots = new Set([...backSlots, "OUTFIT", "HAIR", "FACE", "HEADWEAR", "PATH_MARK"]);
  function loadCharacterImage(src, signal) {
    return new Promise(resolve => {
      if (signal.aborted) { resolve(null); return; }
      const img = new Image();
      const finish = result => {
        signal.removeEventListener("abort", cancel);
        img.onload = img.onerror = null;
        resolve(result);
      };
      const cancel = () => { finish(null); img.removeAttribute("src"); };
      img.onload = () => finish(img);
      img.onerror = () => finish(null);
      signal.addEventListener("abort", cancel, { once: true });
      img.decoding = "async";
      img.src = src;
    });
  }
  function hasTransparentSample(img) {
    const sample = make("canvas");
    sample.width = sample.height = 8;
    try {
      const ctx = sample.getContext("2d", { willReadFrequently: true });
      if (!ctx) return false;
      ctx.drawImage(img, 0, 0, 8, 8);
      const pixels = ctx.getImageData(0, 0, 8, 8).data;
      for (let alpha = 3; alpha < pixels.length; alpha += 4) {
        if (pixels[alpha] !== 255) return true;
      }
      return false;
    } catch { return false; }
  }
  async function paintCharacter(model, path, stage, signal) {
    const { characterMode: mode, characterLayers: layers } = model;
    if ((mode !== "LOADOUT" && mode !== "SET") || !Array.isArray(layers) || !layers.length || layers.length > 8 ||
        !layers.every(layer => id(layer?.itemId) && characterSlots.has(layer.slot) &&
          Number.isFinite(layer.positionX) && Math.abs(layer.positionX) <= 1 &&
          Number.isFinite(layer.positionY) && Math.abs(layer.positionY) <= 1 &&
          Number.isFinite(layer.scale) && layer.scale > 0 && layer.scale <= 10 &&
          (layer.rotationDegrees === null ||
            (Number.isFinite(layer.rotationDegrees) && Math.abs(layer.rotationDegrees) <= 360)))) return;
    const slots = new Set(layers.map(layer => layer.slot));
    const isSet = mode === "SET";
    if (slots.size !== layers.length || (isSet && !["HAIR", "FACE", "OUTFIT"].every(slot => slots.has(slot)))) return;

    const canvas = make("canvas");
    canvas.width = characterWidth;
    canvas.height = characterHeight;
    canvas.className = "house-character-canvas";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Avatar Pinoria");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (isSet) {
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, characterWidth, characterHeight);
    }

    const frames = isSet ? [null, ...layers] : [
      ...layers.filter(layer => backSlots.has(layer.slot)),
      null,
      ...layers.filter(layer => !backSlots.has(layer.slot)),
    ];
    let visibleLayer = false;
    for (const layer of frames) {
      const img = await loadCharacterImage(layer ? path + "/item/" + layer.itemId : characterBase, signal);
      if (signal.aborted) return;
      if (!img || (layer && (isSet || !backSlots.has(layer.slot)) && !hasTransparentSample(img))) {
        if (isSet) return;
        continue;
      }
      ctx.save();
      if (layer) {
        ctx.translate(characterWidth * (1 + layer.positionX) / 2, characterHeight * (1 + layer.positionY) / 2);
        ctx.rotate((layer.rotationDegrees ?? 0) * Math.PI / 180);
        ctx.scale(layer.scale, layer.scale);
        ctx.drawImage(img, -characterWidth / 2, -characterHeight / 2, characterWidth, characterHeight);
        visibleLayer = true;
      } else {
        ctx.globalAlpha = 0.35;
        ctx.drawImage(img, 0, 0, characterWidth, characterHeight);
      }
      ctx.restore();
    }
    if (visibleLayer && !signal.aborted) stage.append(canvas);
  }
  async function render(data, path, signal) {
    const scene = data.avatar?.scenes?.find(value => id(value?.id) && typeof value.displayName === "string");
    const stage = scene ? make("div") : null;
    if (stage) {
      stage.className = "house-avatar-stage";
      stage.append(image(path + "/scene/" + scene.id, scene.displayName));
      avatar.replaceChildren(stage);
    } else {
      avatar.replaceChildren(make("p", "Ch\u01B0a c\u00F3 c\u1EA3nh Pinoria."));
    }
    const cards = data.wardrobe.filter(value => id(value?.id) && typeof value.displayName === "string").map(item => {
      const row = make("li"), tile = make("button"), dialog = make("dialog");
      const heading = make("h2", item.displayName), close = make("button", "\u0110\u00F3ng");
      tile.type = close.type = "button";
      tile.className = "ward-tile";
      dialog.className = "ward-detail";
      dialog.setAttribute("aria-label", item.displayName);
      tile.setAttribute("aria-label", item.displayName);
      const src = path + "/item/" + item.id;
      tile.append(image(src, ""), make("span", item.displayName));
      tile.addEventListener("click", () => {
        dialog.replaceChildren(heading, close, image(src, item.displayName));
        dialog.showModal();
      });
      close.addEventListener("click", () => dialog.close());
      row.append(tile, dialog);
      return row;
    });
    wardrobe.replaceChildren(...(cards.length ? cards : [make("li", "T\u1EE7 \u0111\u1ED3 \u0111ang tr\u1ED1ng.")]));
    if (stage) await paintCharacter(data.avatar, path, stage, signal);
  }
  async function sync() {
    if (!active || !["#pinoria-avatar", "#pinoria-ward"].includes(location.hash)) {
      clear();
      return;
    }
    const student = selected();
    if (!id(student)) {
      clear();
      status("Ch\u1ECDn h\u1ECDc vi\u00EAn \u0111\u1EC3 xem Pinoria.");
      return;
    }
    if (activeStudent === student) return;
    clear();
    activeStudent = student;
    const request = new AbortController();
    pending = request;
    status("\u0110ang t\u1EA3i Pinoria\u2026");
    const path = "/api/piner/house/pinoria/" + student;
    try {
      const response = await fetch(path, {credentials:"same-origin", cache:"no-store", redirect:"error", signal:request.signal});
      if (!response.ok) throw Error("House Pinoria unavailable");
      const {data} = await response.json();
      if (!Array.isArray(data?.wardrobe)) throw Error("Invalid House Pinoria response");
      if (!request.signal.aborted && selected() === student) await render(data, path, request.signal);
    } catch {
      if (!request.signal.aborted) status("Ch\u01B0a t\u1EA3i \u0111\u01B0\u1EE3c Pinoria. H\u00E3y m\u1EDF l\u1EA1i tab \u0111\u1EC3 th\u1EED l\u1EA1i.");
    } finally {
      if (pending === request) pending = undefined;
    }
  }
  root.addEventListener("click", event => {
    if (event.target.closest(".destination-links a, .pinoria-nav a")) queueMicrotask(sync);
  });
  root.addEventListener("piner:select-student", () => { clear(); queueMicrotask(sync); });
  root.addEventListener("piner:sign-out", () => { active = false; clear(); });
  window.addEventListener("popstate", sync);
  window.addEventListener("hashchange", sync);
  window.addEventListener("pagehide", clear);
  sync();
})();
`;
export const housePinoriaCss = `
[data-house-pinoria-runtime] [data-pinoria-view="avatar"] img{display:block;width:100%;max-height:100dvh;object-fit:contain}
[data-house-pinoria-runtime] .house-avatar-stage{position:relative}
[data-house-pinoria-runtime] .house-character-canvas{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);height:100%;max-width:100%;max-height:100dvh;object-fit:contain;pointer-events:none}
[data-house-pinoria-runtime] .ward-tile span{position:absolute;inset:auto 0 0;padding:3px;background:var(--canvas);font-size:12px}
[data-house-pinoria-runtime] [role="status"]{margin:1rem}
`;
