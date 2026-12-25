import { describe, expect, it } from "vitest";
import { MOONSHINE_MODELS, formatBytes } from "../types";

describe("MOONSHINE_MODELS", () => {
  it("exposes Tiny, Small, and Medium streaming models mapped to Low, Medium, and High accuracy", () => {
    expect(MOONSHINE_MODELS.map((m) => m.id)).toEqual(["tiny", "small", "medium"]);
    expect(MOONSHINE_MODELS.map((m) => m.accuracyLabel)).toEqual(["Low", "Medium", "High"]);
    expect(MOONSHINE_MODELS.map((m) => m.sizeLabel)).toEqual(["Tiny", "Small", "Medium"]);
    expect(MOONSHINE_MODELS.map((m) => m.modelArch)).toEqual([2, 4, 5]);
    expect(MOONSHINE_MODELS.map((m) => m.modelName)).toEqual([
      "tiny-streaming-en",
      "small-streaming-en",
      "medium-streaming-en",
    ]);
  });

  it("formats model sizes cleanly", () => {
    expect(formatBytes(51_131_795)).toBe("48.8 MB");
    expect(formatBytes(164_689_974)).toBe("157.1 MB");
    expect(formatBytes(303_329_727)).toBe("289.3 MB");
  });
});
