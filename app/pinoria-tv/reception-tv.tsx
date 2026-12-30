"use client";
import {consumeHousePages} from "@/lib/house-event-reader";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {parseDialogueConfig,type DialogueConfig} from "../../lib/pap657-dialogue-config";
import { LayeredCharacter, pinoriaAssetUrl, type PinoriaCharacterConfig } from "./layered-character";
import { useTvPresenceAvatar, TvPresenceAvatarSprite } from "./tv-presence-avatar";
import { canReadTvAvatar,receptionWelcomeKey } from "@/lib/pap1380-tv-presence-avatar";
import { WardSessionTv } from "./ward-session-tv";
import { AmbientHouseRuntime, HOUSE_ASSETS } from "./ambient-house-runtime";
import type { AmbientHouseArea } from "./ambient-house-area";
import savedSpatialGraph from "./ambient-house-motion-graph.saved.json";
import type { AmbientMotionGraph } from "./ambient-house-motion";
import {parsePublishedHouseSpatialConfig,reconcileHouseSpatialRefresh,type HouseSpatialRefresh} from "../../lib/pinoria-house-spatial-runtime";
import {assetStatusFromEvidence,recordAssetFailure,type AssetEvidence} from "../../lib/pap659-asset-observation";
import {fetchBuildManifestProvenance} from "../../lib/pap659-build-provenance-client";
import {observedRuntimeFacts} from "../../lib/pap659-runtime-facts";
import {makeRuntimeObservation,sendRuntimeObservation} from "../../lib/pap659-runtime-observation-client";
import {readAppliedSpatialRevision} from "../../lib/pinoria-house-spatial-runtime";

import { confirmedCenterPrefix, advanceHouseSnapshotCursor, housePresenceSceneIsCurrent, houseRefreshSnapshotIsCurrent, selectUnseenHouseEvents } from "./house-event-sequence";
import { actorFromArrival, actorHasSource, parsePresenceEventPage, parsePresenceSnapshot, type PresenceActor, type PresenceActorType, type PresenceEvent, type PresenceSourceType } from "./presence-contract";
import { claimPresentation, completePresentation, presentationStatus, shouldReleaseTvScene, isCurrentTvPresentationClaim, completionAlreadyReleased } from "./presentation-client";
import { readAmbientWish } from "./wish-shell/ambient";
import { WishRevealScene, wishRevealSceneMs } from "./wish-reveal-scene";
import type { PinoriaPresentation } from "./presentation-types";
import { pollPendingReplay, loadReplayProjection, acknowledgeRenderedReplay, type PendingTvReplay } from "./replay-runtime-client";
import { acceptsTvReplayInstruction } from "./replay-command-guard";
import { EggHatchScene, EGG_HATCH_SCENE_MS } from "./egg-hatch-scene";
import { CompanionRitualScene, COMPANION_RITUAL_SCENE_MS } from "./companion-ritual-scene";
import { OnboardingCeremonyScene, OnboardingPreviewScene, ONBOARDING_CEREMONY_SCENE_MS } from "./onboarding-ceremony-scene";
import type { OnboardingPreview } from "./onboarding-ceremony-types";
import { eligibleTvEvent, readSafeTvPolicy, displayNameForSharedTv, defaultSharedTvPolicy, redactTvPresentationName } from "@/lib/pinoria-tv-policy-runtime";
import { DressingAvatarScene, TvSparkles } from "./dressing-avatar-scene";
import { dressingReadUrl, parseDressingProjection, type DressingItem } from "@/lib/pinoria-tv-dressing-read";
import {projectTvSceneContext,sceneEquipmentLayers} from "@/lib/pap2915-tv-scene-context";
import {sceneFrame,captureDepartureDisplay,activeDepartureDisplay,departureFrameKey,type LiveDepartureFrame,type DepartureDisplaySnapshot} from "@/lib/pap2915-tv-departure-snapshot";
import styles from "./reception-tv.module.css";
import {useNativeAsyncTvReview} from "@/app/components/tos-vnext/useNativeAsyncTvReview";
import {useCenterGiftTv} from "@/app/components/tos-vnext/useCenterGiftTv";
import {liveGiftTvScene} from "@/lib/pap2768-student-house-live-tv-port";
import type {NativeGiftStageProof} from "@/lib/pap2768-student-house-native-stage";
import {finishGiftScene,welcomeExit, waitForWelcomeFrame, type OfferReadiness} from "@/lib/pap2973-welcome";
import {freezeGiftOnArrivalScene,retainCurrentScenesOnReconnect,type FrozenGiftPayload} from "@/lib/pinoria-tv-scene-program";
import {recordTvTimeline,shortRef} from "@/lib/pinoria-tv-timeline-tracker";
import {TvTimelineDebugOverlay} from "./tv-timeline-debug";
import {StudentHouseProjectedWearingSprite} from "@/app/components/tos-vnext/StudentHouseWearingSprite";
import {isPinnedGiftScene,nativeGiftMountScope,selectNativeGiftTvView,type NativeAsyncTvMount} from "@/lib/pap2768-student-house-native-tv-mount";
import {IsolatedHouseAds,houseAdsApi,type AdMediaMime} from "@/lib/house-ad-isolated-playback";


type Scene = {
  id: string;
  kind: "arrival" | "departure";
  name: string;
  occurredAt: string;
  config: PinoriaCharacterConfig;
  actorType: PresenceActorType;
  pinoriaSelfId: string;
  sourceType: PresenceSourceType;
  sourceId: string;
  phase: "transition" | "performance" | "dressing" | "handoff";
  departureDisplay?:DepartureDisplaySnapshot;
  frozenGift?:FrozenGiftPayload<DressingItem>;
};

const CENTER_STORAGE = "pino.arrival.centerId";
const ARRIVAL_PERFORMANCE_MS = 5200;
const ARRIVAL_HANDOFF_MS = 1800;
const DRESSING_MS = 15000;
const DEPARTURE_TRANSITION_MS = 1200;
const DEPARTURE_PERFORMANCE_MS = 5200;

export function ReceptionTv({ fixedCenterId, apiBase = "/api/pinoria-tv", approvedHouseAreas, runtimeIdentity, staffPolicyRef, staffPolicy, nativeGiftReview:admittedGiftMount }: { nativeGiftReview?:NativeAsyncTvMount; nativeGiftProof?:NativeGiftStageProof; fixedCenterId?: string; apiBase?: string; approvedHouseAreas?: readonly AmbientHouseArea[]; staffPolicyRef?: string; staffPolicy?: ReturnType<typeof defaultSharedTvPolicy>; runtimeIdentity?: {displayId:string;sessionId:string;deviceId:string|null} } = {}) {
  const [revoked, setRevoked] = useState(false);
  const [centerId, setCenterId] = useState("");
  const [spatial,setSpatial]=useState<HouseSpatialRefresh>({active:null,pending:null});
  // Only a successful authenticated null response proves that this session is using fallback.
  const [fallbackProof,setFallbackProof]=useState<string|null>(null);
  const [assetEvidence,setAssetEvidence]=useState<AssetEvidence>({failedAssetIds:[]});
  // Asset failures belong to a single authenticated TV session, not the next device session.
  useEffect(()=>{setAssetEvidence({failedAssetIds:[]});},[runtimeIdentity?.sessionId]);
  const observedAssetStatus=assetStatusFromEvidence(assetEvidence);
  const [manifestDigest,setManifestDigest]=useState<string|null>(null);
  useEffect(()=>{
    let cancelled=false;
    setManifestDigest(null);
    if(!runtimeIdentity?.sessionId)return;
    void fetchBuildManifestProvenance().then(value=>{if(!cancelled)setManifestDigest(value);});
    return()=>{cancelled=true;};
  },[runtimeIdentity?.sessionId]);
  const liveActorCountRef=useRef(0);
  const [draft, setDraft] = useState("");
  const [connected, setConnected] = useState(false);
  const [inside, setInside] = useState<PresenceActor[]>([]);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [presentation, setPresentation] = useState<PinoriaPresentation | null>(null);
  const [ambientQueue, queueWish] = useState<PinoriaPresentation[]>([]);
  const pendingWish = ambientQueue[0];
  const lastAmbientWish = useRef("");
  const activePresentationIdRef = useRef<string | null>(null);
  activePresentationIdRef.current = presentation?.id ?? null;
  const runtimeDisplayId=runtimeIdentity?.displayId ?? "";
  const runtimeSessionId=runtimeIdentity?.sessionId ?? "";
  // Local cache identity only. Never send this key to the staff policy endpoint.
  const departureScope=runtimeIdentity
    ? runtimeDisplayId&&runtimeSessionId?JSON.stringify(["display",runtimeDisplayId,runtimeSessionId]):undefined
    : staffPolicyRef;
  const runtimeDeviceId=runtimeIdentity?.deviceId ?? null;
  const appliedRevision=readAppliedSpatialRevision(spatial);
  const fallbackConfirmed=fallbackProof===centerId+":"+runtimeSessionId&&!spatial.active&&!spatial.pending;
  useEffect(()=>{
    if(!runtimeSessionId||!runtimeDisplayId||!runtimeDeviceId)return;
    const observation=makeRuntimeObservation({sessionId:runtimeSessionId,displayId:runtimeDisplayId,deviceId:runtimeDeviceId},observedRuntimeFacts({buildDigest:manifestDigest,appliedConfigRevision:appliedRevision,fallbackConfirmed,assetEvidence}));
    if(!observation)return;
    // A session-bound report only; Core retains rendererAcknowledged:false until actual render proof.
    // Core considers observations stale after 30s; keep a 15s heartbeat while mounted.
    // The same strictly validated report is renewed without fabricating render ACK.
    let inFlight=false;
    const report=async()=>{if(inFlight)return;inFlight=true;try{await sendRuntimeObservation(`${apiBase}/observation`,observation);}finally{inFlight=false;}};
    void report();
    const timer=window.setInterval(()=>void report(),15000);
    return()=>window.clearInterval(timer);
  },[runtimeSessionId,runtimeDisplayId,runtimeDeviceId,manifestDigest,appliedRevision,fallbackConfirmed,assetEvidence,apiBase]);
  const [replayFrame, setReplayFrame] = useState<{command:PendingTvReplay;generation:number}|null>(null);
  const replayBusy = useRef(false);
  const replayLastRevision = useRef(0);
  const replayLoadedCommand = useRef("");
  const [replaySceneKey, setReplaySceneKey] = useState("");
  const [replayedPresentationId, setReplayedPresentationId] = useState("");
  const replayScope = useRef("");
  const [onboardingPreview, setOnboardingPreview] = useState<OnboardingPreview | null>(null);
  const [policy,setPolicy] = useState(() => staffPolicy ?? defaultSharedTvPolicy());
  const [publishedDialogue,setPublishedDialogue] = useState<DialogueConfig|null>(null);
  useEffect(()=>{
    if(!centerId||staffPolicyRef){setPublishedDialogue(null);return;}
    let mounted=true;
    setPublishedDialogue(null); // Never carry another Center dialogue configuration.
    const pull=async()=>{
      try{
        const response=await fetch(apiBase+"/dialogue-config",{cache:"no-store"});
        if(response.status===401||response.status===403){if(mounted)setPublishedDialogue(null);return;}
        if(!response.ok)return; // Transient outage: retain same-session LKG.
        const body=await response.json() as {data?:{configuration?:unknown}|null};
        const parsed=parseDialogueConfig(body.data?.configuration);
        if(mounted)setPublishedDialogue(parsed); // Null/invalid active config disables dialogue.
      }catch{
        // Keep last-known-good for transient network errors within this session/Center.
      }
    };
    void pull();
    const timer=window.setInterval(()=>void pull(),30000);
    return()=>{mounted=false;window.clearInterval(timer);};
  },[apiBase,centerId,runtimeSessionId,staffPolicyRef]);
  useEffect(() => {
    if(!centerId||staffPolicyRef)return;
    setPolicy(defaultSharedTvPolicy()); // Never carry a permissive Center policy across TV scopes.
    let mounted=true;
    const pull=async()=>{
      try{
        const response=await fetch(apiBase+"/policy",{cache:"no-store"});
        if(!response.ok)return;
        const body=await response.json() as {data?:unknown};
        const parsed=readSafeTvPolicy(body.data,centerId);
        if(mounted&&parsed)setPolicy(parsed);
      }catch{
        // Keep last-known-good; the initial default hides optional private fields.
      }
    };
    void pull();
    const timer=window.setInterval(()=>void pull(),30000);
    return()=>{mounted=false;window.clearInterval(timer)};
  },[apiBase,centerId,staffPolicyRef]);
  const cursor = useRef(0);
  const presentedSequence = useRef(0);
  const wasConnected = useRef(false);
  const liveDepartureFrames=useRef(new Map<string,LiveDepartureFrame>());
  const presentationBusy = useRef(false);
  const presentationGeneration = useRef(0);
  const presentationCenter = useRef("");
  const housePollInFlight = useRef(false);
  const onboardingPollInFlight = useRef(false);
  const houseSnapshotRefreshedAt = useRef(0);
  const houseGeneration = useRef(0);
  const stageRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const fit = () => stage.style.setProperty("--tv-scale", String(Math.min(window.innerWidth / 1920, window.innerHeight / 1080)));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [centerId, revoked]);
  const [arrivalHandoffTarget, setArrivalHandoffTarget] = useState<{ left: string; top: string; width: string; height: string } | null>(null);
  const [departureOrigin, setDepartureOrigin] = useState<{ left: string; top: string; width: string; height: string } | null>(null);

  useEffect(() => {
    const query = fixedCenterId?.trim() || new URLSearchParams(location.search).get("centerId")?.trim() || "";
    const saved = fixedCenterId ? "" : localStorage.getItem(CENTER_STORAGE)?.trim() ?? "";
    const value = query || saved;
    if (!value) return;
    setCenterId(value);
    setDraft(value);
    if (query && !fixedCenterId) localStorage.setItem(CENTER_STORAGE, query);
  }, [fixedCenterId]);
  liveActorCountRef.current=inside.length+scenes.length+(presentation?1:0);
  // Device-authenticated read of Core published TV config. An outage or invalid
  // payload never replaces last-known-good. New geometry waits until House is empty.
  useEffect(()=>{
    if(!centerId||staffPolicyRef){setSpatial({active:null,pending:null});setFallbackProof(null);return;}
    let cancelled=false;
    setSpatial({active:null,pending:null});setFallbackProof(null);
    async function pollSpatial(){
      try{
        const response=await fetch(`${apiBase}/spatial-config`,{cache:"no-store"});
        if(!response.ok)throw new Error("TV spatial config unavailable");
        const body=await response.json() as {data?:unknown};
        if(cancelled)return;
        const candidate=parsePublishedHouseSpatialConfig(body.data);
        if(candidate){setFallbackProof(null);setSpatial(previous=>reconcileHouseSpatialRefresh(previous,candidate,liveActorCountRef.current));}
        else if(body.data===null)setFallbackProof(centerId+":"+runtimeSessionId); // Authenticated explicit absence, not fetch failure.
      }catch{/* Fails closed: keep saved/default or last-known-good revision. */}
    }
    void pollSpatial();
    const timer=window.setInterval(()=>void pollSpatial(),12000);
    return()=>{cancelled=true;window.clearInterval(timer);};
  },[centerId,apiBase,runtimeSessionId,staffPolicyRef]);
  useEffect(()=>{
    if(inside.length===0&&scenes.length===0&&!presentation)setSpatial(previous=>reconcileHouseSpatialRefresh(previous,null,0));
  },[inside.length,scenes.length,presentation]);
  const spatialGraph=useMemo<AmbientMotionGraph | undefined>(()=>{
    const current=spatial.active?.configuration;
    if(!current)return undefined;
    return {...(savedSpatialGraph as AmbientMotionGraph),canvas:current.canvas,
      horizontalLanes:current.graph.horizontalLanes,rawConnectors:current.graph.rawConnectors};
  },[spatial.active]);
  const configuredAreas=spatial.active?.configuration.areas ?? approvedHouseAreas;
  const pollHouse = useCallback(async (streamPage?: Response, signal?: AbortSignal) => {
    if (!centerId || revoked || housePollInFlight.current) return;
    housePollInFlight.current = true;
    const generation = houseGeneration.current;
    const staffBase = "/api/tos-learning/pinoria/tv-policies/house-ambient";
    const query = "?centerId=" + encodeURIComponent(centerId)
      + (staffPolicyRef ? "&policyRef=" + encodeURIComponent(staffPolicyRef) : "");
    const snapshotUrl = (staffPolicyRef ? staffBase + "/snapshot" : `${apiBase}/snapshot`) + query;
    const eventsUrl = (staffPolicyRef ? staffBase + "/events" : `${apiBase}/events`) + query;
    const read = async (url: string, fresh = false) => {
      const response = !fresh && streamPage && url.startsWith(eventsUrl + "&") ? streamPage : await fetch(url, { cache: "no-store", signal });
      if ((response.status === 401 || response.status === 403 || (staffPolicyRef && response.status === 404)) && generation === houseGeneration.current) {
        setInside([]);
        setScenes([]);
        setRevoked(true);
      }
      return response;
    };
    const verifyCenter = (data: unknown) => {
      if (staffPolicyRef && (!data || typeof data !== "object" || !("centerId" in data) || data.centerId !== centerId))
        throw new Error("House Ambient Center mismatch");
    };
    try {
      if (!wasConnected.current) {
        const response = await read(snapshotUrl + "&t=" + Date.now());
        const json = await response.json() as { data?: unknown };
        if (!response.ok || !json.data) throw new Error("offline");
        verifyCenter(json.data);
        const snapshot = parsePresenceSnapshot(json.data);
        if (generation !== houseGeneration.current) return;
        const advanced = advanceHouseSnapshotCursor(snapshot.cursor, cursor.current, presentedSequence.current);
        if (advanced.applySnapshot) {
          const cursorBefore = cursor.current;
          cursor.current = advanced.cursor;
          presentedSequence.current = advanced.presentedSequence;
          setInside(snapshot.actors);
          houseSnapshotRefreshedAt.current = Date.now();
          // Snapshot is reconnect truth: drop departed/stale scenes, but preserve
          // active or queued arrivals (including frozen Gift) whose actor is still present.
          setScenes((queue) => {
            const kept = retainCurrentScenesOnReconnect(queue, (queued) =>
              snapshot.actors.some((actor) => actor.pinoriaSelfId === queued.pinoriaSelfId
                && actorHasSource(actor, queued.sourceType, queued.sourceId)));
            if (queue.length || cursorBefore !== advanced.cursor) {
              recordTvTimeline({
                type: "POLL_SNAPSHOT_RECONNECT",
                cursorBefore,
                cursorAfter: advanced.cursor,
                keptCount: kept.length,
                droppedCount: queue.length - kept.length,
              });
            }
            return kept;
          });
        }
        setConnected(true);
        wasConnected.current = true;
        return;
      }
      const response = await read(eventsUrl + "&after=" + cursor.current + "&t=" + Date.now());
      const json = await response.json() as { data?: unknown };
      if (!response.ok || !json.data) throw new Error("offline");
      if (generation !== houseGeneration.current) return;
      verifyCenter(json.data);
      const page = parsePresenceEventPage(json.data);
      if (page.cursor < cursor.current) {
        setConnected(true);
        return;
      }
      const unseen = selectUnseenHouseEvents(page.events, presentedSequence.current, page.cursor);
      if (unseen.hasGap) {
        const after = cursor.current;
        recordTvTimeline({
          type: "POLL_GAP",
          cursorBefore: after,
          cursorAfter: page.cursor,
          itemCount: unseen.events.length,
          reason: !staffPolicyRef ? "no_staff_policy" : after !== presentedSequence.current ? "cursor_mismatch" : "confirming",
        });
        if (!staffPolicyRef || after !== presentedSequence.current) throw new Error("House gap");
        const retry = await read(eventsUrl + "&after=" + after + "&t=" + Date.now(), true);
        if (!retry.ok) throw new Error("House confirmation failed");
        const body = await retry.json() as { data?: unknown };
        if (generation !== houseGeneration.current || signal?.aborted) return;
        verifyCenter(body.data);
        if (after !== cursor.current || after !== presentedSequence.current ||
            !confirmedCenterPrefix(after, page, parsePresenceEventPage(body.data))) {
          recordTvTimeline({ type: "POLL_GAP", cursorBefore: after, cursorAfter: page.cursor, reason: "page_mismatch" });
          throw new Error("House page mismatch");
        }
      }
      if (staffPolicyRef && !runtimeDisplayId) {
        const candidate = readAmbientWish(json.data, centerId, staffPolicyRef);
        if (candidate && candidate.id !== lastAmbientWish.current) {
          lastAmbientWish.current = candidate.id;
          queueWish(previous => previous.some(x => x.id === candidate.id) ? previous : [...previous.slice(-9), candidate]);
        }
      }
      cursor.current = Math.max(cursor.current, page.cursor);
      presentedSequence.current = Math.max(presentedSequence.current, unseen.lastSequence);
      if (unseen.events.some((event) => event.kind === "RECONCILE_REQUIRED")) {
        // Aggregate source transitions are snapshot-only: never flash a partial hero from the same page.
        recordTvTimeline({ type: "POLL_RECONCILE", cursorBefore: cursor.current, cursorAfter: page.cursor, itemCount: unseen.events.length });
        setConnected(false);
        wasConnected.current = false;
        return;
      }
      if (unseen.events.length) {
        enqueuePresenceEvents(unseen.events.filter((event): event is PresenceEvent => event.kind === "PRESENCE_EVENT"));
      }
      if (Date.now() - houseSnapshotRefreshedAt.current >= 1500) {
        const snapshotResponse = await read(snapshotUrl + "&t=" + Date.now());
        const snapshotJson = await snapshotResponse.json() as { data?: unknown };
        if (!snapshotResponse.ok || !snapshotJson.data) throw new Error("offline");
        if (generation !== houseGeneration.current) return;
        verifyCenter(snapshotJson.data);
        const snapshot = parsePresenceSnapshot(snapshotJson.data);
        if (houseRefreshSnapshotIsCurrent(snapshot.cursor, cursor.current, presentedSequence.current)) {
          setInside(snapshot.actors);
          setScenes((queue) => queue.filter((queued) => queued.kind !== "arrival"
            || snapshot.actors.some((actor) => actor.pinoriaSelfId === queued.pinoriaSelfId
              && actorHasSource(actor, queued.sourceType, queued.sourceId))));
        }
        houseSnapshotRefreshedAt.current = Date.now();
      }
      setConnected(true);
    } catch (error) {
      if (generation === houseGeneration.current) {
        recordTvTimeline({ type: "POLL_ERROR", cursorBefore: cursor.current, reason: error instanceof Error ? error.message.slice(0, 60) : "poll_error" });
        setConnected(false);
        wasConnected.current = false;
      }
    } finally {
      if (generation === houseGeneration.current) housePollInFlight.current = false;
    }
  }, [apiBase, centerId, policy, staffPolicyRef, revoked, departureScope, runtimeDisplayId]);
  function enqueuePresenceEvents(events: PresenceEvent[]) {
    const displayTime=Date.now();
    const departureDisplays=new Map(events.map(event=>[event.sequence,captureDepartureDisplay(event,
      liveDepartureFrames.current.get(departureFrameKey(event.pinoriaSelfId,event.sourceType,event.sourceId)),
      centerId,departureScope,displayTime)]));
    setScenes((queue) => {
      const additions = events.filter((event,index)=>{
        const isDupInBatch=events.findIndex(candidate=>candidate.sequence===event.sequence && candidate.pinoriaSelfId===event.pinoriaSelfId
          && candidate.sourceType===event.sourceType && candidate.sourceId===event.sourceId)!==index;
        if(isDupInBatch)return false;
        const isEligible=eligibleTvEvent(policy,event.type,event.occurredAt,new Date());
        if(!isEligible){
          recordTvTimeline({type:"ENQUEUE_SKIPPED",seq:String(event.sequence),kind:event.type,visitRef:shortRef(event.sourceId),reason:"not_eligible"});
          return false;
        }
        const isDupInQueue=queue.some(existing=>existing.id===`${event.sequence}` && existing.pinoriaSelfId===event.pinoriaSelfId
          && existing.sourceType===event.sourceType && existing.sourceId===event.sourceId);
        if(isDupInQueue){
          recordTvTimeline({type:"ENQUEUE_SKIPPED",seq:String(event.sequence),kind:event.type,visitRef:shortRef(event.sourceId),reason:"duplicate"});
          return false;
        }
        return true;
      }).map((event) => ({
        id: `${event.sequence}`,
        kind: event.type === "ARRIVAL" ? "arrival" as const : "departure" as const,
        name: displayNameForSharedTv(policy,event.payload.displayName),
        occurredAt: event.occurredAt,
        config: event.payload.character ?? {},
        actorType: event.actorType,
        pinoriaSelfId: event.pinoriaSelfId,
        sourceType: event.sourceType,
        sourceId: event.sourceId,
        phase: event.type === "DEPARTURE" ? "transition" as const : "performance" as const,
        departureDisplay:departureDisplays.get(event.sequence),
      }));
      const nextQueue = [...queue, ...additions];
      for (const item of additions) {
        recordTvTimeline({
          type: "ENQUEUE_EVENT",
          seq: item.id,
          kind: item.kind,
          visitRef: shortRef(item.sourceId),
          queueLen: nextQueue.length,
        });
      }
      return nextQueue;
    });
    setInside((current) => {
      const next = new Map(current.map((item) => [item.pinoriaSelfId, item]));
      for (const event of events) {
        if (event.type === "ARRIVAL") next.set(event.pinoriaSelfId, actorFromArrival(event));
      }
      return [...next.values()];
    });
  }

  useEffect(() => {
    if (!centerId) return;
    houseGeneration.current += 1;
    const generation = houseGeneration.current;
    housePollInFlight.current = false;
    wasConnected.current = false;
    if (revoked) return;
    const base = staffPolicyRef ? "/api/tos-learning/pinoria/tv-policies/house-ambient" : apiBase;
    let timer: number | undefined, timeout: number | undefined, retryAfter = 0;
    let controller: AbortController | undefined;
    const current = () => houseGeneration.current === generation;
    const loop = async () => {
      if (!current()) return;
      const connection = new AbortController();
      controller = connection;
      const heartbeat = () => {
        window.clearTimeout(timeout);
        timeout = window.setTimeout(() => connection.abort(), 20000);
      };
      heartbeat();
      try {
        if (!wasConnected.current || Date.now() < retryAfter || location.hostname !== "tos.staging.pinohouse.art") {
          await pollHouse(undefined,connection.signal);
          return;
        }
        const query = new URLSearchParams({centerId,after:String(cursor.current),t:String(Date.now())});
        if (staffPolicyRef) query.set("policyRef",staffPolicyRef);
        const response = await fetch(base+"/events?"+query,{
          headers:{"x-pinoria-house-stream":"1"},cache:"no-store",signal:connection.signal,
        });
        const apply = async (page: Response) => {
          if (!current() || connection.signal.aborted) return false;
          await pollHouse(page,connection.signal);
          return current() && wasConnected.current;
        };
        if (!response.headers.get("content-type")?.startsWith("text/event-stream")) {
          retryAfter=Date.now()+60000;
          await apply(response);
        } else if (!await consumeHousePages(response,apply,heartbeat)) {
          // Routine server/proxy SSE rotation must not mark the TV disconnected
          // or trigger a snapshot wipe of an active Welcome / 15s Gift scene.
          retryAfter=Date.now()+30000;
        }
      } catch {
        if (current()) {
          retryAfter=Date.now()+30000;
          wasConnected.current=false;
          setConnected(false);
        }
      } finally {
        window.clearTimeout(timeout);
        if (current()) timer=window.setTimeout(loop,750);
      }
    };
    void loop();
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(timeout);
      if (houseGeneration.current === generation) houseGeneration.current += 1;
      controller?.abort();
      housePollInFlight.current = false;
    };
  }, [centerId, pollHouse, apiBase, staffPolicyRef, revoked]);
  const pollOnboardingPreview = useCallback(async () => {
    if (!centerId || staffPolicyRef || onboardingPollInFlight.current) return;
    onboardingPollInFlight.current = true;
    try {
      const response = await fetch(`${apiBase}/onboarding-preview?centerId=${encodeURIComponent(centerId)}&t=${Date.now()}`, { cache: "no-store" });
      const json = await response.json() as { data?: OnboardingPreview | null };
      if (!response.ok) throw new Error("preview unavailable");
      const next = json.data ?? null;
      setOnboardingPreview(eligibleTvEvent(policy,"ONBOARDING_CEREMONY",new Date().toISOString(),new Date()) && next ? {...next,displayName:displayNameForSharedTv(policy,next.displayName)} : null);
      if (next && eligibleTvEvent(policy,"ONBOARDING_CEREMONY",new Date().toISOString(),new Date())) setScenes([]);
    } catch {
      setOnboardingPreview(null);
    } finally {
      onboardingPollInFlight.current = false;
    }
  }, [apiBase, centerId, policy, staffPolicyRef]);

  useEffect(() => {
    if (!centerId) return;
    void pollOnboardingPreview();
    const timer = window.setInterval(() => void pollOnboardingPreview(), 750);
    return () => window.clearInterval(timer);
  }, [centerId, pollOnboardingPreview]);

  // Observe Core release while a scene is displayed. Never claim a new event for status.
  useEffect(() => {
    if (staffPolicyRef || !centerId || !presentation) return;
    let disposed = false;
    let inFlight = false;
    const currentId = presentation.id;
    const check = async () => {
      if (inFlight || disposed) return;
      inFlight = true;
      try {
        const activeId = await presentationStatus(centerId, apiBase);
        if (!disposed && shouldReleaseTvScene(currentId, activeId)) {
          setPresentation((value) => value?.id === currentId ? null : value);
        }
      } catch {
        // Unknown status: keep the current scene, never interpret an outage as release.
      } finally {
        inFlight = false;
      }
    };
    const timer = window.setInterval(() => void check(), 1500);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [apiBase, centerId, presentation, staffPolicyRef]);
  // The TV runtime cookie is HttpOnly. Never fall back to the shared center-only relay.
  useEffect(() => {
    const scope=runtimeDisplayId&&runtimeSessionId?`${centerId}:${runtimeDisplayId}:${runtimeSessionId}`:"";
    replayScope.current=scope;
    replayLastRevision.current=0;
    replayLoadedCommand.current="";
    replayBusy.current=false;
    setReplaySceneKey("");
    setReplayedPresentationId("");
    setReplayFrame(null);
    if(!scope||!centerId)return;
    let disposed=false;
    const check=async()=>{
      if(disposed||replayBusy.current)return;
      replayBusy.current=true;
      try{
        const command=await pollPendingReplay(apiBase);
        if(disposed||replayScope.current!==scope||!command||replayLoadedCommand.current===command.id)return;
        if(!activePresentationIdRef.current||!acceptsTvReplayInstruction({
          centerId,displayId:runtimeDisplayId,sessionId:runtimeSessionId,
          revision:replayLastRevision.current,activePresentationId:activePresentationIdRef.current,
        },{...command,activePresentationId:command.presentationId}))return;
        const loaded=await loadReplayProjection(apiBase,command);
        if(disposed||replayScope.current!==scope||activePresentationIdRef.current!==loaded.presentation.id)return;
        // Same presentation, new React key: forces effects/animation to begin at frame zero.
        replayLoadedCommand.current=command.id;
        setReplaySceneKey(command.id);
        setReplayedPresentationId(command.presentationId);
        setPresentation({...loaded.presentation});
        setReplayFrame({command,generation:Date.now()});
      }catch{
        // Unavailable/replaced runtime must never replay or acknowledge a command.
      }finally{replayBusy.current=false;}
    };
    const timer=window.setInterval(()=>void check(),1200);
    void check();
    return()=>{disposed=true;window.clearInterval(timer);};
  },[apiBase,centerId,runtimeDisplayId,runtimeSessionId]);

  // Passive effect runs only AFTER the keyed scene has committed to React.
  // Two paint frames further prevent acknowledging a command only staged in state.
  useEffect(()=>{
    if(!replayFrame||!runtimeDisplayId||!runtimeSessionId||presentation?.id!==replayFrame.command.presentationId)return;
    const scope=`${centerId}:${runtimeDisplayId}:${runtimeSessionId}`;
    const {command,generation}=replayFrame;
    if(replayScope.current!==scope||generation<=0)return;
    let disposed=false,first=0,second=0,retry=0;
    const ack=async()=>{
      if(disposed||replayScope.current!==scope)return;
      try{
        await acknowledgeRenderedReplay(apiBase,command);
        if(disposed||replayScope.current!==scope)return;
        replayLastRevision.current=Math.max(replayLastRevision.current,command.revision);
        setReplayFrame(current=>current?.command.id===command.id?null:current);
      }catch{
        if(!disposed)retry=window.setTimeout(()=>void ack(),1500);
      }
    };
    first=requestAnimationFrame(()=>{second=requestAnimationFrame(()=>void ack());});
    return()=>{disposed=true;cancelAnimationFrame(first);cancelAnimationFrame(second);window.clearTimeout(retry);};
  },[apiBase,centerId,presentation?.id,replayFrame,runtimeDisplayId,runtimeSessionId]);
  const pollPresentation = useCallback(async () => {
    if (staffPolicyRef || !centerId || presentationBusy.current || presentation || onboardingPreview || scenes.length > 0) return;
    presentationBusy.current = true;
    const requestedGeneration = presentationGeneration.current;
    try {
      const claimed = await claimPresentation(centerId, apiBase);
      if (claimed && isCurrentTvPresentationClaim(centerId, requestedGeneration, presentationCenter.current, presentationGeneration.current)) {
        if (eligibleTvEvent(policy, claimed.kind, claimed.claimedAt, new Date()) && (policy.visibleContext.companion || (claimed.kind !== "EGG_HATCH" && claimed.kind !== "COMPANION_RITUAL"))) {
          setPresentation(redactTvPresentationName(policy, claimed));
        } else {
          await completePresentation(centerId, claimed.id, apiBase); // Presentation receipt only; never domain reward.
        }
      }
    } catch {
      // House presence remains usable if the Wish relay is temporarily unavailable.
    } finally {
      if (requestedGeneration === presentationGeneration.current) presentationBusy.current = false;
    }
  }, [apiBase, centerId, onboardingPreview, scenes.length, presentation, policy, staffPolicyRef]);

  // Only a Center transition invalidates a pending claim. Callback changes caused by
  // house scenes/re-renders must not release the in-flight lock and double-claim Core.
  useEffect(() => {
    presentationGeneration.current += 1;
    presentationCenter.current = centerId;
    presentationBusy.current = false;
    return () => {
      presentationGeneration.current += 1;
      presentationBusy.current = false;
    };
  }, [centerId]);

  useEffect(() => {
    if (!centerId) return;
    void pollPresentation();
    const timer = window.setInterval(() => void pollPresentation(), 1000);
    return () => window.clearInterval(timer);
  }, [centerId, pollPresentation]);

  // Staff policies mirror Core events. They never claim or acknowledge the device queue.
  useEffect(() => {
    if (!staffPolicyRef || runtimeDisplayId || !connected || revoked || presentation ||
        scenes.length || onboardingPreview || pendingWish?.kind !== "WISH_REVEAL" ||
        !pendingWish.projection) return;
    const timer = window.setTimeout(() => {
      queueWish(previous => previous.filter(x => x.id !== pendingWish.id));
      if (pendingWish.projection.centerId === centerId && Date.now() - Date.parse(pendingWish.claimedAt) <= 30000 &&
          eligibleTvEvent(policy, "WISH_REVEAL", pendingWish.claimedAt, new Date())) setPresentation(pendingWish);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [staffPolicyRef, runtimeDisplayId, connected, revoked, presentation, scenes.length,
      onboardingPreview, pendingWish, centerId, policy]);
  useEffect(() => {
    if (!staffPolicyRef || presentation?.kind !== "WISH_REVEAL") return;
    const delay = connected && !revoked && presentation.projection.centerId === centerId
      ? wishRevealSceneMs(presentation.projection) : 0;
    const timer = window.setTimeout(() => setPresentation(null), delay);
    return () => window.clearTimeout(timer);
  }, [staffPolicyRef, presentation, connected, revoked, centerId]);
  const scene = scenes[0] ?? null;
  const sceneActor = scene ? inside.find((actor) => actor.pinoriaSelfId === scene.pinoriaSelfId) ?? null : null;
  const sceneHasMatchingSource = Boolean(scene && sceneActor && actorHasSource(sceneActor, scene.sourceType, scene.sourceId));
  const sceneIsCurrent = !scene || (scene.kind === "departure" && sceneActor && !sceneHasMatchingSource ? false : housePresenceSceneIsCurrent(scene.kind, Boolean(sceneActor), sceneHasMatchingSource));
  const departureDisplay=activeDepartureDisplay(scene?.departureDisplay,scene,{centerId,policyRef:departureScope,connected:connected&&!revoked&&fixedCenterId===centerId,current:sceneIsCurrent,now:Date.now()});
  const sceneExperience=sceneHasMatchingSource?sceneActor?.experience??null:runtimeIdentity?null:departureDisplay?.experience??null;
  const arrivalCompanion = scene?.actorType === "LEARNER" && policy.visibleContext.companion && scene?.kind === "arrival" && sceneHasMatchingSource ? sceneActor?.experience?.companion ?? null : null;
  // Departure context only comes from the matching canonical presence source and policy.
  const departurePath = policy.visibleContext.path && scene?.kind === "departure" && (sceneHasMatchingSource||departureDisplay) && scene.actorType === "LEARNER" ? sceneExperience?.path ?? null : null;
  const departureCompanion = policy.visibleContext.companion && scene?.kind === "departure" && (sceneHasMatchingSource||departureDisplay) && scene.actorType === "LEARNER" ? sceneExperience?.companion ?? null : null;
  const sceneCompanion = arrivalCompanion ?? departureCompanion;
  const arrivalCompanionAsset = sceneCompanion ? pinoriaAssetUrl(sceneCompanion.species.assetKey) : null;
  const arrivalCompanionIdentity = arrivalCompanionAsset && scene ? `${scene.id}:${scene.pinoriaSelfId}:${scene.sourceType}:${scene.sourceId}:${sceneCompanion?.id}:${arrivalCompanionAsset}` : null;
  const [failedArrivalCompanionIdentity, setFailedArrivalCompanionIdentity] = useState<string | null>(null);
  const visibleArrivalCompanionAsset = arrivalCompanionIdentity !== failedArrivalCompanionIdentity ? arrivalCompanionAsset : null;

  const canonicalTvSurface=typeof window!=="undefined"&&!runtimeIdentity&&fixedCenterId===centerId&&canReadTvAvatar(centerId,staffPolicyRef,window.location.host);
  const centerGiftSurface=canonicalTvSurface&&!admittedGiftMount;
  // PAP-2041: only a current learner arrival on a logical Staff TV; never a physical player or ward session.
  const dressingVisit = staffPolicyRef && connected && !revoked && sceneIsCurrent &&
    scene?.kind === "arrival" && scene.actorType === "LEARNER" && scene.sourceType === "STUDENT_VISIT" &&
    (scene.phase === "performance" || scene.phase === "dressing") &&
    eligibleTvEvent(policy,"ARRIVAL",scene.occurredAt,new Date()) ? scene.sourceId : null;
  const dressingKey = dressingVisit ? centerId + ":" + staffPolicyRef + ":" + scene?.id + ":" + dressingVisit : null;
  const [dressing,setDressing]=useState<{key:string;items:DressingItem[]}|null>(null);
  const dressingReady=useRef<{key:string;items:DressingItem[]}|null>(null);
  const dressingSelfId = scene?.pinoriaSelfId ?? "";
  const dressingName = scene?.name ?? "";
  useEffect(()=>{
    dressingReady.current=null;
    setDressing(null);
    if(!dressingKey||!dressingVisit||!staffPolicyRef)return;
    const scope={centerId,policyRef:staffPolicyRef,visitId:dressingVisit};
    const url=dressingReadUrl(scope);
    if(!url)return;
    const controller=new AbortController();
    void (async()=>{
      const fetchStart = Date.now();
      try{
        const response=await fetch(url,{cache:"no-store",credentials:"same-origin",signal:controller.signal});
        if(controller.signal.aborted)return;
        if(!response.ok){
          recordTvTimeline({type:"GIFT_FETCH",visitRef:shortRef(dressingVisit),httpStatus:response.status,durationMs:Date.now()-fetchStart,reason:"http_error"});
          return;
        }
        const items=parseDressingProjection(await response.json(),scope);
        if(controller.signal.aborted)return;
        if(items===null){
          recordTvTimeline({type:"GIFT_FETCH",visitRef:shortRef(dressingVisit),httpStatus:response.status,durationMs:Date.now()-fetchStart,reason:"parse_null"});
          return;
        }
        const result={key:dressingKey,items};
        dressingReady.current=result;setDressing(result);
        // PAP-3170: predecode and freeze 1-call Gift offers onto the head arrival
        // scene so Welcome -> Gift (15s) works across devices without waiting on
        // the 7-roundtrip live gift port or same-browser BroadcastChannel.
        if(items.length&&dressingSelfId){
          const images=items.map(({image})=>{
            const img=new Image();
            img.src="data:"+image.mimeType+";base64,"+image.bytesBase64;
            return img;
          });
          const settled=await Promise.allSettled(images.map(img=>img.decode()));
          if(controller.signal.aborted)return;
          const decodeOk=settled.every(r=>r.status==="fulfilled");
          recordTvTimeline({
            type:"GIFT_FETCH",
            visitRef:shortRef(dressingVisit),
            httpStatus:response.status,
            itemCount:items.length,
            decodeOk,
            durationMs:Date.now()-fetchStart,
            reason:decodeOk?"frozen":"decode_failed",
          });
          if(decodeOk){
            setScenes(queue=>freezeGiftOnArrivalScene(queue,{
              visitId:dressingVisit,
              selfId:dressingSelfId,
              name:dressingName,
              offers:items,
            }));
          }
        }else{
          recordTvTimeline({type:"GIFT_FETCH",visitRef:shortRef(dressingVisit),httpStatus:response.status,itemCount:items.length,durationMs:Date.now()-fetchStart,reason:"empty"});
        }
      }catch(error){
        if(!controller.signal.aborted){
          recordTvTimeline({type:"GIFT_FETCH",visitRef:shortRef(dressingVisit),durationMs:Date.now()-fetchStart,reason:error instanceof Error?error.message.slice(0,40):"fetch_error"});
        }
      }
    })();
    return()=>{controller.abort();dressingReady.current=null;};
  },[centerId,staffPolicyRef,dressingVisit,dressingKey,dressingSelfId,dressingName]);



  useLayoutEffect(() => {
    if (!scene || scene.kind !== "departure") { setDepartureOrigin(null); return; }
    if (scene.phase !== "transition") return;
    if (!sceneHasMatchingSource) { setDepartureOrigin(null); return; }
    const stage = stageRef.current;
    const target = Array.from(stage?.querySelectorAll<HTMLElement>("[data-ambient-runtime-character]") ?? [])
      .find((element) => element.dataset.ambientRuntimeSelf === scene.pinoriaSelfId);
    if (!stage || !target) { setDepartureOrigin(null); return; }
    const bounds = stage.getBoundingClientRect(), actor = target.getBoundingClientRect();
    if (!bounds.width || !bounds.height || !actor.width || !actor.height) { setDepartureOrigin(null); return; }
    setDepartureOrigin({
      left: `${((actor.left + actor.width / 2 - bounds.left) / bounds.width) * 100}%`,
      top: `${((actor.top + actor.height / 2 - bounds.top) / bounds.height) * 100}%`,
      width: `${actor.width * 1920 / bounds.width}px`, height: `${actor.height * 1080 / bounds.height}px`,
    });
  }, [scene, sceneHasMatchingSource]);
  useLayoutEffect(() => {
    if (!scene || scene.kind !== "arrival" || scene.phase !== "handoff") {
      setArrivalHandoffTarget(null);
      return;
    }
    const stage = stageRef.current;
    if (!stage) return;
    const target = Array.from(stage.querySelectorAll<HTMLElement>("[data-ambient-runtime-character]"))
      .find((element) => element.dataset.ambientRuntimeSelf === scene.pinoriaSelfId);
    if (!target) {
      setScenes((queue) => queue[0]?.id === scene.id ? queue.slice(1) : queue);
      return;
    }
    const stageRect = stage.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    if (!stageRect.width || !stageRect.height || !targetRect.width || !targetRect.height) return;
    setArrivalHandoffTarget({
      left: `${((targetRect.left + targetRect.width / 2 - stageRect.left) / stageRect.width) * 100}%`,
      top: `${((targetRect.top + targetRect.height / 2 - stageRect.top) / stageRect.height) * 100}%`,
      width: `${targetRect.width * 1920 / stageRect.width}px`,
      height: `${targetRect.height * 1080 / stageRect.height}px`,
    });
  }, [scene]);
  useEffect(() => {
    if (!presentation || !centerId || staffPolicyRef) return;
    const presentationId = presentation.id;
    let cancelled = false;
    let timer = 0;

    const finish = async () => {
      if (cancelled) return;
      try {
        await completePresentation(centerId, presentationId, apiBase);
        if (!cancelled) {
          setPresentation((current) => current?.id === presentationId ? null : current);
        }
      } catch {
        if (cancelled) return;
        // An operator can close the singleton while the TV completion is in flight.
        // Before retrying a stale complete, inspect Core state without re-claiming.
        try {
          const released = await completionAlreadyReleased(centerId, presentationId, apiBase);
          if (cancelled) return;
          if (released) {
            setPresentation((current) => current?.id === presentationId ? null : current);
            return;
          }
        } catch {
          // Core status unavailable: preserve the scene and retry safely.
        }
        if (!cancelled) timer = window.setTimeout(() => void finish(), 1500);
      }
    };

    const duration = presentation.kind === "WISH_REVEAL"
      ? wishRevealSceneMs(presentation.projection)
      : presentation.kind === "EGG_HATCH"
        ? EGG_HATCH_SCENE_MS
        : presentation.kind === "ONBOARDING_CEREMONY"
          ? ONBOARDING_CEREMONY_SCENE_MS
          : COMPANION_RITUAL_SCENE_MS;
    timer = window.setTimeout(() => void finish(), duration);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [apiBase, centerId, presentation, staffPolicyRef]);

  function saveCenter() {
    const value = draft.trim();
    if (!value) return;
    localStorage.setItem(CENTER_STORAGE, value);
    houseGeneration.current += 1;
    presentationGeneration.current += 1;
    presentationCenter.current = value;
    housePollInFlight.current = false;
    cursor.current = 0;
    presentedSequence.current = 0;
    wasConnected.current = false;
    houseSnapshotRefreshedAt.current = 0;
    setInside([]);
    setScenes([]);
    setPresentation(null);
    queueWish([]);
    setOnboardingPreview(null);
    setPolicy(defaultSharedTvPolicy());
    setCenterId(value);
  }

  // PAP-2936: keep the existing host, pilot Center and staff policy guard in useTvPresenceAvatar.
  const displayReader=runtimeIdentity&&runtimeSessionId&&runtimeDisplayId?runtimeIdentity:undefined;
  const avatarPolicy=displayReader?"tvp2-house-ambient-"+centerId:staffPolicyRef;
  const tvAvatar=useTvPresenceAvatar(centerId,avatarPolicy,inside,connected&&!revoked&&fixedCenterId===centerId&&(!runtimeIdentity||!!displayReader),2,displayReader);
  const ambientAvatarFrame=(selfId:string)=>{const actor=inside.find(a=>a.pinoriaSelfId===selfId);const source=actor?.sources.find(s=>s.actorType===actor.actorType)??actor?.sources[0];return source?tvAvatar.frame({selfId,sourceType:source.sourceType,sourceId:source.sourceId}):undefined;};
  const ambientActors = useMemo(() => inside.map((actor) => ({ id: actor.pinoriaSelfId, actorType: actor.actorType, name: displayNameForSharedTv(policy,actor.displayName), config: actor.character, wardRender: actor.wardRender, experience: actor.experience })), [inside,policy]);
  const wardLearner = useMemo(() => { const newest = [...inside].reverse(); return newest.find((actor) => actor.wardSession?.status === "OPEN") ?? newest.find((actor) => actor.wardSession) ?? null; }, [inside]);
  // Live presence and the current cursor own actor lifecycle.
  const stageGiftMount=useCenterGiftTv(centerId,staffPolicyRef,inside,scene,!admittedGiftMount&&connected&&!revoked&&!runtimeIdentity&&fixedCenterId===centerId);
  const nativeGiftReview=stageGiftMount??admittedGiftMount;
  const giftConfigured=!!nativeGiftReview&&!runtimeIdentity&&fixedCenterId===centerId&&nativeGiftMountScope(nativeGiftReview.admission,centerId,staffPolicyRef);
  const rawGiftView=useNativeAsyncTvReview(nativeGiftReview,giftConfigured&&!revoked);
  const scopedGiftView=giftConfigured&&nativeGiftReview?selectNativeGiftTvView(nativeGiftReview.admission,rawGiftView,{centerId,policyRef:staffPolicyRef,connected:connected&&!revoked,cursor:cursor.current,inside,scene}):null;
  const giftView=nativeGiftReview&&"readLive" in nativeGiftReview?liveGiftTvScene(scopedGiftView,scene):scopedGiftView;
  const giftScene=!!nativeGiftReview&&giftConfigured&&isPinnedGiftScene(nativeGiftReview.admission,scene);
  const giftArrival=giftScene&&scene?.kind==="arrival";
  // Predecode without exposing choices before Welcome finishes. Bound the
  // cache to this exact authorized projection, including its media bytes.
  const offers=scopedGiftView?.phase==="CHOICE"?scopedGiftView.offers:null;
  const offerScope=offers&&scopedGiftView?JSON.stringify([centerId,staffPolicyRef,scopedGiftView.visitId,scopedGiftView.selfId]):"";
  const [decoded,setDecoded]=useState<{scope:string;items:readonly DressingItem[]}|null>(null);
  const [failedOfferScope,setFailedOfferScope]=useState("");
  const mediaReady=!!offers?.length&&decoded?.scope===offerScope&&decoded.items.length===offers.length&&
    offers.every((item,index)=>item.itemId===decoded.items[index].itemId&&item.image.mimeType===decoded.items[index].image.mimeType&&
      item.image.bytesBase64===decoded.items[index].image.bytesBase64);
  const mediaFailed=!!offerScope&&failedOfferScope===offerScope;
  useEffect(()=>{
    if(!offers?.length||mediaReady||mediaFailed)return;
    let active=true;
    const images=offers.map(({image})=>{
      const img=new Image();
      img.src="data:"+image.mimeType+";base64,"+image.bytesBase64;
      return img;
    });
    void Promise.allSettled(images.map(img=>img.decode())).then((results)=>{
      if(!active)return;
      if(results.every(result=>result.status==="fulfilled")){
        setFailedOfferScope("");
        setDecoded({scope:offerScope,items:offers});
      }else{
        // Fail fast instead of stalling Welcome for LIVE_GIFT_GRACE_MS (10s).
        setFailedOfferScope(offerScope);
      }
    });
    return ()=>{active=false;};
  },[offers,offerScope,mediaReady,mediaFailed]);
  useEffect(()=>{
    if(!mediaReady||!offers?.length||!giftArrival||scopedGiftView?.phase!=="CHOICE"||scene?.frozenGift)return;
    setScenes(queue=>freezeGiftOnArrivalScene(queue,{
      visitId:scopedGiftView.visitId,
      selfId:scopedGiftView.selfId,
      name:scopedGiftView.name,
      offers,
    }));
  },[mediaReady,offers,giftArrival,scopedGiftView,scene?.frozenGift]);
  const frozenGift=scene?.kind==="arrival"&&scene.phase==="dressing"&&sceneIsCurrent&&connected&&!revoked&&!presentation&&!onboardingPreview?scene.frozenGift??null:null;
  const giftDressing=frozenGift??((!centerGiftSurface||mediaReady)&&giftView?.phase==="CHOICE"&&!presentation&&!onboardingPreview&&(!scene||giftArrival&&(!centerGiftSurface||scene.phase==="dressing"))?giftView:null);
  const giftAmbient=giftView?.phase==="AMBIENT"?giftView:null;
  // PAP-1440 / PAP-1443: Welcome-first interstitial ad controller.
  // Core enforces TV_ADS_PILOT_CENTERS + pinoria.tv.ads.receipt; fails closed when disabled/offline.
  const [adMedia,setAdMedia]=useState<{src:string;mime:AdMediaMime}|null>(null);
  const [adPageVisible,setAdPageVisible]=useState(()=>typeof document==="undefined"?true:document.visibilityState==="visible");
  const adControllerRef=useRef<IsolatedHouseAds|null>(null);
  const adPolicyRef=centerId&&(staffPolicyRef==="tvp2-house-ambient-"+centerId||(!staffPolicyRef&&!!runtimeIdentity))?"tvp2-house-ambient-"+centerId:"";
  const adScene:"house"|"welcome"|"gift"|"farewell"|"unknown"=
    scene?.kind==="arrival"?"welcome"
      :scene?.kind==="departure"?"farewell"
        :(giftDressing||presentation||onboardingPreview||(wardLearner?.wardSession&&eligibleTvEvent(policy,"QUICK_CHOICE",new Date().toISOString(),new Date())))?"gift"
          :"house";
  const adCanRun=Boolean(centerId&&adPolicyRef&&connected&&!revoked);
  useEffect(()=>{
    if(typeof document==="undefined")return;
    const sync=()=>setAdPageVisible(document.visibilityState==="visible");
    document.addEventListener("visibilitychange",sync);
    return()=>document.removeEventListener("visibilitychange",sync);
  },[]);
  useEffect(()=>{
    setAdMedia(null);
    if(!centerId||!adPolicyRef)return;
    const api=houseAdsApi(centerId,adPolicyRef);
    const controller=new IsolatedHouseAds({
      next:api.next,
      start:api.start,
      finish:api.finish,
      decode:async(src:string,mime:AdMediaMime="image/png")=>{
        if(mime==="video/mp4")return;
        const img=new Image();
        img.src=src;
        await img.decode();
      },
      show:(src:string,mime:AdMediaMime="image/png")=>setAdMedia({src,mime}),
      hide:()=>setAdMedia(null),
      now:()=>Date.now(),
      id:()=>crypto.randomUUID(),
      later:(ms:number,cb:()=>void)=>{
        const timer=window.setTimeout(cb,ms);
        return()=>window.clearTimeout(timer);
      },
    });
    adControllerRef.current=controller;
    void controller.poll();
    const pollTimer=window.setInterval(()=>void controller.poll(),15000);
    return()=>{
      window.clearInterval(pollTimer);
      controller.stop();
      if(adControllerRef.current===controller)adControllerRef.current=null;
    };
  },[centerId,adPolicyRef]);
  useLayoutEffect(()=>{
    adControllerRef.current?.updateBoundary({
      scene:adScene,
      online:connected&&!revoked,
      visible:adPageVisible,
      enabled:adCanRun,
    });
  },[adScene,connected,revoked,adPageVisible,adCanRun]);
  const houseLooks=tvAvatar.enabled&&connected&&!revoked?ambientActors.flatMap(({id})=>{
    const frame=ambientAvatarFrame(id);
    return frame&&giftAmbient?.selfId!==id?[{id,frame}]:[];
  }):[];
  // Commit only frames still authorized for a live actor. A checkout event may copy one
  // exact entry into its short-lived display scene before the next House snapshot removes it.
  useLayoutEffect(()=>{
    const live=new Map<string,LiveDepartureFrame>();
    if(tvAvatar.enabled&&connected&&!revoked&&departureScope){
      const stage=stageRef.current;
      const bounds=stage?.getBoundingClientRect();
      const elements=Array.from(stage?.querySelectorAll<HTMLElement>("[data-ambient-runtime-character]")??[]);
      for(const actor of inside){
        const source=actor.sources.find(s=>s.actorType===actor.actorType)??actor.sources[0];
        if(!source)continue;
        const frame=tvAvatar.frame({selfId:actor.pinoriaSelfId,sourceType:source.sourceType,sourceId:source.sourceId});
        const target=elements.find(element=>element.dataset.ambientRuntimeSelf===actor.pinoriaSelfId);
        if(!frame||target?.dataset.suppressed==="true"||!target?.querySelector('[data-character-state="canonical-self"]'))continue;
        const rect=target.getBoundingClientRect();
        const origin=bounds?.width&&bounds.height&&rect.width&&rect.height?{left:((rect.left+rect.width/2-bounds.left)/bounds.width*100)+"%",top:((rect.top+rect.height/2-bounds.top)/bounds.height*100)+"%",width:rect.width*1920/bounds.width+"px",height:rect.height*1080/bounds.height+"px"}:null;
        live.set(departureFrameKey(actor.pinoriaSelfId,source.sourceType,source.sourceId),{centerId,policyRef:departureScope,selfId:actor.pinoriaSelfId,actorType:source.actorType,sourceType:source.sourceType,sourceId:source.sourceId,frame,experience:actor.experience,origin});
      }
    }
    liveDepartureFrames.current=live;
  },[tvAvatar,connected,revoked,departureScope,centerId,inside]);
  const liveSceneFrame=scene&&sceneHasMatchingSource?tvAvatar.frame({selfId:scene.pinoriaSelfId,sourceType:scene.sourceType,sourceId:scene.sourceId}):undefined;
  const sceneAvatarFrame=sceneFrame(liveSceneFrame,departureDisplay);
  // Give the display its own bounded preload window. Never restart a running
  // Welcome when a frame refreshes or disappears.
  const welcomeKey=receptionWelcomeKey(tvAvatar.enabled&&!!displayReader&&!giftArrival&&!presentation&&sceneIsCurrent,
    runtimeSessionId,scene);
  const [startedWelcome,setStartedWelcome]=useState("");
  const frameReady=!!sceneAvatarFrame;
  useEffect(()=>{
    if(!welcomeKey||startedWelcome===welcomeKey)return;
    if(frameReady){setStartedWelcome(welcomeKey);return;}
    const timer=window.setTimeout(()=>setStartedWelcome(welcomeKey),2000);
    return ()=>window.clearTimeout(timer);
  },[welcomeKey,startedWelcome,frameReady]);
  const waitForReception=!!welcomeKey&&startedWelcome!==welcomeKey;
  const waitForCanonicalArrival=waitForReception||waitForWelcomeFrame(canonicalTvSurface,scene?.kind==="arrival",scene?.phase,frameReady);
  const liveArrival=centerGiftSurface&&!!dressingKey;
  const readiness:OfferReadiness=scene?.frozenGift?"ready":(!giftArrival||!scopedGiftView)?"pending":
    scopedGiftView.phase==="AMBIENT"?"resolved":scopedGiftView.phase==="HELLO"||!scopedGiftView.offers.length||mediaFailed?"empty":mediaReady?"ready":"pending";
  const latest=useRef<{key:string|null;state:OfferReadiness;singleLiveVisit:boolean}>({key:null,state:"pending",singleLiveVisit:false});
  const singleLiveVisit=!!giftArrival && liveArrival && scenes.length===1;
  useLayoutEffect(()=>{latest.current={key:dressingKey,state:readiness,singleLiveVisit};},[dressingKey,readiness,singleLiveVisit]);
  useEffect(() => {
    if (!scene || presentation) return;
    if (!sceneIsCurrent) {
      setScenes((queue) => queue[0]?.id === scene.id ? queue.slice(1) : queue);
      return;
    }
    if(waitForReception)return;
    // Pending avatar cannot start animation or consume its performance window.
    // Bounded fail-closed timeout: skip only visual welcome; never block attendance.
    if(waitForCanonicalArrival){
      const timer=window.setTimeout(()=>{
        recordTvTimeline({type:"SCENE_WAIT_TIMEOUT",seq:scene.id,kind:scene.kind,visitRef:shortRef(scene.sourceId),durationMs:12000,reason:"avatar_frame_timeout"});
        setScenes(queue=>queue[0]?.id===scene.id?queue.slice(1):queue);
      },12000);
      return ()=>window.clearTimeout(timer);
    }
    // Never resume a stale dressing projection after connection/Visit loss.
    if (scene.phase === "dressing" && !dressingKey) {
      setScenes((queue) => queue[0]?.id === scene.id
        ? [{ ...queue[0], phase: "handoff" }, ...queue.slice(1)]
        : queue);
      return;
    }
    const duration = scene.kind === "arrival"
      ? scene.phase === "performance" ? ARRIVAL_PERFORMANCE_MS : scene.phase === "dressing" ? DRESSING_MS : ARRIVAL_HANDOFF_MS
      : scene.phase === "transition" ? DEPARTURE_TRANSITION_MS : DEPARTURE_PERFORMANCE_MS;
    // Keep the existing scene mounted through a bounded read delay. A
    // projection refresh must never reset the Welcome performance timer.
    let timer:number;
    const finishWelcome=(started:number)=>{
      const now=latest.current;
      if(now.key!==dressingKey)return;
      const phase=welcomeExit(now.state,performance.now()-started,now.singleLiveVisit);
      if(phase==="wait"){
        timer=window.setTimeout(()=>finishWelcome(started),100);
        return;
      }
      setScenes(queue=>queue[0]?.id===scene.id?[{...queue[0],phase},...queue.slice(1)]:queue);
    };
    timer = window.setTimeout(() => {
      if (scene.kind === "arrival" && scene.phase === "performance") {
        if(liveArrival){finishWelcome(performance.now());return;}
        setScenes((queue) => queue[0]?.id === scene.id
          ? [{ ...queue[0], phase: dressingKey && dressingReady.current?.key === dressingKey ? "dressing" : "handoff" }, ...queue.slice(1)]
          : queue);
        return;
      }
      if (scene.kind === "arrival" && scene.phase === "dressing") {
        setScenes(queue=>finishGiftScene(queue,scene.id,liveArrival));
        return;
      }
      if (scene.kind === "departure" && scene.phase === "transition") {
        setScenes((queue) => queue[0]?.id === scene.id
          ? [{ ...queue[0], phase: "performance" }, ...queue.slice(1)]
          : queue);
        return;
      }
      if (scene.kind === "departure") {
        setInside((current) => current.filter((actor) => actor.pinoriaSelfId !== scene.pinoriaSelfId
          || !actorHasSource(actor, scene.sourceType, scene.sourceId)));
      }
      setScenes((queue) => queue[0]?.id === scene.id ? queue.slice(1) : queue);
    }, duration);
    return () => window.clearTimeout(timer);
  }, [presentation, scene, sceneIsCurrent, dressingKey, waitForCanonicalArrival, waitForReception, liveArrival]);
  const sceneTrackKey = scene ? `${scene.id}:${scene.kind}:${scene.phase}:${scene.sourceId}` : "";
  const sceneTrackOccurredAt = scene?.occurredAt ?? "";
  useEffect(() => {
    if (!sceneTrackKey) return;
    const [seq, kind, phase, sourceId] = sceneTrackKey.split(":");
    const startMs = Date.now();
    const occurredMs = Date.parse(sceneTrackOccurredAt);
    const lagMs = Number.isFinite(occurredMs) ? Math.max(0, startMs - occurredMs) : undefined;
    recordTvTimeline({ type: "SCENE_START", seq, kind, phase, visitRef: shortRef(sourceId), ...(lagMs !== undefined ? { lagMs } : {}) }, startMs);
    return () => {
      const endMs = Date.now();
      recordTvTimeline({ type: "SCENE_END", seq, kind, phase, visitRef: shortRef(sourceId), durationMs: Math.max(0, endMs - startMs), reason: "phase_exit" }, endMs);
    };
  }, [sceneTrackKey, sceneTrackOccurredAt]);
  const arrivalActorKey = [...new Set([...scenes.filter((queued) => queued.kind === "arrival"&&!(giftAmbient&&nativeGiftReview&&isPinnedGiftScene(nativeGiftReview.admission,queued))).map((queued) => queued.pinoriaSelfId),...(giftDressing?[giftDressing.selfId]:[])])].sort().join("|");
  const arrivalActorIds = useMemo(() => arrivalActorKey ? arrivalActorKey.split("|") : [], [arrivalActorKey]);
  if (revoked) return <main className={styles.setup} role="alert">TV unavailable</main>;
  if (!centerId) {
    return <main className={styles.setup}>
      <div>
        <span>PINORIA · HOUSE TV</span>
        <h1>Kết nối màn hình</h1>
        <p>Nhập Center ID một lần cho TV.</p>
        <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Center ID" />
        <button onClick={saveCenter}>Kết nối</button>
      </div>
    </main>;
  }

  const visualScene = connected && sceneIsCurrent && !waitForCanonicalArrival && !(giftArrival&&(giftAmbient||giftDressing)) && !onboardingPreview && scene && eligibleTvEvent(policy,scene.kind==="arrival"?"ARRIVAL":"DEPARTURE",scene.occurredAt,new Date()) && (scene.phase === "performance" || (scene.kind === "arrival" && scene.phase === "handoff")) ? scene : null;
  const departingId = scene?.kind === "departure" && scene.phase === "transition"
    && inside.some((actor) => actor.pinoriaSelfId === scene.pinoriaSelfId && actorHasSource(actor, scene.sourceType, scene.sourceId))
    ? scene.pinoriaSelfId
    : null;
  const isArrivalHandoff = visualScene?.kind === "arrival" && visualScene.phase === "handoff";
  const resolvedDepartureOrigin=departureOrigin??departureDisplay?.origin;
  const departureStyle = visualScene?.kind === "departure" && resolvedDepartureOrigin ? ({
    "--departure-from-left": resolvedDepartureOrigin.left, "--departure-from-top": resolvedDepartureOrigin.top,
    "--departure-from-width": resolvedDepartureOrigin.width, "--departure-from-height": resolvedDepartureOrigin.height,
  } as CSSProperties) : undefined;
  const handoffStyle = isArrivalHandoff && arrivalHandoffTarget ? ({
    "--arrival-target-left": arrivalHandoffTarget.left,
    "--arrival-target-top": arrivalHandoffTarget.top,
    "--arrival-target-width": arrivalHandoffTarget.width,
    "--arrival-target-height": arrivalHandoffTarget.height,
  } as CSSProperties) : undefined;
  const visiblePresentation = presentation && (!staffPolicyRef || (connected && !revoked && presentation.kind === "WISH_REVEAL" && presentation.projection.centerId === centerId)) && eligibleTvEvent(policy,presentation.kind,presentation.claimedAt,new Date()) ? presentation : null;
  const visibleDressing = !centerGiftSurface && !giftArrival && scene?.phase === "dressing" && dressingKey && dressing?.key === dressingKey ? dressing : null;
  const active = Boolean(visualScene || visiblePresentation || onboardingPreview || visibleDressing || giftDressing);
  const arrivalActive = visualScene?.kind === "arrival";
  const arrivalAvatarFrame=visualScene?sceneAvatarFrame:undefined;
  const sceneEquipment=sceneEquipmentLayers(arrivalAvatarFrame);
  // The current scene and current policy, not the older event queue, determine audience context.
  const sceneContext=visualScene?projectTvSceneContext(visualScene,sceneExperience,policy.visibleContext):null;
  return <div className={styles.screen}><main ref={stageRef} onErrorCapture={(event) => { if (event.target instanceof HTMLImageElement || event.target instanceof HTMLVideoElement) setAssetEvidence(previous => recordAssetFailure(previous, "renderer-media")); }} data-tv-asset-evidence={observedAssetStatus} data-tv-build-manifest-provenance={manifestDigest ? "VALID" : "UNKNOWN"} data-tv-connection-state={connected ? "online" : "offline"} className={`${styles.stage} ${active ? styles.active : ""} ${arrivalActive ? styles.arrivalActive : ""}`}>
    <div className={styles.sky} />
    <div className={styles.orbOne} />
    <div className={styles.orbTwo} />
    <div className={styles.houseCanvas}><AmbientHouseRuntime actors={ambientActors} gpuLooks={houseLooks} gpuScope={JSON.stringify([centerId,departureScope,avatarPolicy])} areas={configuredAreas} motionGraph={spatialGraph} emergencePins={spatial.active?.configuration.emergencePins} departingId={departingId} suppressedIds={arrivalActorIds} frozenIds={arrivalActorIds} publishedDialogue={publishedDialogue} showText={false} renderCharacter={giftAmbient||canonicalTvSurface||tvAvatar.enabled?(actor,className)=>{if(giftAmbient&&actor.id===giftAmbient.selfId)return <StudentHouseProjectedWearingSprite wearing={giftAmbient.wearing} layers={giftAmbient.layers} className={className} houseSquare/>;const frame=ambientAvatarFrame(actor.id);return frame?<TvPresenceAvatarSprite frame={frame} className={className} houseSquare/>:canonicalTvSurface?null:<LayeredCharacter className={className} config={actor.config??{}} wardRender={actor.wardRender} effectKey={actor.effectKey} effectSurface="HOUSE_MINI"/>;}:undefined} /></div>

    {visualScene ? <section
      key={visualScene.id}
      data-arrival-scene={visualScene.kind === "arrival" ? "true" : undefined}
      data-departure-scene={visualScene.kind === "departure" ? "true" : undefined}
      data-arrival-phase={visualScene.kind === "arrival" ? visualScene.phase : undefined}
      data-arrival-self={visualScene.kind === "arrival" ? visualScene.pinoriaSelfId : undefined}
      data-arrival-source-type={visualScene.kind === "arrival" ? visualScene.sourceType : undefined}
      data-arrival-source-id={visualScene.kind === "arrival" ? visualScene.sourceId : undefined}
      data-presence-actor-type={visualScene.actorType}
      data-departure-path={visualScene.kind === "departure" ? departurePath?.code : undefined}
      data-departure-companion={visualScene.kind === "departure" && departureCompanion ? "canonical" : undefined}
      className={`${styles.scene} ${visualScene.kind === "arrival" ? styles.arrivalScene : styles.departure} ${isArrivalHandoff ? styles.arrivalHandoff : ""}`}
      style={visualScene.kind === "departure" ? departureStyle : handoffStyle}
    >
      {visualScene.kind === "arrival" ? <div className={styles.arrivalBackdrop} aria-hidden="true"><div className={styles.arrivalHouseLayers}><span style={{ backgroundImage: `url("${HOUSE_ASSETS.back}")` }} /><span style={{ backgroundImage: `url("${HOUSE_ASSETS.mid}")` }} /><span style={{ backgroundImage: `url("${HOUSE_ASSETS.front}")` }} /></div></div> : null}
      {visualScene.kind==="departure"?<div className={styles.departureBackdrop} aria-hidden="true"/>:null}
      <TvSparkles/>
      {sceneContext?<div className={styles.copy} data-tv-scene-context={visualScene.kind}>
        <div className={styles.kicker}>✦ PINORIA · {visualScene.kind==="arrival"?"CHÀO ĐÓN":"TẠM BIỆT"}</div>
        <h1>{sceneContext.salutation}{sceneContext.name && <strong data-long={sceneContext.name.length>18?"true":undefined}>{sceneContext.name}!</strong>}</h1>
        {sceneContext.message && <p>{sceneContext.message}</p>}
        {sceneContext.details.length?<div className={styles.sceneDetails}>{sceneContext.details.map(detail=><div key={detail.label}><span>{detail.label}</span><strong>{detail.value}</strong></div>)}</div>:null}
      </div>:null}

      {visualScene.kind === "arrival" ? <><div className={styles.heroLight} /><div className={styles.footShadow} /><div className={styles.contactShadow} /><div className={styles.radiance} /></> : null}
      {!centerGiftSurface&&giftArrival&&giftView?.phase==="HELLO"?<StudentHouseProjectedWearingSprite wearing={giftView.wearing} layers={giftView.layers} className={styles.character}/>:arrivalAvatarFrame?<TvPresenceAvatarSprite frame={arrivalAvatarFrame} className={styles.character}/>:canonicalTvSurface?null:<LayeredCharacter className={styles.character} config={canonicalTvSurface?{}:visualScene.kind === "arrival" && sceneHasMatchingSource && sceneActor?.character ? sceneActor.character : visualScene.config} wardRender={canonicalTvSurface?null:visualScene.kind === "arrival" && sceneHasMatchingSource ? sceneActor?.wardRender ?? undefined : undefined} />}
      {sceneEquipment.length>0&&!isArrivalHandoff?<div className={styles.equipmentRail} aria-label="Thần khí và phụ kiện đang trang bị">{sceneEquipment.map(layer=><div key={layer.slot}><img src={layer.src} alt="" data-scene-equipment-slot={layer.slot}/></div>)}</div>:null}
      {visibleArrivalCompanionAsset ? <><div className={styles.moriShadow} /><img className={styles.mori} src={visibleArrivalCompanionAsset} onError={() => { setFailedArrivalCompanionIdentity(arrivalCompanionIdentity);setAssetEvidence(previous=>recordAssetFailure(previous,"arrival-companion")); }} alt="" /></> : null}
    </section> : null}
    {giftDressing?<DressingAvatarScene key={giftDressing.visitId} name={giftDressing.name} items={giftDressing.offers}/>:null}
    {visibleDressing && scene ? <DressingAvatarScene key={visibleDressing.key} name={scene.name} items={visibleDressing.items} /> : null}
    {visiblePresentation?.kind === "WISH_REVEAL" ? <WishRevealScene key={replaySceneKey && replayedPresentationId === visiblePresentation.id ? replaySceneKey : visiblePresentation.id} reveal={visiblePresentation.projection} /> : null}
    {visiblePresentation?.kind === "EGG_HATCH" ? <EggHatchScene key={replaySceneKey && replayedPresentationId === visiblePresentation.id ? replaySceneKey : visiblePresentation.id} hatch={visiblePresentation.projection} /> : null}
    {visiblePresentation?.kind === "COMPANION_RITUAL" ? <CompanionRitualScene key={replaySceneKey && replayedPresentationId === visiblePresentation.id ? replaySceneKey : visiblePresentation.id} ritual={visiblePresentation.projection} /> : null}
    {visiblePresentation?.kind === "ONBOARDING_CEREMONY" ? <OnboardingCeremonyScene key={replaySceneKey && replayedPresentationId === visiblePresentation.id ? replaySceneKey : visiblePresentation.id} ceremony={visiblePresentation.projection} /> : null}
    {!presentation && onboardingPreview ? <OnboardingPreviewScene preview={onboardingPreview} /> : null}
    {!scene && !presentation && !onboardingPreview && wardLearner?.wardSession && eligibleTvEvent(policy,"QUICK_CHOICE",new Date().toISOString(),new Date()) ? <WardSessionTv learnerName={displayNameForSharedTv(policy,wardLearner.displayName)} session={wardLearner.wardSession} /> : null}
    {adMedia && adScene === "house" && adCanRun && !active ? <div className={styles.interstitialAd} data-house-ad="active" data-house-ad-mime={adMedia.mime} aria-live="off">{adMedia.mime === "video/mp4" ? <video src={adMedia.src} autoPlay muted playsInline /> : <img src={adMedia.src} alt="" />}</div> : null}
    <TvTimelineDebugOverlay />

  </main></div>;
}
