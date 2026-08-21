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
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
  selectManifest,
} from "../../../test/appTestHarness.js";

const manifestDeleteRequest = {
  connectionId,
  bucket: "example-backups",
  keys: ["manifest.json"],
  prefixes: [],
};

describe("object selection delete flow", () => {
  installAppTestHooks();

  it("confirms object deletes from the inspector", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Delete object");
    expect(await screen.findByText("Delete manifest.json?")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() => expect(api.startDelete).toHaveBeenCalledWith(manifestDeleteRequest));
  });

  it("opens the delete confirmation from the Delete key", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.startDelete).mockClear();

    await user.keyboard("{Delete}");

    const dialog = await screen.findByRole("alertdialog", { name: "Delete" });
    expect(within(dialog).getByText("Delete manifest.json?")).toBeInTheDocument();
    expect(api.startDelete).not.toHaveBeenCalled();

    await user.click(within(dialog).getByLabelText("Confirm delete"));

    await waitFor(() => expect(api.startDelete).toHaveBeenCalledWith(manifestDeleteRequest));
  });

  it("ignores Delete, F2, and Ctrl-D when no object rows are selected", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.bucketVersioning).mockClear();
    vi.mocked(api.chooseDirectory).mockClear();
    vi.mocked(api.localPathExists).mockClear();
    vi.mocked(api.startDelete).mockClear();
    vi.mocked(api.startDownload).mockClear();
    vi.mocked(api.startRename).mockClear();

    await user.keyboard("{Delete}");
    await user.keyboard("{F2}");
    await user.keyboard("{Control>}d{/Control}");
    await nextTick();

    expect(api.bucketVersioning).not.toHaveBeenCalled();
    expect(api.chooseDirectory).not.toHaveBeenCalled();
    expect(api.localPathExists).not.toHaveBeenCalled();
    expect(api.startDelete).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
    expect(api.startRename).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Download" })).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog", { name: "Delete" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Rename / Move" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Rename File" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
  });

  it("surfaces delete start failures without closing the confirmation", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        startDelete: vi.fn(async () => {
          throw new Error("Delete queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await chooseInspectorAction(user, "Delete object");
      expect(await screen.findByText("Delete manifest.json?")).toBeInTheDocument();
      const dialog = screen.getByRole("alertdialog", { name: "Delete" });
      await user.click(screen.getByLabelText("Confirm delete"));

      await waitFor(() => expect(api.startDelete).toHaveBeenCalledWith(manifestDeleteRequest));
      expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
        "Delete start failed: Delete queue unavailable.",
      );
      expect(dialog).toBeInTheDocument();
      expect(screen.getByLabelText("Confirm delete")).toBeEnabled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not open delete confirmations after active tab changes during versioning checks", async () => {
    const versioning = Promise.withResolvers<string | undefined>();
    const { api, switchActiveTab, user } = await renderWithTabSwitch({
      bucketVersioning: vi.fn(() => versioning.promise),
    });
    await selectManifest(user);

    await chooseInspectorAction(user, "Delete object");
    await waitFor(() =>
      expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    await switchActiveTab();
    await act(async () => {
      versioning.resolve(undefined);
      await versioning.promise;
    });

    await expectStaleDeleteNotice();
    expect(api.startDelete).not.toHaveBeenCalled();
  });

  it("does not start deletes from stale confirmations after active tab changes", async () => {
    const { api, switchActiveTab, user } = await renderWithTabSwitch();
    await selectManifest(user);

    await chooseInspectorAction(user, "Delete object");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete" });
    expect(within(dialog).getByText("Delete manifest.json?")).toBeInTheDocument();

    await switchActiveTab();
    await user.click(within(dialog).getByLabelText("Confirm delete"));

    await expectStaleDeleteNotice();
    expect(api.startDelete).not.toHaveBeenCalled();
  });

  it("does not surface delete start failures after active tab changes during start", async () => {
    const deleteStart = Promise.withResolvers<Awaited<ReturnType<BuckyApi["startDelete"]>>>();
    const { api, switchActiveTab, user } = await renderWithTabSwitch({
      startDelete: vi.fn(() => deleteStart.promise),
    });
    await selectManifest(user);

    await chooseInspectorAction(user, "Delete object");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete" });
    await user.click(within(dialog).getByLabelText("Confirm delete"));

    await waitFor(() => expect(api.startDelete).toHaveBeenCalledWith(manifestDeleteRequest));
    await switchActiveTab();
    await act(async () => {
      deleteStart.reject(new Error("Delete queue unavailable."));
      await deleteStart.promise.catch(() => undefined);
    });

    await expectStaleDeleteNotice();
    expect(screen.queryByText("Delete start failed: Delete queue unavailable.")).toBeNull();
  });
});

async function renderWithTabSwitch(apiOverrides: Partial<BuckyApi> = {}): Promise<{
  api: BuckyApi;
  switchActiveTab: () => Promise<void>;
  user: ReturnType<typeof userEvent.setup>;
}> {
  let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
  const initialState = makeState();
  const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
  const { api } = await renderWithMockApi({
    appState: initialState,
    api: {
      ...apiOverrides,
      onSnapshotChanged: vi.fn((callback) => {
        pushSnapshot = callback;
        return () => undefined;
      }),
    },
  });

  return {
    api,
    switchActiveTab: async () => {
      await waitFor(() => expect(pushSnapshot).toBeDefined());
      act(() => {
        pushSnapshot?.(switchedSnapshot);
      });
    },
    user: userEvent.setup(),
  };
}

async function expectStaleDeleteNotice(): Promise<void> {
  expect(
    await screen.findByText("Delete selection changed. Select the items again to delete."),
  ).toBeInTheDocument();
  expect(screen.queryByRole("alertdialog", { name: "Delete" })).toBeNull();
}
