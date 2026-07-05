import { expect, test } from "@playwright/test";

import type { HandoffOffer } from "../../src/browser/handoff.js";
import type { VectorReport } from "../protocol-vectors.js";

/**
 * The transfer gate — the release proof for protocol v1.
 *
 * An offer created in one page must decode to the identical state when its
 * URL is opened in a completely fresh browser context. No shared storage,
 * no server, no channel except the URL itself.
 */

declare global {
  interface Window {
    __ready?: boolean;
    __done?: boolean;
    __capabilities: () => { compression: boolean; supported: boolean };
    __create: (state: unknown, receiveUrl: string) => Promise<HandoffOffer>;
    __createError: (
      state: unknown,
      receiveUrl: string,
      options?: { limit?: number },
    ) => Promise<string | null>;
    __runVectors: () => Promise<VectorReport>;
    __result: {
      state: unknown;
      code: string | null;
      peeked: boolean;
      hashAfterReceive?: string;
    };
  }
}

const STATE = {
  type: "draft",
  version: 2,
  note: "typed on device A ✓",
  accent: "#c9705a",
  pixels: Array.from({ length: 64 }, (_, i) => (i * 7) % 2),
};

test("capabilities report support and compression", async ({ page }) => {
  await page.goto("/sender.html");
  await page.waitForFunction(() => window.__ready === true);
  const caps = await page.evaluate(() => window.__capabilities());
  expect(caps.supported).toBe(true);
  expect(caps.compression).toBe(true);
});

test("pinned protocol vectors recompute in-engine", async ({ page }) => {
  await page.goto("/sender.html");
  await page.waitForFunction(() => window.__ready === true);
  const report = await page.evaluate(() => window.__runVectors());
  for (const check of report.checks) {
    expect(check.pass, `${check.name}${check.detail ? ` — ${check.detail}` : ""}`).toBe(
      true,
    );
  }
  expect(report.checks).toHaveLength(8);
});

test("state crosses to a fresh browser context via the URL alone", async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto("/sender.html");
  await page.waitForFunction(() => window.__ready === true);
  const offer = await page.evaluate(
    ({ state, receiveUrl }) => window.__create(state, receiveUrl),
    { state: STATE as unknown, receiveUrl: `${baseURL}/receiver.html` },
  );
  expect(offer.url.startsWith(`${baseURL}/receiver.html#handoff=ho1_`)).toBe(true);
  expect(offer.qrFriendly).toBe(true);

  // A fresh context: no storage, no cookies, nothing shared but the URL.
  const context = await browser.newContext();
  const receiverPage = await context.newPage();
  await receiverPage.goto(offer.url);
  await receiverPage.waitForFunction(() => window.__done === true);
  const result = await receiverPage.evaluate(() => window.__result);
  await context.close();

  expect(result.peeked).toBe(true);
  expect(result.code).toBeNull();
  expect(result.state).toEqual(STATE);
  // The artifact must not linger in the address bar after receive.
  expect(result.hashAfterReceive).toBe("");
});

test("malformed and truncated fragments fail typed", async ({ page }) => {
  // peek() reports that a handoff param is present; receive() decides
  // whether it is valid. Garbage must fail typed, never mysteriously.
  // Each case gets a unique query string: hash-only navigations are
  // same-document and would not re-run the receiver.
  const cases: Array<[string, string]> = [
    ["garbage", "INVALID_HANDOFF"],
    ["ho1_AAAA%20broken", "INVALID_HANDOFF"],
    // Well-formed grammar, corrupt content → typed decode error.
    ["ho1_AAAAAAAA", "DECODING_FAILED"],
  ];
  for (const [index, [fragment, expected]] of cases.entries()) {
    await page.goto(`/receiver.html?case=${index}#handoff=${fragment}`);
    await page.waitForFunction(() => window.__done === true);
    const result = await page.evaluate(() => window.__result);
    expect(result.peeked, fragment).toBe(true);
    expect(result.code, fragment).toBe(expected);
  }
});

test("oversized state fails with PAYLOAD_TOO_LARGE before making an artifact", async ({
  page,
  baseURL,
}) => {
  await page.goto("/sender.html");
  await page.waitForFunction(() => window.__ready === true);
  const code = await page.evaluate(
    (receiveUrl) => window.__createError({ text: "x".repeat(9001) }, receiveUrl),
    `${baseURL}/receiver.html`,
  );
  expect(code).toBe("PAYLOAD_TOO_LARGE");
});
