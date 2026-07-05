import { describe, expect, it } from "vitest";
import { planTagSubmit } from "./tagSubmitState.js";
import {
  activeTab,
  connectionId,
  source,
  tagDialog,
} from "./objectDetailSubmitStateTestHelpers.js";

describe("tagSubmitState planning", () => {
  it("ignores non-tag dialogs and detects stale tag selections", () => {
    const dialog = tagDialog();

    expect(planTagSubmit({ kind: "none" }, activeTab())).toEqual({ kind: "noop" });
    expect(planTagSubmit(dialog, activeTab({ bucket: "archive-bucket" }))).toEqual({
      kind: "stale",
      identity: { source, key: "docs/report.json", tags: "env=stage" },
    });
  });

  it("blocks invalid tag submissions and builds parsed tag requests", () => {
    expect(planTagSubmit(tagDialog({ tags: "Env=prod\nenv=dev" }), activeTab())).toEqual({
      kind: "noop",
    });
    expect(planTagSubmit(tagDialog({ tags: "env=stage\nempty" }), activeTab())).toEqual({
      kind: "submit",
      identity: { source, key: "docs/report.json", tags: "env=stage\nempty" },
      request: {
        connectionId,
        bucket: source.bucket,
        key: "docs/report.json",
        tags: { env: "stage", empty: "" },
      },
    });
    expect(planTagSubmit(tagDialog({ tags: "" }), activeTab())).toEqual(
      expect.objectContaining({
        kind: "submit",
        request: expect.objectContaining({ tags: {} }),
      }),
    );
  });
});
