import { describe, expect, it } from "vitest";
import { paletteActionDescription, paletteActionGroup } from "./paletteActionPresentation.js";

describe("paletteActionPresentation", () => {
  it("separates object-wide commands from selection-context commands", () => {
    expect(paletteActionGroup("select-all")).toBe("Objects");
    expect(paletteActionGroup("upload")).toBe("Objects");
    expect(paletteActionGroup("download")).toBe("Selection");
    expect(paletteActionGroup("presign-object")).toBe("Selection");
  });

  it("describes only commands with non-obvious behavior", () => {
    expect(paletteActionDescription({ value: "refresh", label: "Refresh" })).toBeUndefined();
    expect(
      paletteActionDescription({ value: "connection:aws", label: "Switch Connection: AWS" }),
    ).toBeUndefined();
    expect(
      paletteActionDescription({ value: "bucket:logs", label: "Open Bucket: logs" }),
    ).toBeUndefined();
    expect(
      paletteActionDescription({ value: "theme-system", label: "Use System Theme" }),
    ).toBeUndefined();
    expect(paletteActionDescription({ value: "download", label: "Download Selection" })).toBe(
      "Uses saved destination and conflict preferences.",
    );
    expect(
      paletteActionDescription({
        value: "test-active-connection",
        label: "Test Active Connection",
      }),
    ).toBe("Tests saved settings; unsaved edits are excluded.");
  });
});
