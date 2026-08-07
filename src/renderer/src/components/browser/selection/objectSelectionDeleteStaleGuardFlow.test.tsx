/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../../shared/types.js";
import {
  chooseInspectorAction,
  connectionId,
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
  selectManifest,
} from "../../../test/appTestHarness.js";

describe("object selection delete stale-guard flow", () => {
  installAppTestHooks();

  it("does not open delete confirmations after active tab changes during versioning checks", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const versioning = deferred<string | undefined>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        bucketVersioning: vi.fn(() => versioning.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Delete object");
    await waitFor(() =>
      expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      versioning.resolve(undefined);
      await versioning.promise;
    });

    expect(
      await screen.findByText("Delete selection changed. Select the items again to delete."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog", { name: "Delete" })).toBeNull();
    expect(api.startDelete).not.toHaveBeenCalled();
  });

  it("does not start deletes from stale confirmations after active tab changes", async () => {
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

    await chooseInspectorAction(user, "Delete object");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete" });
    expect(within(dialog).getByText("Delete manifest.json?")).toBeInTheDocument();

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByLabelText("Confirm delete"));

    expect(
      await screen.findByText("Delete selection changed. Select the items again to delete."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog", { name: "Delete" })).toBeNull();
    expect(api.startDelete).not.toHaveBeenCalled();
  });

  it("does not surface delete start failures after active tab changes during start", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const deleteStart = deferred<Awaited<ReturnType<BuckyApi["startDelete"]>>>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        startDelete: vi.fn(() => deleteStart.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Delete object");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete" });
    await user.click(within(dialog).getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      deleteStart.reject(new Error("Delete queue unavailable."));
      await deleteStart.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText("Delete selection changed. Select the items again to delete."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Delete start failed: Delete queue unavailable.")).toBeNull();
    expect(screen.queryByRole("alertdialog", { name: "Delete" })).toBeNull();
  });
});
