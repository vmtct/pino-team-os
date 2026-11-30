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
  function render(data, path) {
    const scene = data.avatar?.scenes?.find(value => id(value?.id) && typeof value.displayName === "string");
    avatar.replaceChildren(scene
      ? image(path + "/scene/" + scene.id, scene.displayName)
      : make("p", "Ch\u01B0a c\u00F3 c\u1EA3nh Pinoria."));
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
      if (!request.signal.aborted && selected() === student) render(data, path);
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
[data-house-pinoria-runtime] .ward-tile span{position:absolute;inset:auto 0 0;padding:3px;background:var(--canvas);font-size:12px}
[data-house-pinoria-runtime] [role="status"]{margin:1rem}
`;
