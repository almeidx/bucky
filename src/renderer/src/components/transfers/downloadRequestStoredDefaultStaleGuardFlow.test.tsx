/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("download request stored-default stale guard flow", () => {
  installAppTestHooks();

  it("does not quick-start stored-default downloads after active tab changes during target checks", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const targetExists = deferred<boolean>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
      api: {
        localPathExists: vi.fn(() => targetExists.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await waitFor(() =>
      expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      targetExists.resolve(false);
      await targetExists.promise;
    });

    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).not.toBeInTheDocument();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("does not open download options after active tab changes when stored-default target checks fail", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const targetExists = deferred<boolean>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
      api: {
        localPathExists: vi.fn(() => targetExists.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await waitFor(() =>
      expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      targetExists.reject(new Error("Path probe unavailable."));
      await targetExists.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Download target check failed: Path probe unavailable.")).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).not.toBeInTheDocument();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("does not open download options after active tab changes when stored-default targets already exist", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const targetExists = deferred<boolean>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
      api: {
        localPathExists: vi.fn(() => targetExists.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await waitFor(() =>
      expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      targetExists.resolve(true);
      await targetExists.promise;
    });

    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).not.toBeInTheDocument();
    expect(api.startDownload).not.toHaveBeenCalled();
  });
});
