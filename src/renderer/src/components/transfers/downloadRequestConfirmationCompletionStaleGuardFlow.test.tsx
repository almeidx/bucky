/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";
import {
  expectDownloadDialogClosedWithStaleStatus,
  renderDownloadConfirmationStaleHarness,
} from "./downloadRequestConfirmationStaleGuardFlowTestHelpers.js";

describe("download request confirmation completion stale guard flow", () => {
  installAppTestHooks();

  it("does not surface download start failures after active tab changes during dialog start", async () => {
    const downloadStart = deferred<Awaited<ReturnType<BuckyApi["startDownload"]>>>();
    const { api, user, switchActiveTab } = await renderDownloadConfirmationStaleHarness({
      api: {
        startDownload: vi.fn(() => downloadStart.promise),
      },
    });
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    const dialog = await screen.findByRole("dialog", { name: "Download dialog" });
    await user.click(within(dialog).getByLabelText("Choose download destination"));
    await user.selectOptions(within(dialog).getByLabelText("Local conflict policy"), "overwrite");
    await user.click(within(dialog).getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/bucky-downloads",
        destinationKind: "directory",
        conflictPolicy: "overwrite",
      }),
    );
    await switchActiveTab();
    await act(async () => {
      downloadStart.reject(new Error("Download queue unavailable."));
      await downloadStart.promise.catch(() => undefined);
    });

    await expectDownloadDialogClosedWithStaleStatus();
    expect(screen.queryByText("Download start failed: Download queue unavailable.")).toBeNull();
  });

  it("does not start downloads when preference persistence switches active tabs", async () => {
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        setDownloadPreferences: vi.fn(async () => switchedSnapshot),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Start download"));

    await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
    await waitFor(() =>
      expect(api.setDownloadPreferences).toHaveBeenCalledWith("/tmp/bucky-downloads", false),
    );
    await expectDownloadDialogClosedWithStaleStatus();
    expect(api.startDownload).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });

  it("does not start downloads from stale dialogs after active tab changes", async () => {
    const { api, user, switchActiveTab } = await renderDownloadConfirmationStaleHarness();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Choose download destination"));
    expect(screen.getByLabelText("Download destination")).toHaveValue("/tmp/bucky-downloads");

    await switchActiveTab();
    await user.click(screen.getByLabelText("Start download"));

    await expectDownloadDialogClosedWithStaleStatus();
    expect(api.startDownload).not.toHaveBeenCalled();
  });
});
