"use client";

import { useEffect, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSeedling, faShieldHalved } from "@fortawesome/free-solid-svg-icons";
import { TosVNextButton } from "../tos-ds";
import { Initials } from "./OpsInitials";
import type { OpsReadModel } from "@/lib/tos-ops-v4-view-model";
import ops from "./ops.module.css";
import desk from "./station.module.css";

type GardenPlant = {
  id: string;
  slot: string;
  seed: string;
  locked: boolean;
  ready: number;
  canHarvest: boolean;
};

type GardenSeed = {
  itemId: string;
  name: string;
  quantity: number;
  revision: number;
};

type GardenSnapshot = {
  selfId: string;
  worldInstanceId: string;
  version: number;
  worldVersion: number;
  placements: GardenPlant[];
  emptySlots: string[];
  seeds?: GardenSeed[];
  potStock?: { itemId: string; name: string; quantity: number; revision: number }[];
  team?: { unlocked: number[]; experts: { id: string; name: string }[] } | null;
};

type Props = {
  centerId: string | null;
  authorizedCenterIds: readonly string[];
  model: OpsReadModel;
  guests: OpsReadModel["guests"];
  selectedStudentId: string | null;
  onSelectStudent: (id: string) => void;
  statusText: (value: string) => string;
  statusKind: (value: string) => string;
};

const API_BASE = "/api/tos-learning/pinoria/garden/";

export function StationGarden({
  centerId,
  authorizedCenterIds,
  model,
  guests,
  selectedStudentId,
  onSelectStudent,
  statusText,
  statusKind,
}: Props) {
  const [garden, setGarden] = useState<GardenSnapshot | null>(null);
  const [gardenOwner, setGardenOwner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [replaceTarget, setReplaceTarget] = useState<GardenPlant | null>(null);
  const [replaceSeedId, setReplaceSeedId] = useState("");

  const authorized = Boolean(centerId && authorizedCenterIds.includes(centerId));

  // Prioritize learners currently at PINO for fast reception/station operation.
  const orderedGuests = useMemo(() => {
    const rank = (id: string) => (model.attendance[id] === "ARRIVED" ? 0 : model.attendance[id] === "EXPECTED" ? 1 : 2);
    return [...guests].sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name, "vi"));
  }, [guests, model.attendance]);

  const student = orderedGuests.find((g) => g.id === selectedStudentId) ?? orderedGuests[0] ?? null;
  const studentKey = centerId && student ? `${centerId}:${student.id}` : null;

  useEffect(() => {
    setGarden(null);
    setGardenOwner(null);
    setMessage("");
    setReplaceTarget(null);
    setReplaceSeedId("");
  }, [studentKey]);

  async function post(path: string, body: object, idempotencyKey?: string) {
    if (!centerId) throw new Error("NO_CENTER");
    const response = await fetch(API_BASE + path, {
      method: "POST",
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
      },
      body: JSON.stringify({ centerId, ...body }),
    });
    if (!response.ok) throw new Error("GARDEN_UNAVAILABLE");
    return (await response.json()).data as GardenSnapshot;
  }

  async function loadSnapshot(targetStudentId: string, expected?: GardenSnapshot): Promise<GardenSnapshot> {
    const data = await post(`students/${encodeURIComponent(targetStudentId)}/snapshot`, {});
    if (!Array.isArray(data?.placements) || !Array.isArray(data?.emptySlots)) {
      throw new Error("INVALID_SNAPSHOT");
    }
    if (expected && (data.selfId !== expected.selfId || data.worldInstanceId !== expected.worldInstanceId)) {
      throw new Error("SCOPE_CHANGED");
    }
    return data;
  }

  async function openGarden() {
    if (!student || !authorized || busy) return;
    setBusy(true);
    setMessage("");
    setReplaceTarget(null);
    try {
      const next = await loadSnapshot(student.id);
      setGarden(next);
      setGardenOwner(studentKey);
    } catch {
      setGarden(null);
      setGardenOwner(null);
      setMessage("Chưa mở được khu vườn. Vui lòng kiểm tra kết nối Staging và quyền Center.");
    } finally {
      setBusy(false);
    }
  }

  async function handleHarvest(plant: GardenPlant) {
    if (!student || !garden || !plant.canHarvest || plant.locked || busy) return;
    setBusy(true);
    setMessage("");
    try {
      await post(
        `learners/${encodeURIComponent(garden.selfId)}/worlds/${encodeURIComponent(garden.worldInstanceId)}/execute`,
        {
          kind: "harvest",
          slot: plant.slot,
          version: garden.version,
          worldVersion: garden.worldVersion,
          reason: "Thu hoạch tại Trạm TOS",
        },
        crypto.randomUUID(),
      );
      const next = await loadSnapshot(student.id, garden);
      setGarden(next);
      setMessage(`Đã thu hoạch ô ${plant.slot}.`);
    } catch {
      setGarden(null);
      setMessage("Chưa xác minh được kết quả thu hoạch. Hãy mở lại vườn để kiểm tra.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReplace() {
    if (!student || !garden || !replaceTarget || busy) return;
    const seed = garden.seeds?.find((s) => s.itemId === replaceSeedId);
    if (!seed) {
      setMessage("Vui lòng chọn hạt giống muốn trồng thay.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await post(
        `learners/${encodeURIComponent(garden.selfId)}/worlds/${encodeURIComponent(garden.worldInstanceId)}/execute`,
        {
          kind: "replace",
          slot: replaceTarget.slot,
          seed: seed.itemId,
          revision: seed.revision,
          confirmLoss: true,
          version: garden.version,
          worldVersion: garden.worldVersion,
          reason: "Thay cây tại Trạm TOS",
        },
        crypto.randomUUID(),
      );
      const next = await loadSnapshot(student.id, garden);
      setGarden(next);
      setReplaceTarget(null);
      setReplaceSeedId("");
      setMessage(`Đã thay cây ở ô ${replaceTarget.slot}.`);
    } catch {
      setGarden(null);
      setReplaceTarget(null);
      setMessage("Chưa xác minh được kết quả thay cây. Hãy mở lại vườn để kiểm tra.");
    } finally {
      setBusy(false);
    }
  }

  const activeGarden = gardenOwner === studentKey ? garden : null;
  const availableSeeds = activeGarden?.seeds?.filter((s) => s.quantity > 0) ?? [];

  return (
    <>
      <div className={desk.twoColumn}>
        <section className={ops.panel} data-tos-ops="panel">
          <div className={ops.panelTitle} data-tos-ops="panelTitle">
            <h3>Chọn học viên</h3>
            <span>{model.loaded ? orderedGuests.length : "—"} hồ sơ</span>
          </div>
          <div className={desk.studentCards}>
            {!model.loaded && <p>Chưa tải được danh sách học viên.</p>}
            {model.loaded && orderedGuests.length === 0 && <div className={ops.empty}>Không có học viên khớp tìm kiếm.</div>}
            {orderedGuests.map((g) => (
              <button
                key={g.id}
                type="button"
                className={desk.studentChoice}
                aria-pressed={student?.id === g.id}
                onClick={() => onSelectStudent(g.id)}
              >
                <Initials text={g.initials} />
                <span>
                  <strong>{g.name}</strong>
                  <small>{statusText(model.attendance[g.id])} · {g.className}</small>
                </span>
              </button>
            ))}
          </div>
        </section>

        <div className={desk.wideColumn}>
          <section className={ops.panel} data-tos-ops="panel" aria-busy={busy}>
            <div className={ops.panelTitle} data-tos-ops="panelTitle">
              <h3>Sky Garden · {student?.name ?? "Chưa chọn học viên"}</h3>
              <span>{authorized ? "Theo Center · Không cần cửa sổ BO" : "Chưa có quyền Center"}</span>
            </div>

            {student && (
              <div
                className={`${ops.row} ${desk.studentSummary}`}
                style={{ flexWrap: "wrap", rowGap: "10px", alignItems: "center" }}
              >
                <Initials text={student.initials} />
                <div className={ops.rowCopy} style={{ flex: "1 1 160px", minWidth: "160px" }}>
                  <strong>{student.name}</strong>
                  <small>{student.className}</small>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginLeft: "auto" }}>
                  <span className={desk.statusPill} data-kind={statusKind(model.attendance[student.id])}>
                    {statusText(model.attendance[student.id])}
                  </span>
                  <TosVNextButton variant="primary" disabled={!authorized || busy} onClick={openGarden}>
                    {busy ? "Đang tải…" : activeGarden ? "Làm mới vườn" : "Mở Sky Garden"}
                  </TosVNextButton>
                </div>
              </div>
            )}

            {!activeGarden && (
              <div className={desk.previewArtwork}>
                <FontAwesomeIcon icon={faSeedling} />
                <strong>Sky Garden</strong>
                <small>
                  Chọn học viên bên trái và bấm <em>Mở Sky Garden</em> để xem cây, thu hoạch hoặc thay cây ngay tại Trạm TOS.
                </small>
              </div>
            )}

            {message && (
              <p role="status" className={ops.empty}>{message}</p>
            )}

            {activeGarden && (
              <>
                <div className={ops.panelTitle} data-tos-ops="panelTitle">
                  <h3>Cây đang trồng ({activeGarden.placements.length})</h3>
                  <span>Ô trống: {activeGarden.emptySlots.length}</span>
                </div>
                {activeGarden.placements.length === 0 ? (
                  <div className={ops.empty}>Khu vườn chưa có cây nào đang trồng.</div>
                ) : (
                  <div className={desk.dataTableWrap}>
                    <table className={desk.dataTable}>
                      <thead>
                        <tr>
                          <th>Ô</th>
                          <th>Cây</th>
                          <th>Trạng thái</th>
                          <th>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeGarden.placements.map((plant) => (
                          <tr key={plant.id}>
                            <td><strong>{plant.slot}</strong></td>
                            <td>{plant.seed}</td>
                            <td>
                              <span
                                className={desk.statusPill}
                                data-kind={plant.locked ? "alert" : plant.canHarvest ? "ok" : "waiting"}
                              >
                                {plant.locked ? "Đang khóa" : plant.canHarvest ? "Sẵn sàng thu" : "Đang lớn"}
                              </span>
                            </td>
                            <td>
                              <div className={ops.row}>
                                <TosVNextButton
                                  variant="primary"
                                  disabled={busy || plant.locked || !plant.canHarvest}
                                  onClick={() => handleHarvest(plant)}
                                >
                                  Thu hoạch
                                </TosVNextButton>
                                <TosVNextButton
                                  variant="secondary"
                                  disabled={busy || plant.locked || availableSeeds.length === 0}
                                  onClick={() => {
                                    setReplaceTarget(plant);
                                    setReplaceSeedId(availableSeeds[0]?.itemId ?? "");
                                  }}
                                >
                                  Thay cây
                                </TosVNextButton>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {replaceTarget && (
                  <div className={ops.callout} data-tos-ops="callout" role="alertdialog" aria-label="Xác nhận thay cây">
                    <strong>Xác nhận thay cây ở ô {replaceTarget.slot}</strong>
                    <span>
                      Thay cây sẽ <strong>làm mất cây cũ</strong> (không cất vào kho và không hoàn hạt giống). Sản lượng đến hạn được chốt trước khi thay.
                    </span>
                    <div className={ops.row}>
                      <label>
                        Hạt giống mới:{" "}
                        <select value={replaceSeedId} onChange={(e) => setReplaceSeedId(e.target.value)}>
                          {availableSeeds.map((seed) => (
                            <option key={seed.itemId} value={seed.itemId}>
                              {seed.name} (còn {seed.quantity})
                            </option>
                          ))}
                        </select>
                      </label>
                      <TosVNextButton variant="primary" disabled={busy || !replaceSeedId} onClick={handleConfirmReplace}>
                        Xác nhận thay &amp; bỏ cây cũ
                      </TosVNextButton>
                      <TosVNextButton variant="secondary" disabled={busy} onClick={() => setReplaceTarget(null)}>
                        Hủy
                      </TosVNextButton>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      <div className={ops.callout} data-tos-ops="callout">
        <strong>
          <FontAwesomeIcon icon={faShieldHalved} /> Phạm vi Trạm TOS
        </strong>
        <span>
          Mở xem và thao tác theo quyền Center tại Trạm TOS (không yêu cầu lớp học hay cửa sổ hoạt động BO). Các thay đổi được kiểm chứng phía máy chủ Core.
        </span>
      </div>
    </>
  );
}
