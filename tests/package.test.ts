import { createRequire } from "node:module";

import { expect, it } from "vitest";

// Resolves this package by name, through its own `exports`, to the built dist.
const require = createRequire(import.meta.url);

it("loads the built package through require()", () => {
  expect(require("@0xsarwagya/handoff").createHandoff).toBeTypeOf("function");
});
