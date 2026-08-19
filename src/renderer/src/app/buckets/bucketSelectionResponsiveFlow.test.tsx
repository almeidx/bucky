/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
import { APP_SIDEBAR_OVERLAY_QUERY } from "../../components/app/useResponsiveAppSidebar.js";
import {
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
} from "../../test/appTestHarness.js";
import {
  bucketJsonListPrefix,
  bucketWelcomeListPrefix,
  renderBucketSelectionReady,
  selectableBuckets,
} from "./bucketSelectionFlowTestHelpers.js";

describe("responsive bucket selection flow", () => {
  installAppTestHooks();

  it("keeps a failed direct selection available to retry and dismisses after acceptance", async () => {
    installOverlayMatchMedia();
    const persistence = deferred<AppState>();
    const listPrefix = bucketWelcomeListPrefix();
    const { api, user } = await renderBucketSelectionReady({
      api: {
        listBuckets: vi.fn(async () => selectableBuckets("example-backups", "logs")),
        listPrefix,
      },
    });

    await screen.findByText("example-backups-welcome.txt");
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => persistence.promise);
    const sidebarTrigger = screen.getByRole("button", { name: "Toggle Sidebar" });
    await user.click(sidebarTrigger);
    const navigation = screen.getByRole("dialog", { name: "Navigation" });
    const logs = within(navigation).getByRole("button", { name: "Open bucket logs" });

    await user.click(logs);

    expect(navigation).toBeInTheDocument();
    expect(logs).toHaveAttribute("aria-busy", "true");
    expect(logs).toHaveAttribute("aria-disabled", "true");
    expect(within(navigation).getByText("Opening")).toBeInTheDocument();
    expect(
      within(navigation).getByRole("status", { name: "Bucket status: opening" }),
    ).toHaveAttribute("aria-live", "polite");
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("Opening bucket.");

    persistence.reject(new Error("State store unavailable."));
    expect(
      await within(navigation).findByText(
        "Bucket selection failed: State store unavailable. Select the bucket again to retry.",
      ),
    ).toBeInTheDocument();
    expect(
      within(navigation).getByRole("status", { name: "Bucket selection status" }),
    ).toHaveTextContent("Select the bucket again to retry.");
    expect(navigation).toBeInTheDocument();
    expect(logs).not.toHaveAttribute("aria-busy");
    expect(logs).toHaveFocus();

    await user.click(logs);

    await waitFor(() => expect(navigation).not.toBeInTheDocument());
    expect(sidebarTrigger).toHaveFocus();
    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({ bucket: "logs", prefix: "" }),
      ),
    );
  });

  it("dismisses Navigation after accepting a context-menu current-tab action", async () => {
    installOverlayMatchMedia();
    const listPrefix = bucketJsonListPrefix();
    const { user } = await renderBucketSelectionReady({
      api: {
        listBuckets: vi.fn(async () => selectableBuckets("example-backups", "logs")),
        listPrefix,
      },
    });
    await screen.findByText("example-backups.json");
    const sidebarTrigger = screen.getByRole("button", { name: "Toggle Sidebar" });
    await user.click(sidebarTrigger);
    const navigation = screen.getByRole("dialog", { name: "Navigation" });
    const logs = within(navigation).getByRole("button", { name: "Open bucket logs" });

    fireEvent.contextMenu(logs, { clientX: 96, clientY: 220 });
    const menu = await screen.findByRole("menu", { name: "Bucket actions for logs" });
    await user.click(within(menu).getByRole("menuitem", { name: "Open Bucket" }));

    await waitFor(() => expect(navigation).not.toBeInTheDocument());
    expect(sidebarTrigger).toHaveFocus();
    expect(await screen.findByText("logs.json")).toBeInTheDocument();
  });

  it("keeps Navigation open when a direct selection becomes stale", async () => {
    installOverlayMatchMedia();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const persistence = deferred<AppState>();
    const listPrefix = bucketJsonListPrefix();
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const { api, user } = await renderBucketSelectionReady({
      appState: initialState,
      api: {
        listBuckets: vi.fn(async () => selectableBuckets("example-backups", "logs")),
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    await screen.findByText("example-backups.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => persistence.promise);
    await user.click(screen.getByRole("button", { name: "Toggle Sidebar" }));
    const navigation = screen.getByRole("dialog", { name: "Navigation" });
    await user.click(within(navigation).getByRole("button", { name: "Open bucket logs" }));

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => pushSnapshot?.(switchedSnapshot));
    await act(async () => {
      persistence.resolve(switchedSnapshot.state);
      await persistence.promise;
    });

    expect(navigation).toBeInTheDocument();
    expect(
      await within(navigation).findByText(
        "Bucket selection changed. Select the bucket again to open it.",
      ),
    ).toBeInTheDocument();
    expect(
      within(navigation).getByRole("status", { name: "Bucket selection status" }),
    ).toHaveTextContent("Select the bucket again to open it.");
  });

  it("leaves wide pending and failure announcements to Browser status", async () => {
    installDockedMatchMedia();
    const persistence = deferred<AppState>();
    const listPrefix = bucketJsonListPrefix();
    const { api, user } = await renderBucketSelectionReady({
      api: {
        listBuckets: vi.fn(async () => selectableBuckets("example-backups", "logs")),
        listPrefix,
      },
    });
    await screen.findByText("example-backups.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => persistence.promise);

    await user.click(screen.getByRole("button", { name: "Open bucket logs" }));

    const openingStatus = screen.getByLabelText("Bucket status: opening");
    expect(openingStatus).not.toHaveAttribute("aria-live");
    expect(openingStatus).not.toHaveAttribute("role");
    expect(
      within(screen.getByLabelText("Browser status")).getByText("Opening bucket."),
    ).toHaveAttribute("aria-live", "polite");

    persistence.reject(new Error("State store unavailable."));
    await waitFor(() =>
      expect(screen.getByLabelText("Browser status")).toHaveTextContent(
        "Bucket selection failed: State store unavailable. Select the bucket again to retry.",
      ),
    );
    expect(screen.queryByRole("status", { name: "Bucket selection status" })).toBeNull();
  });
});

function installOverlayMatchMedia(): void {
  installSidebarMatchMedia(true);
}

function installDockedMatchMedia(): void {
  installSidebarMatchMedia(false);
}

function installSidebarMatchMedia(overlay: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn((media: string): MediaQueryList => ({
      addEventListener: vi.fn(),
      addListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
      matches: overlay && media === APP_SIDEBAR_OVERLAY_QUERY,
      media,
      onchange: null,
      removeEventListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
}
