/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState } from "../../../../shared/types.js";
import { deferred, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import { stateWithDbSnapshotsTab } from "./workspaceTabCloseFlowTestHelpers.js";

type CloseTab = BuckyApi["closeTab"];

describe("workspace tab close button flow", () => {
  installAppTestHooks();

  it("shows close controls on tabs and closes inactive tabs directly", async () => {
    const state = stateWithDbSnapshotsTab({ prefix: "daily/" });
    const inactiveTab = state.tabs[1]!;
    const { api } = await renderWithMockApi({ appState: state });
    const user = userEvent.setup();

    expect(
      await screen.findByRole("button", { name: "Close tab s3://example-backups/" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Close tab s3://db-snapshots/daily/" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close tab s3://db-snapshots/daily/" }));

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(inactiveTab.id));
    expect(
      screen.queryByRole("button", { name: "Close tab s3://db-snapshots/daily/" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });

  it("moves focus to the successor after closing the focused active tab", async () => {
    const state = stateWithDbSnapshotsTab();
    const activeTab = state.tabs[0]!;
    const { api } = await renderWithMockApi({ appState: state });
    const user = userEvent.setup();
    const activeClose = await screen.findByRole("button", {
      name: "Close tab s3://example-backups/",
    });

    activeClose.focus();
    expect(activeClose).toHaveFocus();
    await user.keyboard("{Enter}");

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(activeTab.id));
    const successor = await screen.findByRole("tab", {
      name: "Activate tab s3://db-snapshots/",
    });
    await waitFor(() => expect(successor).toHaveFocus());
    expect(successor).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "Close tab s3://db-snapshots/" })).toHaveAttribute(
      "tabindex",
      "0",
    );
  });

  it("does not steal focus moved elsewhere while an active close is pending", async () => {
    const closeTab = deferred<AppState>();
    const state = stateWithDbSnapshotsTab();
    const activeTab = state.tabs[0]!;
    const successor = state.tabs[1]!;
    const { api } = await renderWithMockApi({
      appState: state,
      api: { closeTab: vi.fn<CloseTab>(() => closeTab.promise) },
    });
    const user = userEvent.setup();
    const activeClose = await screen.findByRole("button", {
      name: "Close tab s3://example-backups/",
    });

    activeClose.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(activeTab.id));
    const newTab = screen.getByRole("button", { name: "New tab" });
    newTab.focus();

    await act(async () => {
      closeTab.resolve({
        ...state,
        activeTabId: successor.id,
        tabs: [successor],
      });
      await closeTab.promise;
    });

    expect(
      await screen.findByRole("tab", { name: "Activate tab s3://db-snapshots/" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(newTab).toHaveFocus();
  });

  it("does not steal focus moved elsewhere while an active close fails", async () => {
    const closeTab = deferred<AppState>();
    const state = stateWithDbSnapshotsTab();
    const activeTab = state.tabs[0]!;
    const { api } = await renderWithMockApi({
      appState: state,
      api: { closeTab: vi.fn<CloseTab>(() => closeTab.promise) },
    });
    const user = userEvent.setup();
    const activeClose = await screen.findByRole("button", {
      name: "Close tab s3://example-backups/",
    });

    activeClose.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(activeTab.id));
    const newTab = screen.getByRole("button", { name: "New tab" });
    newTab.focus();

    await act(async () => {
      closeTab.reject(new Error("State store unavailable."));
      await closeTab.promise.catch(() => undefined);
    });

    await waitFor(() =>
      expect(
        screen.getAllByText("Close tab failed: State store unavailable.").length,
      ).toBeGreaterThan(0),
    );
    expect(activeClose).toBeInTheDocument();
    expect(newTab).toHaveFocus();
  });

  it("announces a pending close and prevents repeated close-button requests", async () => {
    const closeRequest = deferred<AppState>();
    const state = stateWithDbSnapshotsTab();
    const activeTab = state.tabs[0]!;
    const { api } = await renderWithMockApi({
      appState: state,
      api: { closeTab: vi.fn<CloseTab>(() => closeRequest.promise) },
    });
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Close tab s3://example-backups/" }),
    );
    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(activeTab.id));

    const pendingClose = screen.getByRole("button", {
      name: "Closing tab s3://example-backups/",
    });
    expect(pendingClose).toBeDisabled();
    expect(pendingClose).toHaveAttribute("aria-busy", "true");
    await user.click(pendingClose);
    expect(api.closeTab).toHaveBeenCalledOnce();

    await act(async () => {
      closeRequest.reject(new Error("State store unavailable."));
      await closeRequest.promise.catch(() => undefined);
    });

    expect(
      await screen.findByRole("button", { name: "Close tab s3://example-backups/" }),
    ).toBeEnabled();
  });
});
