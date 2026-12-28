"use client";
import {useHousePlanes} from "./use-house-planes";
import type {HouseLook} from "./house-gpu";
const NO_IDS: readonly string[]=[];

import type { CSSProperties, ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import graphData from "./ambient-house-motion-graph.saved.json";
import { LayeredCharacter, type PinoriaCharacterConfig, type PinoriaWardRender } from "./layered-character";
import { resolvePinoriaEffectPresentation } from "../../lib/pinoria-effect-presentation";
import {
  reconcileAmbientAgents,
  stepAmbientAgents,
  type AmbientAgent,
  type AmbientMotionGraph,
} from "./ambient-house-motion";
import styles from "./ambient-house.module.css";
import { resolveAmbientHouseArea, type AmbientHouseArea } from "./ambient-house-area";
import type { PresenceExperience } from "./presence-contract";
import { advanceSpatialDialogue } from "../../lib/pap657-dialogue-proximity-engine";
import type { ActiveDialogue } from "../../lib/pap657-dialogue-runtime";
import { visibleDialogueLine } from "../../lib/pap657-dialogue-turn";

export type AmbientHouseActor = {
  id: string;
  actorType: "LEARNER" | "STAFF";
  name: string;
  config: PinoriaCharacterConfig | null;
  wardRender?: PinoriaWardRender | null;
  effectKey?: string | null;
  experience?: PresenceExperience;
};

const SAVED_GRAPH = graphData as AmbientMotionGraph;
const NO_APPROVED_AREAS: readonly AmbientHouseArea[] = [];
export const HOUSE_ASSETS = {
  back: "https://assets.pinohouse.art/draft/HouseBack.png",
  mid: "https://assets.pinohouse.art/draft/HouseMid.png",
  front: "https://assets.pinohouse.art/draft/HouseFront.png",
} as const;
export function AmbientHouseRuntime({ actors, areas = NO_APPROVED_AREAS, motionGraph, emergencePins = [], departingId = null, suppressedIds = NO_IDS, frozenIds = NO_IDS, gpuLooks = [], gpuScope = '', publishedDialogue = null, showText = true, renderCharacter }: { actors: readonly AmbientHouseActor[]; gpuLooks?: HouseLook[]; gpuScope?: string; areas?: readonly AmbientHouseArea[]; motionGraph?: AmbientMotionGraph | null; emergencePins?: readonly {id:string;areaId?:string;laneId:string;x:number;y:number}[]; departingId?: string | null; suppressedIds?: readonly string[]; frozenIds?: readonly string[]; publishedDialogue?: unknown; showText?: boolean; renderCharacter?: (actor:AmbientHouseActor,className:string)=>ReactNode }) {
  const GRAPH = motionGraph ?? SAVED_GRAPH;
  const idsKey = actors.map((actor) => actor.id).sort().join("|");
  const byId = useMemo(() => new Map(actors.map((actor) => [actor.id, actor])), [actors]);
  // Areas are supplied by an explicitly approved House configuration.
  // No mapping is inferred from labels or sample data; empty config safely uses global routing.
  // Stabilize the semantic routing snapshot, not the parent actor-array identity:
  // presence polling can replace actor objects without changing any approved area.
  const resolvedLaneKey = useMemo(() => JSON.stringify(actors.flatMap((actor) => {
    const result = resolveAmbientHouseArea(actor.experience ?? null, GRAPH, areas);
    return result.kind === "AREA" ? [[actor.id, result.laneIds] as const] : [];
  }).sort(([a], [b]) => a.localeCompare(b))), [actors, GRAPH, areas]);
  const preferredLaneIds = useMemo(
    () => new Map<string, readonly string[]>(JSON.parse(resolvedLaneKey) as [string, string[]][]),
    [resolvedLaneKey],
  );
  const emergenceKey = useMemo(() => JSON.stringify(actors.flatMap((actor) => {
    const resolved = resolveAmbientHouseArea(actor.experience ?? null, GRAPH, areas);
    const assigned = resolved.kind === "AREA" ? emergencePins.filter((pin) => pin.areaId === resolved.areaId) : [];
    const pins = assigned.length ? assigned : emergencePins.filter((pin) => !pin.areaId);
    return [[actor.id, pins
      .map((pin) => ({laneId:pin.laneId,x:pin.x}))] as const];
  }).sort(([a],[b]) => a.localeCompare(b))), [actors, GRAPH, areas, emergencePins]);
  const preferredEmergencePins = useMemo(() =>
    new Map<string, readonly {laneId:string;x:number}[]>(JSON.parse(emergenceKey) as [string,{laneId:string;x:number}[]][]),
    [emergenceKey]);
  const speedMultipliers = useMemo(() => new Map(actors.map((actor) => [actor.id, resolvePinoriaEffectPresentation(actor.effectKey)?.speedMultiplier ?? 1])), [actors]);
  const departing = useMemo(() => new Set(departingId ? [departingId] : []), [departingId]);
  const suppressedKey = suppressedIds.join("|");
  const suppressed = useMemo(() => new Set(suppressedKey ? suppressedKey.split("|") : []), [suppressedKey]);
  const frozenKey = JSON.stringify(frozenIds);
  const [agents, setAgents] = useState<AmbientAgent[]>(() => reconcileAmbientAgents([], actors.map((actor) => actor.id), GRAPH, preferredLaneIds, preferredEmergencePins));
  const previousFrame = useRef<number | null>(null);
  const [dialogues, setDialogues] = useState<ActiveDialogue[]>([]);
  const dialogueAgentsRef = useRef(agents);
  dialogueAgentsRef.current = agents;
  useEffect(() => {
    if (!publishedDialogue) { setDialogues([]); return; }
    const tick = () => {
      const now = Date.now();
      const positioned = dialogueAgentsRef.current.flatMap((agent) => {
        if (departing.has(agent.id) || suppressed.has(agent.id)) return [];
        const actor = byId.get(agent.id);
        const area = resolveAmbientHouseArea(actor?.experience ?? null, GRAPH, areas);
        return area.kind === "AREA" && area.laneIds.includes(agent.laneId)
          ? [{ id: agent.id, zoneId: area.areaId, x: agent.x, y: agent.y }]
          : [];
      });
      setDialogues((current) => advanceSpatialDialogue({ published: publishedDialogue, now, active: current, actors: positioned }));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [publishedDialogue, byId, GRAPH, areas, departing, suppressed]);

  useEffect(() => {
    const desiredIds = idsKey ? idsKey.split("|") : [];
    setAgents((current) => reconcileAmbientAgents(current, desiredIds, GRAPH, preferredLaneIds, preferredEmergencePins));
    previousFrame.current = null;
  }, [idsKey, resolvedLaneKey, preferredLaneIds, preferredEmergencePins, GRAPH]);

  useEffect(() => {
    const frozen = new Set(JSON.parse(frozenKey) as string[]);
    let frame = 0;
    const tick = (now: number) => {
      // Count all frames since the last motion update, including skipped frames.
      previousFrame.current ??= now;
      const elapsed = now - previousFrame.current;
      if (elapsed >= 40) {
        setAgents((current) => stepAmbientAgents(current, GRAPH, elapsed, { departingIds: departing, frozenIds: frozen, speedMultipliers, preferredLaneIds }));
        previousFrame.current = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [departing, frozenKey, speedMultipliers, resolvedLaneKey, preferredLaneIds, GRAPH]);

  const standard = GRAPH.canvas.width===1920 && GRAPH.canvas.height===1080 && !showText;
  const gpuLooksForPlanes = useMemo(
    () => standard ? gpuLooks.filter(({id}) => !departing.has(id) && !suppressed.has(id) && !byId.get(id)?.effectKey) : [],
    [standard, gpuLooks, departing, suppressed, byId],
  );
  const planes=useHousePlanes(gpuScope,gpuLooksForPlanes,agents);
  const renderNow = showText && dialogues.length ? Date.now() : 0;
  const behind = agents.filter((agent) => agent.depth === "behind");
  const front = agents.filter((agent) => agent.depth === "front");
  const renderAgent = (agent: AmbientAgent) => {
    const actor = byId.get(agent.id);
    if (!actor) return null;
    const effect = resolvePinoriaEffectPresentation(actor.effectKey);
    const scale = (0.72 + (agent.y / GRAPH.canvas.height) * 0.28) * (effect?.houseScale ?? 1);
    const style: CSSProperties & {"--agent-scale":string} = {
      // Invisible anchors keep the Welcome/Farewell DOM geometry. The canvas
      // already interpolates motion; avoid a second CSS animation per avatar.
      ...(planes.ids.has(agent.id) ? {
        visibility:"hidden",transition:"none",willChange:"auto",left:0,top:0,
        translate:`${agent.x/1920/.0855*100}% ${agent.y/(1920*.0855*115/164)*100}%`,
      } : {
        left: `${(agent.x / GRAPH.canvas.width) * 100}%`,
        top: `${(agent.y / GRAPH.canvas.height) * 100}%`,
      }),
      "--agent-scale": `${scale}`,
    };
    return <div key={agent.id} className={styles.agent} style={style} data-pinoria-effect={effect?.key ?? ""} data-effect-speed={effect?.speedMultiplier ?? 1} data-ambient-runtime-character={agent.id} data-ambient-runtime-self={agent.id} data-ambient-runtime-actor-type={actor.actorType} data-suppressed={suppressed.has(agent.id) ? "true" : "false"} data-lane={agent.laneId} data-motion-state={agent.motionState} data-connector={agent.connectorId ?? ""} data-departing={departing.has(agent.id) ? "true" : "false"}>
      {planes.ids.has(agent.id)?<span hidden data-character-state="canonical-self"/>:renderCharacter?renderCharacter(actor,styles.character):<LayeredCharacter className={styles.character} config={actor.config ?? {}} wardRender={actor.wardRender} effectKey={actor.effectKey} effectSurface="HOUSE_MINI" />}
      {showText ? <span>{actor.name}</span> : null}
      {showText && dialogues.filter((dialogue) => visibleDialogueLine(dialogue, agent.id, renderNow) !== null).map((dialogue) => (
        <span key={`${dialogue.actorA}-${dialogue.actorB}`} role="status" aria-live="off" data-social-dialogue={dialogue.zoneId} style={{ display: "block", maxWidth: 180, padding: "4px 8px", background: "white", borderRadius: 12, color: "#222" }}>
          {visibleDialogueLine(dialogue, agent.id, renderNow)}
        </span>
      ))}
    </div>;
  };

  return <div data-house-ambient-layer="" className={styles.viewport} aria-label={`${actors.length} actors moving in Pinoria House`}>
    <img className={`${styles.houseLayer} ${styles.back}`} src={HOUSE_ASSETS.back} alt="" />
    <div className={`${styles.agentPlane} ${styles.behind}`}><canvas ref={planes.back} aria-hidden="true" hidden={!planes.ids.size} width={1920} height={1080} className={styles.agentPlane}/>{behind.map(renderAgent)}</div>
    <img className={`${styles.houseLayer} ${styles.mid}`} src={HOUSE_ASSETS.mid} alt="" />
    <div className={`${styles.agentPlane} ${styles.front}`}><canvas ref={planes.front} aria-hidden="true" hidden={!planes.ids.size} width={1920} height={1080} className={styles.agentPlane}/>{front.map(renderAgent)}</div>
    <img className={`${styles.houseLayer} ${styles.houseFront}`} src={HOUSE_ASSETS.front} alt="" />
  </div>;
}
