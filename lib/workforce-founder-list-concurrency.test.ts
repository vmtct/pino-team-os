import assert from "node:assert/strict";
import test from "node:test";
import { authorizedWorkforceSnapshots } from "../app/bo/architecture/workforce-read-adapters";

function stubbedFetcher(options: { centers: number; weeks: number; deny?: string }) {
  let active = 0;
  let maxActive = 0;
  const readCalls: string[] = [];
  const centers = Array.from({ length: options.centers }, (_, i) => ({ id: `center-${i}`, displayName: `Center ${i}` }));
  const weekList = Array.from({ length: options.weeks }, (_, i) => ({
    id: `week-${i}`, code: `W${i}`, termId: "term-1",
    startDate: "2026-12-01", endDate: "2026-12-07", ordinal: i + 1,
  }));
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input), "https://staging.invalid");
    if (url.pathname.endsWith("/bootstrap")) return Response.json({ data: { centers, termWeeks: weekList, terms: [] } });
    if (url.pathname.endsWith("/global-weeks")) {
      return Response.json({ data: { termWeeks: weekList, terms: [] } });
    }
    if (!url.pathname.endsWith("/weekly")) throw new Error("Unexpected URL: " + url.pathname);
    const centerId = url.searchParams.get("centerId");
    const termWeekId = url.searchParams.get("termWeekId");
    const batch = url.searchParams.get("termWeekIds")?.split(",");
    const key = centerId + ":" + (batch?.[0] ?? termWeekId);
    readCalls.push(key);
    active++;
    maxActive = Math.max(maxActive, active);
    await new Promise((resolve) => setTimeout(resolve, (termWeekId === "week-0" ? 12 : 3)));
    active--;
    if (key === options.deny || batch?.some(id => centerId + ":" + id === options.deny)) return Response.json({ error: { code: "ACCESS_SURFACE_DENIED" } }, { status: 403 });
    if (batch) return Response.json({data:batch.map(termWeekId => ({centerId,termWeekId,staff:[],templates:[],availability:[],assignments:[],windows:{}}))});
    return Response.json({ data: { centerId, termWeekId, staff: [], templates: [], availability: [], assignments: [], windows: {} } });
  };
  return { fetcher, centers, weekList, readCalls, getMaxActive: () => maxActive };
}

test("Founder multi-Center read uses at most four concurrent week calls and preserves stable order", async () => {
  const stub = stubbedFetcher({ centers: 7, weeks: 4 });
  const { weeks, snapshots } = await authorizedWorkforceSnapshots(stub.fetcher);
  assert.equal(weeks.bootstrap.centers.length, 7);
  assert.equal(snapshots.length, 28);
  assert.equal(stub.readCalls.length, 28);
  assert.ok(stub.getMaxActive() > 1 && stub.getMaxActive() <= 4);
  const expected = stub.centers.flatMap((center) => stub.weekList.map((week) => center.id + ":" + week.id));
  assert.deepEqual(snapshots.map((snapshot) => snapshot.centerId + ":" + snapshot.termWeekId), expected);
});

test("single Center and empty Center scopes do not expand or invent results", async () => {
  const single = stubbedFetcher({ centers: 1, weeks: 4 });
  assert.equal((await authorizedWorkforceSnapshots(single.fetcher)).snapshots.length, 4);
  const empty = stubbedFetcher({ centers: 0, weeks: 4 });
  assert.deepEqual((await authorizedWorkforceSnapshots(empty.fetcher)).snapshots, []);
  assert.equal(empty.readCalls.length, 0);
});

test("any denied Center/week fails closed instead of returning partial scheduling rows", async () => {
  const stub = stubbedFetcher({ centers: 3, weeks: 4, deny: "center-1:week-1" });
  await assert.rejects(authorizedWorkforceSnapshots(stub.fetcher), /Workforce API read failed: HTTP 403/);
});

test("BO Staging bounds scoped weekly reads, preserves order and stops scheduling after denial", async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  const setup = (deny?: string) => {
    const stub = stubbedFetcher({ centers: 2, weeks: 12, deny });
    for (const week of stub.weekList) {
      week.startDate = "2099-01-01";
      week.endDate = "2099-01-07";
    }
    return stub;
  };
  try {
    const location = { origin: "https://bo.staging.pinohouse.art" };
    Object.defineProperty(globalThis, "window", { configurable: true, value: { location } });
    const selected = setup();
    const result = await authorizedWorkforceSnapshots(selected.fetcher, "center-0");
    assert.equal(selected.getMaxActive(), 4);
    assert.equal(selected.readCalls.length, 4);
    assert.deepEqual(result.snapshots.map(s => s.termWeekId), selected.weekList.map(w => w.id));
    assert.ok(result.snapshots.every(s => s.centerId === "center-0"));
    const denied = setup("center-0:week-1");
    await assert.rejects(authorizedWorkforceSnapshots(denied.fetcher, "center-0"), /HTTP 403/);
    const multi = setup();
    await authorizedWorkforceSnapshots(multi.fetcher);
    assert.equal(multi.getMaxActive(), 4);
    assert.equal(denied.readCalls.length, 4);
    location.origin = "https://bo.pinohouse.art";
    const other = setup();
    await authorizedWorkforceSnapshots(other.fetcher, "center-0");
    assert.equal(other.getMaxActive(), 4);
  } finally {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
