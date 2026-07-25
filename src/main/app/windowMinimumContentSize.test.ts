import { describe, expect, it, vi } from "vitest";
import { enforceMainWindowMinimumContentSize } from "./windowMinimumContentSize.js";

describe("main window minimum content size", () => {
  it("adds the native frame to the renderer minimum", () => {
    const setMinimumSize = vi.fn<(width: number, height: number) => void>();

    enforceMainWindowMinimumContentSize({
      getContentSize: () => [1_360, 832],
      getSize: () => [1_360, 860],
      setMinimumSize,
    });

    expect(setMinimumSize).toHaveBeenCalledWith(960, 668);
  });

  it("does not subtract from the minimum for platform rounding", () => {
    const setMinimumSize = vi.fn<(width: number, height: number) => void>();

    enforceMainWindowMinimumContentSize({
      getContentSize: () => [1_361, 861],
      getSize: () => [1_360, 860],
      setMinimumSize,
    });

    expect(setMinimumSize).toHaveBeenCalledWith(960, 640);
  });
});
