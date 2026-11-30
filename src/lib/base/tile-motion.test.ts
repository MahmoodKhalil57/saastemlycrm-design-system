import { describe, expect, it } from "vite-plus/test";
import { expandFrames, MAX_STAGGER_MS, shrinkFrames, SHRUNK, staggerOf, STAGGER_MS } from "./tile-motion.ts";

describe("tile-motion", () => {
  it("staggers tiles in order up to a cap", () => {
    expect([0, 1, 2].map(staggerOf)).toEqual([0, STAGGER_MS, 2 * STAGGER_MS]);
    expect(staggerOf(100)).toBe(MAX_STAGGER_MS);
    expect(staggerOf(-1)).toBe(0);
  });

  it("expands from where a shrink ends", () => {
    expect(expandFrames(false)[0]).toEqual(shrinkFrames(false).at(-1));
    expect(expandFrames(false).at(-1)).toEqual(shrinkFrames(false)[0]);
    expect(shrinkFrames(false).at(-1)).toEqual({ opacity: 0, scale: String(SHRUNK) });
  });

  it("only fades when motion is reduced", () => {
    for (const frames of [shrinkFrames(true), expandFrames(true)])
      expect(frames.every((f) => !("scale" in f))).toBe(true);
  });
});
