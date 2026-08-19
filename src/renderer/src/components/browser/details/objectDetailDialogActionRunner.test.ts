import { describe, expect, it, vi } from "vitest";
import type { ObjectDetailDialogActions } from "./objectDetailDialogActionRunner.js";
import {
  objectDetailDialogStaleStatus,
  type ObjectDetailDialogKind,
} from "./objectDetailDialogState.js";
import { createHarness } from "./objectDetailDialogActionRunnerHarness.js";
import {
  activeTab,
  connectionId,
  objectSource,
  previewResult,
} from "./objectDetailDialogActionRunnerTestFixtures.js";
import { type LoadObjectDetails } from "./objectDetailDialogActionRunnerTestTypes.js";

type OpenDialog = (actions: ObjectDetailDialogActions, key: string) => Promise<void>;

const dialogCases: Array<{
  kind: ObjectDetailDialogKind;
  includesTags: boolean;
  openDialog: OpenDialog;
}> = [
  {
    kind: "metadata",
    includesTags: false,
    openDialog: (actions, key) => actions.openMetadataDialog(key),
  },
  {
    kind: "presign",
    includesTags: false,
    openDialog: (actions, key) => actions.openPresignDialog(key),
  },
  {
    kind: "tags",
    includesTags: true,
    openDialog: (actions, key) => actions.openTagsDialog(key),
  },
];

describe("objectDetailDialogActionRunner", () => {
  it.each(dialogCases)(
    "opens $kind dialogs after loading the preflight details",
    async ({ kind, includesTags, openDialog }) => {
      const harness = createHarness();

      await openDialog(harness.actions, "reports/manifest.json");

      expect(harness.loadObjectDetailsForLocation).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "reports/manifest.json",
        includesTags,
        objectSource,
      );
      expect(harness.setObjectPage).not.toHaveBeenCalled();
      expect(harness.setPreview).toHaveBeenCalledWith(undefined);
      expect(harness.preview).toBeUndefined();
      expect(harness.dialog).toMatchObject({
        kind,
        source: objectSource,
        key: "reports/manifest.json",
      });
    },
  );

  it("ignores dialog opens without an active object source", async () => {
    const harness = createHarness({ activeTab: activeTab({ bucket: undefined }) });

    await harness.actions.openTagsDialog("reports/manifest.json");

    expect(harness.loadObjectDetailsForLocation).not.toHaveBeenCalled();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.setPreview).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.preview).toEqual(previewResult());
  });

  it("keeps active preflight misses quiet", async () => {
    const harness = createHarness({
      loadObjectDetailsForLocation: vi.fn<LoadObjectDetails>(async () => undefined),
    });

    await harness.actions.openMetadataDialog("reports/manifest.json");

    expect(harness.loadObjectDetailsForLocation).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "reports/manifest.json",
      false,
      objectSource,
    );
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.setPreview).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe("Ready.");
    expect(harness.preview).toEqual(previewResult());
  });

  it("keeps successful opens active even if the latest tab changes after preflight", async () => {
    const harness = createHarness({
      latestActiveTab: () => activeTab({ prefix: "archive/" }),
    });

    await harness.actions.openTagsDialog("reports/manifest.json");

    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.dialog).toMatchObject({
      kind: "tags",
      source: objectSource,
      key: "reports/manifest.json",
    });
    expect(harness.preview).toBeUndefined();
  });

  it.each(dialogCases)(
    "records stale preflight misses for $kind dialogs",
    async ({ kind, openDialog }) => {
      const harness = createHarness({
        latestActiveTab: () => activeTab({ prefix: "archive/" }),
        loadObjectDetailsForLocation: vi.fn<LoadObjectDetails>(async () => undefined),
      });

      await openDialog(harness.actions, "reports/manifest.json");

      expect(harness.loadObjectDetailsForLocation).toHaveBeenCalledOnce();
      expect(harness.setDialog).not.toHaveBeenCalled();
      expect(harness.setPreview).not.toHaveBeenCalled();
      expect(harness.dialog).toEqual({ kind: "none" });
      expect(harness.page.status).toBe(objectDetailDialogStaleStatus(kind));
      expect(harness.preview).toEqual(previewResult());
    },
  );

  it("records stale preflight misses when the latest active tab is gone", async () => {
    const harness = createHarness({
      latestActiveTab: () => undefined,
      loadObjectDetailsForLocation: vi.fn<LoadObjectDetails>(async () => undefined),
    });
    const preservedPage = {
      ...harness.page,
      continuationToken: "page-2",
      isTruncated: true,
      fullyLoaded: false,
    };
    harness.setObjectPage(preservedPage);

    await harness.actions.openPresignDialog("reports/manifest.json");

    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setPreview).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page).toEqual({
      ...preservedPage,
      status: objectDetailDialogStaleStatus("presign"),
    });
    expect(harness.preview).toEqual(previewResult());
  });
});
