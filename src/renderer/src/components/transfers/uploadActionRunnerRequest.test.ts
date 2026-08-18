import { describe, expect, it, vi } from "vitest";
import { STALE_UPLOAD_TARGET_STATUS } from "./uploadStaleGuards.js";
import {
  createHarness,
  objectPage,
  source,
  tab,
  uploadDialog,
  type ChooseUploadPaths,
} from "./uploadActionRunnerTestHelpers.js";

describe("uploadActionRunner request", () => {
  it("does not request uploads without a default or explicit source", async () => {
    const harness = createHarness({ activeTab: undefined });

    await harness.actions.requestUpload();

    expect(harness.api.chooseUploadPaths).not.toHaveBeenCalled();
    expect(harness.latestActiveTab).not.toHaveBeenCalled();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("opens an upload dialog from provided paths and explicit sources", async () => {
    const harness = createHarness();

    await harness.actions.requestUpload(
      [
        { path: "", kind: "file" },
        { path: "/tmp/new.json", kind: "file" },
        { path: " ", kind: "directory" },
      ],
      source,
    );

    expect(harness.api.chooseUploadPaths).not.toHaveBeenCalled();
    expect(harness.latestActiveTab).toHaveBeenCalledOnce();
    expect(harness.dialog).toEqual(
      uploadDialog({ entries: [{ path: "/tmp/new.json", kind: "file" }] }),
    );
    expect(harness.page).toEqual(objectPage());
  });

  it("opens an upload dialog from picker selections", async () => {
    const harness = createHarness();

    await harness.actions.requestUpload();

    expect(harness.api.chooseUploadPaths).toHaveBeenCalledOnce();
    expect(harness.dialog).toEqual(
      uploadDialog({ entries: [{ path: "/tmp/new.json", kind: "file" }] }),
    );
  });

  it("ignores picker selections with no usable paths", async () => {
    const harness = createHarness({
      api: {
        chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => [
          { path: "", kind: "file" },
          { path: " ", kind: "directory" },
          { path: "\t", kind: "file" },
        ]),
      },
    });

    await harness.actions.requestUpload();

    expect(harness.api.chooseUploadPaths).toHaveBeenCalledOnce();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
  });

  it("records picker failures on the current object page", async () => {
    const harness = createHarness({
      api: {
        chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => {
          throw new Error("Portal picker unavailable.");
        }),
      },
    });

    await harness.actions.requestUpload();

    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe("Upload file selection failed: Portal picker unavailable.");
  });

  it("closes stale upload requests after picker success or failure", async () => {
    let latestTab: ReturnType<typeof tab> | undefined = tab();
    const staleSuccess = createHarness({
      api: {
        chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => {
          latestTab = tab({ prefix: "other/" });
          return [{ path: "/tmp/new.json", kind: "file" }];
        }),
      },
      latestActiveTab: () => latestTab,
    });

    await staleSuccess.actions.requestUpload();

    expect(staleSuccess.dialog).toEqual({ kind: "none" });
    expect(staleSuccess.page.status).toBe(STALE_UPLOAD_TARGET_STATUS);

    latestTab = tab();
    const staleFailure = createHarness({
      api: {
        chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => {
          latestTab = undefined;
          throw new Error("Portal picker unavailable.");
        }),
      },
      latestActiveTab: () => latestTab,
    });

    await staleFailure.actions.requestUpload();

    expect(staleFailure.dialog).toEqual({ kind: "none" });
    expect(staleFailure.page.status).toBe(STALE_UPLOAD_TARGET_STATUS);
  });
});
