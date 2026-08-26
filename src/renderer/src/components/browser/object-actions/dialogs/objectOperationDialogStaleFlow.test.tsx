/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../../../shared/types.js";
import {
  chooseInspectorAction,
  connectionId,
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

    await chooseInspectorAction(user, "Move selection");
    const dialog = await screen.findByRole("dialog", { name: "Move objects" });
    await user.clear(within(dialog).getByLabelText("Destination prefix"));
    await user.type(within(dialog).getByLabelText("Destination prefix"), "archive/");

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByLabelText("Move"));

    expect(
      await screen.findByText("Move selection changed. Select the items again to move."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Move objects" })).toBeNull();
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
    await user.click(screen.getByRole("option", { name: "Copy selection" }));
    const dialog = await screen.findByRole("dialog", { name: "Copy objects" });
    await user.clear(within(dialog).getByLabelText("Destination prefix"));
    await user.type(within(dialog).getByLabelText("Destination prefix"), "archive/");

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByLabelText("Copy"));

    expect(
      await screen.findByText("Copy selection changed. Select the items again to copy."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Copy objects" })).toBeNull();
    expect(api.startRename).not.toHaveBeenCalled();
  });

  it("does not surface rename start failures after active tab changes during start", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const renameStart = Promise.withResolvers<Awaited<ReturnType<BuckyApi["startRename"]>>>();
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

    await chooseInspectorAction(user, "Move selection");
    const dialog = await screen.findByRole("dialog", { name: "Move objects" });
    await user.clear(within(dialog).getByLabelText("Destination prefix"));
    await user.type(within(dialog).getByLabelText("Destination prefix"), "archive/");
    await user.click(within(dialog).getByLabelText("Move"));

    expect(dialog.querySelector("form")).toHaveAttribute("aria-busy", "true");
    expect(within(dialog).getByLabelText("Destination bucket")).toBeDisabled();
    expect(within(dialog).getByLabelText("Destination prefix")).toBeDisabled();
    expect(within(dialog).getByLabelText("Remote conflict policy")).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Queueing move" })).toBeDisabled();
    expect(within(dialog).getByText("Queueing move…")).toBeInTheDocument();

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
      await screen.findByText("Move selection changed. Select the items again to move."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Move could not be queued: Rename queue unavailable.")).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Move objects" })).toBeNull();
  });
});
