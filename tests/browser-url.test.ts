import { describe, expect, it } from "vitest";

import { isHandoffError } from "../src/errors.js";
import { createHandoff, extractArtifact } from "../src/browser/handoff.js";

const RECEIVE_URL = "https://app.example/receive";

describe("createHandoff", () => {
  it("builds a fragment URL and receives it back", async () => {
    const handoff = createHandoff({ receiveUrl: RECEIVE_URL });
    const state = { type: "draft", text: "moving across the room" };
    const offer = await handoff.create(state);
    expect(offer.url).toMatch(
      new RegExp(`^${RECEIVE_URL}#handoff=ho1_[A-Za-z0-9_-]+$`),
    );
    expect(offer.transport).toBe("inline");
    await expect(handoff.receive(offer.url)).resolves.toEqual(state);
    await expect(handoff.receive(offer.artifact)).resolves.toEqual(state);
  });

  it("appends with & when the receive URL already has a fragment", async () => {
    const handoff = createHandoff({ receiveUrl: `${RECEIVE_URL}#tab=notes` });
    const offer = await handoff.create({ a: 1 });
    expect(offer.url).toContain("#tab=notes&handoff=ho1_");
    await expect(handoff.receive(offer.url)).resolves.toEqual({ a: 1 });
  });

  it("rejects inputs that carry no handoff", async () => {
    const handoff = createHandoff({ receiveUrl: RECEIVE_URL });
    for (const input of ["https://app.example/", "https://app.example/#other=1", "plain"]) {
      await expect(handoff.receive(input)).rejects.toSatisfy(
        (error: unknown) => isHandoffError(error) && error.code === "INVALID_HANDOFF",
      );
    }
  });

  it("requires a receiveUrl", () => {
    expect(() => createHandoff({ receiveUrl: "" })).toThrow(
      expect.toSatisfy(isHandoffError),
    );
  });
});

describe("extractArtifact", () => {
  it("finds the artifact among other fragment params", () => {
    expect(extractArtifact("https://x.example/#a=1&handoff=ho1_AAAA&b=2")).toBe(
      "ho1_AAAA",
    );
  });

  it("accepts a bare artifact and rejects lookalikes", () => {
    expect(extractArtifact("ho1_AAAA")).toBe("ho1_AAAA");
    expect(extractArtifact("https://x.example/?handoff=ho1_AAAA")).toBeNull();
    expect(extractArtifact("nope")).toBeNull();
  });
});
