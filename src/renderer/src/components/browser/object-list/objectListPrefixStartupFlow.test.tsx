/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState } from "../../../../../shared/types.js";
import {
  installAppTestHooks,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  prefixResult,
  startupRow,
  type ListPrefixResult,
} from "./objectListPrefixListingFlowTestHelpers.js";
import {
  lateStartupPrefixResult,
  startCancelableStartupPrefix,
} from "./objectListPrefixStartupCancellationFlowTestHelpers.js";
import {
  renderWithSnapshotSwitch,
  tabActivationChangedMessage,
} from "./objectListSnapshotSwitchTestHelpers.js";

installAppTestHooks();

type StartupDeferred = PromiseWithResolvers<ListPrefixResult>;

const staleStartupCases = [
  {
    name: "does not render startup prefix rows after active tab changes while loading",
    clearUpdateTabBeforeSwitch: true,
    settle: async (firstPage: StartupDeferred) => {
      firstPage.resolve(prefixResult([startupRow("late-startup.txt")]));
      await firstPage.promise;
    },
    absentTexts: ["late-startup.txt"],
  },
  {
    name: "does not surface startup prefix failures after active tab changes while loading",
    clearUpdateTabBeforeSwitch: false,
    settle: async (firstPage: StartupDeferred) => {
      firstPage.reject(new Error("Late startup prefix failure."));
      await firstPage.promise.catch(() => undefined);
    },
    absentTexts: ["Refresh to load.", "Late startup prefix failure."],
  },
] as const;

describe("object list prefix startup failure flow", () => {
  it("falls back to refresh affordance when active-tab startup load fails", async () => {
    let attempts = 0;
    const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error("Provider offline");
      }
      return prefixResult([startupRow("manifest.json", 3481)]);
    });
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findAllByText("Refresh to load.")).toHaveLength(2);
    const refreshButton = screen.getByRole("button", { name: "Refresh to load" });
    expect(screen.queryByText("Provider offline")).not.toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(1);
    expect(api.updateTab).not.toHaveBeenCalled();

    await user.click(refreshButton);

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ loaded: true })),
    );
  });
});

describe("object list startup prefix active-tab guards", () => {
  it.each(staleStartupCases)(
    "$name",
    async ({ absentTexts, clearUpdateTabBeforeSwitch, settle }) => {
      const firstPage = Promise.withResolvers<ListPrefixResult>();
      const listPrefix = vi.fn<BuckyApi["listPrefix"]>(() => firstPage.promise);
      const { api, switchActiveTab } = await renderWithSnapshotSwitch({ listPrefix });

      await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
      if (clearUpdateTabBeforeSwitch) {
        vi.mocked(api.updateTab).mockClear();
      }

      await switchActiveTab();
      await act(async () => {
        await settle(firstPage);
      });

      expect(await screen.findAllByText(tabActivationChangedMessage)).not.toHaveLength(0);
      expect(api.updateTab).not.toHaveBeenCalled();
      for (const text of absentTexts) {
        expect(screen.queryByText(text)).not.toBeInTheDocument();
      }
      expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    },
  );

  it("does not apply startup prefix state after active tab changes during persistence", async () => {
    const firstPage = Promise.withResolvers<ListPrefixResult>();
    const persistedState = Promise.withResolvers<AppState>();
    const listPrefix = vi.fn<BuckyApi["listPrefix"]>(() => firstPage.promise);
    const updateTab = vi.fn<BuckyApi["updateTab"]>(() => persistedState.promise);
    const { initialState, switchActiveTab } = await renderWithSnapshotSwitch({
      listPrefix,
      updateTab,
    });

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
    await act(async () => {
      firstPage.resolve(prefixResult([startupRow("persisted-late-startup.txt")]));
      await firstPage.promise;
    });
    await waitFor(() =>
      expect(updateTab).toHaveBeenCalledWith(expect.objectContaining({ loaded: true })),
    );

    await switchActiveTab();
    await act(async () => {
      persistedState.resolve({
        ...initialState,
        tabs: [
          {
            ...initialState.tabs[0]!,
            loaded: true,
          },
        ],
      });
      await persistedState.promise;
    });

    expect(await screen.findAllByText(tabActivationChangedMessage)).not.toHaveLength(0);
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });
});

describe("object list startup prefix refresh races", () => {
  it("does not surface startup prefix persistence failures after a newer refresh starts", async () => {
    const startupPage = Promise.withResolvers<ListPrefixResult>();
    const refreshPage = Promise.withResolvers<ListPrefixResult>();
    const startupState = Promise.withResolvers<AppState>();
    const initialState = makeState();
    const listPrefix = vi
      .fn<BuckyApi["listPrefix"]>()
      .mockImplementationOnce(() => startupPage.promise)
      .mockImplementationOnce(() => refreshPage.promise);
    const updateTab = vi
      .fn<BuckyApi["updateTab"]>()
      .mockImplementationOnce(() => startupState.promise)
      .mockResolvedValue(initialState);
    await renderWithMockApi({
      appState: initialState,
      api: { listPrefix, updateTab },
    });
    const user = userEvent.setup();

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
    await act(async () => {
      startupPage.resolve(prefixResult([startupRow("startup-visible.txt")]));
      await startupPage.promise;
    });
    await waitFor(() => expect(updateTab).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("startup-visible.txt")).toBeInTheDocument();

    const refreshButton = screen.getByRole("button", { name: "Refresh objects" });
    expect(refreshButton).toHaveAttribute("aria-disabled", "false");
    expect(refreshButton.querySelector('[data-slot="spinner"]')).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await user.click(refreshButton);
    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    await act(async () => {
      startupState.reject(new Error("State store unavailable."));
      await startupState.promise.catch(() => undefined);
    });

    expect(screen.queryByText("Refresh state update failed: State store unavailable.")).toBeNull();
    expect(screen.getByText("Refreshing objects.")).toBeInTheDocument();
  });
});

describe("object list startup prefix unmount guard", () => {
  it("does not update the object page store after unmounting during startup prefix listing", async () => {
    const updateTab = vi.fn<BuckyApi["updateTab"]>(async () => makeState({ loaded: true }));
    const { startupPage } = await startCancelableStartupPrefix({ updateTab });
    const { INITIAL_OBJECT_PAGE_STATE, objectPageStore } =
      await import("../../../state/objectPageStore.js");

    await waitFor(() => expect(objectPageStore.state.loading).toBe(true));

    cleanup();
    expect(objectPageStore.state).toEqual(INITIAL_OBJECT_PAGE_STATE);

    await act(async () => {
      startupPage.resolve(lateStartupPrefixResult("late-after-unmount.txt"));
      await startupPage.promise;
      await nextTick();
    });

    expect(objectPageStore.state).toEqual(INITIAL_OBJECT_PAGE_STATE);
    expect(updateTab).not.toHaveBeenCalled();
  });
});
