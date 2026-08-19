/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AppState } from "../../../../shared/types.js";
import { APP_SIDEBAR_OVERLAY_QUERY } from "../../components/app/useResponsiveAppSidebar.js";
import {
  deferred,
  installAppTestHooks,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  archiveBuckets,
  archiveConnectionId,
  primaryBuckets,
  selectedArchiveConnectionState,
  twoConnectionConfig,
  type BucketListResult,
} from "./connectionSelectionFlowTestHelpers.js";

describe("responsive connection selection flow", () => {
  installAppTestHooks();

  it("keeps pending, discovery failure, retry, and bucket handoff visible in Navigation", async () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn((media: string): MediaQueryList => ({
        addEventListener: vi.fn(),
        addListener: vi.fn(),
        dispatchEvent: vi.fn(() => true),
        matches: media === APP_SIDEBAR_OVERLAY_QUERY,
        media,
        onchange: null,
        removeEventListener: vi.fn(),
        removeListener: vi.fn(),
      })),
    });
    const initialState = makeState();
    const switchPersistence = deferred<AppState>();
    const firstArchiveDiscovery = deferred<BucketListResult>();
    let archiveDiscoveryCount = 0;
    const listBuckets = vi.fn(async (connectionId) => {
      if (connectionId !== archiveConnectionId) {
        return primaryBuckets();
      }
      archiveDiscoveryCount += 1;
      return archiveDiscoveryCount === 1 ? firstArchiveDiscovery.promise : archiveBuckets();
    });
    const { api } = await renderWithMockApi({
      appState: initialState,
      config: { connections: twoConnectionConfig() },
      api: { listBuckets },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => switchPersistence.promise);
    const sidebarTrigger = screen.getByRole("button", { name: "Toggle Sidebar" });
    await user.click(sidebarTrigger);
    const navigation = screen.getByRole("dialog", { name: "Navigation" });
    const archiveConnection = within(navigation).getByRole("button", {
      name: "Select connection Archive Account",
    });
    await user.click(archiveConnection);

    expect(navigation).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalledOnce());
    expect(await within(navigation).findByText("Switching")).toBeInTheDocument();
    expect(archiveConnection).toHaveAttribute("aria-busy", "true");
    expect(within(archiveConnection).getByRole("status")).toHaveTextContent("Switching");
    expect(screen.getByText("manifest.json")).toBeInTheDocument();

    switchPersistence.resolve(selectedArchiveConnectionState(initialState));
    expect(await within(navigation).findByText("Loading buckets.")).toBeInTheDocument();
    expect(archiveConnection).not.toHaveAttribute("aria-busy", "true");

    firstArchiveDiscovery.reject(new Error("Bucket discovery denied."));
    const failure = await within(navigation).findByRole("alert");
    expect(within(failure).getByText("Bucket discovery failed")).toBeInTheDocument();
    expect(within(failure).getByText("Bucket discovery denied.")).toBeInTheDocument();
    await user.click(within(failure).getByRole("button", { name: "Retry bucket refresh" }));

    const archiveBucket = await within(navigation).findByRole("button", {
      name: "Open bucket archive",
    });
    await user.click(archiveBucket);

    await waitFor(() => expect(navigation).not.toBeInTheDocument());
    expect(sidebarTrigger).toHaveFocus();
    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({ bucket: "archive", connectionId: archiveConnectionId }),
      ),
    );
  });
});
