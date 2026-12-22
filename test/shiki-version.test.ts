import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);

describe("the Shiki the tests compare with", () => {
  it("is the version Fire Opal's grammars come from", () => {
    // The colour tests check Fire Opal's output against Shiki's: with another Shiki (its grammars
    // change between versions) they would fail on differences that aren't ours. When Fire Opal
    // moves to a newer Shiki, pin the same version in package.json's devDependencies.
    const fireOpal: string = require("fire-opal/package.json").devDependencies.shiki;
    const shiki: string = require("shiki/package.json").version;
    expect(shiki, `shiki ${shiki}, Fire Opal's grammars come from shiki ${fireOpal}`).toBe(
      fireOpal,
    );
  });
});
