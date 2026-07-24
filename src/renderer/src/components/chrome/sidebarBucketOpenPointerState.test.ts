import { describe, expect, it } from "vitest";
import {
  bucketContextMenuPosition,
  bucketContextMenuState,
  isBucketNewTabAuxClick,
} from "./sidebarBucketOpenPointerState.js";
import { bucket, source } from "./sidebarBucketOpenStateTestHelpers.js";

describe("sidebar bucket open pointer state", () => {
  it("classifies middle-click bucket opens", () => {
    expect(isBucketNewTabAuxClick({ button: 0 })).toBe(false);
    expect(isBucketNewTabAuxClick({ button: 1 })).toBe(true);
    expect(isBucketNewTabAuxClick({ button: 2 })).toBe(false);
  });

  it("builds bucket context menu coordinates with zero-coordinate fallbacks", () => {
    const menuBucket = bucket("logs");
    const menuSource = source();

    expect(bucketContextMenuPosition({ clientX: 0, clientY: 0 })).toEqual({ x: 24, y: 24 });
    expect(bucketContextMenuPosition({ clientX: 96, clientY: 180 })).toEqual({
      x: 96,
      y: 180,
    });
    expect(bucketContextMenuState(menuBucket, menuSource, { clientX: 120, clientY: 260 })).toEqual({
      x: 120,
      y: 260,
      bucket: menuBucket,
      source: menuSource,
      triggerId: "logs",
    });
  });
});
