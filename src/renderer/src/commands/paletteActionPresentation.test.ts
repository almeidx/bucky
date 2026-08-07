import { describe, expect, it } from "vitest";
import { paletteActionDescription, paletteActionGroup } from "./paletteActionPresentation.js";

describe("paletteActionPresentation", () => {
  it("separates object-wide commands from selection-context commands", () => {
    expect(paletteActionGroup("select-all")).toBe("Objects");
    expect(paletteActionGroup("upload")).toBe("Objects");
    expect(paletteActionGroup("download")).toBe("Selection");
    expect(paletteActionGroup("presign-object")).toBe("Selection");
  });

  it("describes static and contextual results", () => {
    expect(paletteActionDescription({ value: "refresh", label: "Refresh" })).toBe(
      "Reload the active bucket or connection.",
    );
    expect(
      paletteActionDescription({ value: "connection:aws", label: "Switch Connection: AWS" }),
    ).toBe("Make this saved connection active.");
    expect(paletteActionDescription({ value: "bucket:logs", label: "Open Bucket: logs" })).toBe(
      "Open this bucket in the active tab.",
    );
    expect(paletteActionDescription({ value: "theme-system", label: "Use System Theme" })).toBe(
      "Match your operating system appearance.",
    );
  });
});
