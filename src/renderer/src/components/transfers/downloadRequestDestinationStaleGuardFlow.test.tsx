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

describe("download request destination stale guard flow", () => {
  installAppTestHooks();

  it("does not apply directory picker results after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const directoryPick = deferred<string | undefined>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        chooseDirectory: vi.fn(() => directoryPick.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    expect(await screen.findByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
    await user.click(screen.getByLabelText("Choose download destination"));

    await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      directoryPick.resolve("/tmp/stale-downloads");
      await directoryPick.promise;
    });

    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).toBeNull();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("does not surface directory picker failures after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const directoryPick = deferred<string | undefined>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        chooseDirectory: vi.fn(() => directoryPick.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    expect(await screen.findByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
    await user.click(screen.getByLabelText("Choose download destination"));

    await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      directoryPick.reject(new Error("Portal picker unavailable."));
      await directoryPick.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Download destination selection failed: Portal picker unavailable."),
    ).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).toBeNull();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("does not apply exact-file picker results after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const filePick = deferred<string | undefined>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        chooseSavePath: vi.fn(() => filePick.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Choose exact download file"));

    await waitFor(() => expect(api.chooseSavePath).toHaveBeenCalledWith("manifest.json"));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      filePick.resolve("/tmp/stale-downloads/manifest.json");
      await filePick.promise;
    });

    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).toBeNull();
    expect(api.startDownload).not.toHaveBeenCalled();
  });
});
