"use client";
import {BoStagingPresentation} from "./BoStagingPresentation";
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { BoSavedView } from "./BoTableSettings";
/** Session-local view configuration; no public/shared persistence is implied. */
export function BoViewTabs({ views, changeViews, active, apply, onAdd, minimal = false, actions, builtIn }: { builtIn?: ReactNode; actions?: readonly string[]; minimal?: boolean; views: BoSavedView[]; changeViews: (v: BoSavedView[]) => void; active: string | null; apply: (v: BoSavedView | null) => void; onAdd: () => void }) {
  const staging=useContext(BoStagingPresentation);
  const permitted = (action: string) => !actions || actions.includes(action);
  const [editing, setEditing] = useState<string | null>(null), [name, setName] = useState(""), [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const popup = useRef<HTMLDivElement>(null), rename = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editing) { rename.current?.focus(); rename.current?.select(); } }, [editing]);
  useEffect(() => { if (!menu) return; const outside = (e: PointerEvent) => { if (!popup.current?.contains(e.target as Node)) setMenu(null); }; const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); }; document.addEventListener("pointerdown", outside); document.addEventListener("keydown", key); return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", key); }; }, [menu]);
  function begin(view: BoSavedView) { if (!permitted("rename")) return; setEditing(view.id); setName(view.name); setMenu(null); }
  function commit() { if (editing && name.trim()) changeViews(views.map(v => v.id === editing ? { ...v, name: name.trim().slice(0, 38) } : v)); setEditing(null); }
  return <><div className="tabs-left" role="tablist" aria-label="Chế độ xem bảng"
    onKeyDown={event => {
      if (!(event.target instanceof HTMLButtonElement) || event.target.getAttribute("role") !== "tab") return;
      if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
      const enabled = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)')];
      const index = enabled.indexOf(event.target);
      if (index < 0 || !enabled.length) return;
      event.preventDefault();
      const next = event.key === "Home" ? 0 : event.key === "End" ? enabled.length - 1 :
        (index + (event.key === "ArrowLeft" ? -1 : 1) + enabled.length) % enabled.length;
      enabled[next]?.focus();
      enabled[next]?.click();
    }}><button type="button" role="tab" aria-selected={!active} aria-controls="table-scroll" tabIndex={!active ? 0 : -1} className={"view-tab " + (!active ? "active" : "")} data-view="all" onClick={() => apply(null)}>≡ &nbsp; Tất cả</button>{builtIn}{!minimal && !staging ? <><button type="button" role="tab" aria-selected={false} aria-controls="table-scroll" tabIndex={-1} data-view="pending" className="view-tab" disabled>◇ &nbsp; Cần xử lý</button><button type="button" role="tab" aria-selected={false} aria-controls="table-scroll" tabIndex={-1} data-view="approved" className="view-tab" disabled>✓ &nbsp; Đã duyệt</button></> : null}{views.map(view => editing === view.id ? <input ref={rename} key={view.id} className="view-rename-input" aria-label="Tên Quick View" maxLength={38} value={name} onChange={e => setName(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") { e.preventDefault(); setEditing(null); } }} /> : <button type="button" role="tab" aria-selected={active === view.id} aria-controls="table-scroll" tabIndex={active === view.id ? 0 : -1} className={"view-tab saved-tab " + (active === view.id ? "active" : "")} data-saved={view.id} disabled={!permitted("apply")} key={view.id} draggable={permitted("reorder")} onClick={() => apply(view)} onDoubleClick={() => begin(view)} onContextMenu={e => { e.preventDefault(); setMenu({ id: view.id, x: e.clientX, y: e.clientY }); }} onKeyDown={e => { if (e.key === "F2") { e.preventDefault(); begin(view); } if (e.shiftKey && e.key === "F10") { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setMenu({ id: view.id, x: r.left, y: r.bottom }); } }} onDragStart={e => e.dataTransfer.setData("text/plain", "view:" + view.id)} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!permitted("reorder")) return; const id = e.dataTransfer.getData("text/plain").replace(/^view:/, ""), source = views.find(v => v.id === id); if (!source || id === view.id) return; const next = views.filter(v => v.id !== id); next.splice(next.findIndex(v => v.id === view.id), 0, source); changeViews(next); }}>▤ {view.name}</button>)}{!minimal || actions?.includes("add") ? <button type="button" id="add-view-tab" disabled={!permitted("add")} className="view-add" aria-label="Thêm Quick View" onClick={onAdd}>＋</button> : null}</div>{menu ? <div ref={popup} id="view-context-menu" className="view-context" role="menu" aria-label="Quick View" style={{ left: Math.max(8, Math.min(menu.x, innerWidth - 190)), top: Math.max(8, Math.min(menu.y, innerHeight - 100)) }}><button type="button" role="menuitem" disabled={!permitted("rename")} onClick={() => { const v = views.find(v => v.id === menu.id); if (v) begin(v); }}>Đổi tên</button><button type="button" role="menuitem" disabled={!permitted("delete")} onClick={() => { changeViews(views.filter(v => v.id !== menu.id)); setMenu(null); }}>Xóa view</button></div> : null}</>;
}
