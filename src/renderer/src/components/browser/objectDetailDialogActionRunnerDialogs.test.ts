import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  createHarness,
  objectDetails,
  objectSource,
  type LoadObjectDetails,
} from "./objectDetailDialogActionRunnerTestHelpers.js";

describe("objectDetailDialogActionRunner dialog openings", () => {
  it("opens tag dialogs after loading tag-inclusive details", async () => {
    const details = objectDetails({ tags: { env: "prod", owner: "ops" } });
    const harness = createHarness({
      loadObjectDetailsForLocation: vi.fn<LoadObjectDetails>(async () => details),
    });

    await harness.actions.openTagsDialog("reports/manifest.json");

    expect(harness.loadObjectDetailsForLocation).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "reports/manifest.json",
      true,
      objectSource,
    );
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.setPreview).toHaveBeenCalledWith(undefined);
    expect(harness.preview).toBeUndefined();
    expect(harness.dialog).toEqual({
      kind: "tags",
      source: objectSource,
      key: "reports/manifest.json",
      tags: "env=prod\nowner=ops",
    });
  });

  it("opens metadata dialogs after loading details without tags", async () => {
    const details = objectDetails({
      cacheControl: "max-age=60",
      contentDisposition: "",
      contentEncoding: undefined,
      contentType: "application/json",
      metadata: { owner: "ops" },
      storageClass: "Standard",
    });
    const harness = createHarness({
      loadObjectDetailsForLocation: vi.fn<LoadObjectDetails>(async () => details),
    });

    await harness.actions.openMetadataDialog("reports/manifest.json");

    expect(harness.loadObjectDetailsForLocation).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "reports/manifest.json",
      false,
      objectSource,
    );
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.setPreview).toHaveBeenCalledWith(undefined);
    expect(harness.preview).toBeUndefined();
    expect(harness.dialog).toMatchObject({
      kind: "metadata",
      source: objectSource,
      key: "reports/manifest.json",
      contentType: "application/json",
      cacheControl: "max-age=60",
      userMetadata: "owner=ops",
      storageClass: "Standard",
      original: {
        contentType: "application/json",
        cacheControl: "max-age=60",
        userMetadata: { owner: "ops" },
      },
    });
  });

  it("opens presign dialogs with default expiry", async () => {
    const harness = createHarness();

    await harness.actions.openPresignDialog("reports/manifest.json");

    expect(harness.loadObjectDetailsForLocation).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "reports/manifest.json",
      false,
      objectSource,
    );
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.setPreview).toHaveBeenCalledWith(undefined);
    expect(harness.preview).toBeUndefined();
    expect(harness.dialog).toMatchObject({
      kind: "presign",
      source: objectSource,
      key: "reports/manifest.json",
      expires: 3600,
      filename: "",
    });
  });
});
