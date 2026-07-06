/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../../../shared/types.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
  selectManifest,
} from "../../../../test/appTestHarness.js";

describe("object operation dialog stale flow", () => {
  installAppTestHooks();

  it("does not start rename plans from stale dialogs after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Rename or move"));
    const dialog = await screen.findByRole("dialog", { name: "Rename / Move dialog" });
    await user.clear(within(dialog).getByLabelText("Destination prefix"));
    await user.type(within(dialog).getByLabelText("Destination prefix"), "archive/");

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByLabelText("Start rename or move"));

    expect(
      await screen.findByText(
        "Rename selection changed. Select the items again to rename or move.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Rename / Move dialog" })).toBeNull();
    expect(api.startRename).not.toHaveBeenCalled();
  });

  it("does not start copy plans from stale dialogs after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Copy Selection to Prefix" }));
    const dialog = await screen.findByRole("dialog", { name: "Copy dialog" });
    await user.clear(within(dialog).getByLabelText("Destination prefix"));
    await user.type(within(dialog).getByLabelText("Destination prefix"), "archive/");

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByLabelText("Start copy"));

    expect(
      await screen.findByText("Copy selection changed. Select the items again to copy."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Copy dialog" })).toBeNull();
    expect(api.startRename).not.toHaveBeenCalled();
  });

  it("does not surface rename start failures after active tab changes during start", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const renameStart = deferred<Awaited<ReturnType<BuckyApi["startRename"]>>>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        startRename: vi.fn(() => renameStart.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Rename or move"));
    const dialog = await screen.findByRole("dialog", { name: "Rename / Move dialog" });
    await user.clear(within(dialog).getByLabelText("Destination prefix"));
    await user.type(within(dialog).getByLabelText("Destination prefix"), "archive/");
    await user.click(within(dialog).getByLabelText("Start rename or move"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          destinationBucket: "example-backups",
          destinationPrefix: "archive/",
          items: [
            expect.objectContaining({
              sourceKey: "manifest.json",
              destinationKey: "archive/manifest.json",
            }),
          ],
        }),
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      renameStart.reject(new Error("Rename queue unavailable."));
      await renameStart.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText(
        "Rename selection changed. Select the items again to rename or move.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Rename start failed: Rename queue unavailable.")).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Rename / Move dialog" })).toBeNull();
  });
});
