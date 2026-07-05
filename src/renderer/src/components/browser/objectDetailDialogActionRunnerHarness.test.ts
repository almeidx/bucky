import { describe, expect, it, vi } from "vitest";
import { createHarness } from "./objectDetailDialogActionRunnerHarness.js";
import {
  activeTab,
  connectionId,
  objectDetails,
  objectPage,
  objectSource,
  previewResult,
} from "./objectDetailDialogActionRunnerTestFixtures.js";
import type { LoadObjectDetails } from "./objectDetailDialogActionRunnerTestTypes.js";

describe("objectDetailDialogActionRunnerHarness", () => {
  it("keeps harness shape and default state stable", () => {
    const harness = createHarness();

    expect(Object.keys(harness).sort()).toEqual([
      "actions",
      "dialog",
      "latestActiveTab",
      "loadObjectDetailsForLocation",
      "page",
      "preview",
      "setDialog",
      "setObjectPage",
      "setPreview",
    ]);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page).toEqual(objectPage());
    expect(harness.preview).toEqual(previewResult());
  });

  it("uses default active-tab and detail-loading wiring", async () => {
    const harness = createHarness();

    await harness.actions.openMetadataDialog("reports/manifest.json");

    expect(harness.loadObjectDetailsForLocation).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "reports/manifest.json",
      false,
      objectSource,
    );
    expect(harness.dialog).toMatchObject({
      kind: "metadata",
      source: objectSource,
      key: "reports/manifest.json",
    });
    expect(harness.preview).toBeUndefined();
  });

  it("merges active-tab and load-detail overrides with defaults", async () => {
    const details = objectDetails({ key: "reports/custom.json" });
    const loadObjectDetailsForLocation = vi.fn<LoadObjectDetails>(async () => details);
    const harness = createHarness({
      activeTab: activeTab({ bucket: "archive-bucket", prefix: "reports/" }),
      loadObjectDetailsForLocation,
    });

    await harness.actions.openPresignDialog("reports/custom.json");

    expect(loadObjectDetailsForLocation).toHaveBeenCalledWith(
      connectionId,
      "archive-bucket",
      "reports/custom.json",
      false,
      {
        ...objectSource,
        bucket: "archive-bucket",
      },
    );
    expect(harness.dialog).toMatchObject({
      kind: "presign",
      source: {
        ...objectSource,
        bucket: "archive-bucket",
      },
      key: "reports/custom.json",
    });
  });

  it("exposes live dialog, page, and preview state through getters", () => {
    const harness = createHarness();

    harness.setDialog({ kind: "none" });
    harness.setObjectPage((current) => ({ ...current, status: "Selection changed." }));
    harness.setPreview(undefined);

    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page).toEqual({
      ...objectPage(),
      status: "Selection changed.",
    });
    expect(harness.preview).toBeUndefined();
  });

  it("applies functional dialog and preview updaters", () => {
    const harness = createHarness();

    harness.setDialog((current) =>
      current.kind === "none"
        ? {
            kind: "presign",
            source: objectSource,
            key: "reports/manifest.json",
            expires: 900,
            filename: "manifest.json",
          }
        : current,
    );
    harness.setPreview((current) => ({
      ...(current ?? previewResult()),
      title: "custom-manifest.json",
    }));

    expect(harness.dialog).toEqual({
      kind: "presign",
      source: objectSource,
      key: "reports/manifest.json",
      expires: 900,
      filename: "manifest.json",
    });
    expect(harness.preview).toEqual({
      ...previewResult(),
      title: "custom-manifest.json",
    });
  });

  it("preserves an explicitly undefined active tab override", async () => {
    const harness = createHarness({ activeTab: undefined });

    await harness.actions.openTagsDialog("reports/manifest.json");

    expect(harness.loadObjectDetailsForLocation).not.toHaveBeenCalled();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.setPreview).not.toHaveBeenCalled();
  });
});
