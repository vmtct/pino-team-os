import fs from "node:fs";
import { test, expect, type Browser } from "@playwright/test";
import {
  boCalendarReadonlyUrl,
  isBoCalendarMutationRequest,
  validateBoCalendarReadonlyEnv,
  type BoCalendarReadonlyEnv,
} from "../lib/bo-calendar-readonly-regression";

/**
 * PAP-3155 (under PAP-3154 / PAP-3150): Staging-only, READ-ONLY authenticated
 * regression coverage for /bo/calendar. Requires explicit BO_CALENDAR_RO_RUN=1;
 * skip is never Staging acceptance. Zero writes, zero fixture mutations.
 */
const enabled = process.env.BO_CALENDAR_RO_RUN === "1";
test.skip(!enabled, "PAP-3155 requires explicit BO_CALENDAR_RO_RUN=1; skip is never Staging acceptance");

const env = process.env as BoCalendarReadonlyEnv;
const configErrors = validateBoCalendarReadonlyEnv(env);
const statePath = env.BO_CALENDAR_RO_STORAGE_STATE ?? "";
const expectedCenter = (env.BO_CALENDAR_RO_EXPECTED_CENTER ?? "").trim();

function assertPrerequisites() {
  expect(configErrors, "BO /bo/calendar read-only admission must be complete").toEqual([]);
  expect(fs.existsSync(statePath), "Private local storageState must exist").toBe(true);
}

async function authenticatedPage(browser: Browser) {
  const context = await browser.newContext({ storageState: statePath });
  const page = await context.newPage();
  const blockedMutations: string[] = [];
  page.on("request", (request) => {
    if (isBoCalendarMutationRequest(request.method(), request.url())) {
      blockedMutations.push(`${request.method()} ${request.url()}`);
    }
  });
  return { context, page, blockedMutations };
}

test("unauthenticated /bo/calendar redirects to sign-in", async ({ browser }) => {
  assertPrerequisites();
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  try {
    const page = await context.newPage();
    await page.goto(boCalendarReadonlyUrl(), { waitUntil: "domcontentloaded" });
    await expect(page, "anonymous /bo/calendar must not render protected content").toHaveURL(/\/staff-login(?:\?|$)/);
  } finally {
    await context.close();
  }
});

test("authenticated /bo/calendar renders read-only shell with zero mutations across viewports", async ({ browser }) => {
  assertPrerequisites();
  const { context, page, blockedMutations } = await authenticatedPage(browser);
  try {
    await page.goto(boCalendarReadonlyUrl(), { waitUntil: "domcontentloaded" });
    await expect(page).not.toHaveURL(/\/staff-login/);
    await expect(page.getByRole("heading", { name: "Holidays & closures" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Publish closure" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Calendar exclusions" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Preview impact" })).toBeDisabled();

    const centerSelect = page.getByLabel("Center");
    await expect(centerSelect).toBeVisible();
    if (expectedCenter) {
      await expect(centerSelect).toContainText(expectedCenter);
    }

    for (const [width, height] of [[1440, 900], [390, 844]] as const) {
      await page.setViewportSize({ width, height });
      await expect(page.getByRole("heading", { name: "Holidays & closures" })).toBeVisible();
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth, `no horizontal overflow at ${width}x${height}`).toBeLessThanOrEqual(width + 2);
    }

    expect(blockedMutations, "read-only regression must emit zero calendar mutation requests").toEqual([]);
  } finally {
    await context.close();
  }
});
