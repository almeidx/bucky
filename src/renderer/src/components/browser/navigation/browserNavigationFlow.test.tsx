/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState } from "../../../../../shared/types.js";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  captureUnhandledRejections,
  flushUnhandledRejections,
} from "./browserHistoryNavigationPersistenceFlowTestHelpers.js";
import {
  parentNavigationListPrefix,
  parentNavigationResult,
  parentNavigationState,
  parentNavigationTargetState,
  renderParentNavigationWithSnapshotControl,
  type ListPrefix,
  type ListPrefixMock,
  type ListPrefixResult,
} from "./browserNavigationFlowTestHelpers.js";

interface NavigationPersistenceCase {
  label: string;
  prepare(): Promise<{ api: BuckyApi; listPrefix: ListPrefixMock }>;
  trigger(user: UserEvent): Promise<void>;
  expectedTab: Record<string, unknown>;
  expectedPath: string;
  visibleRow: string;
}

const persistenceFailureCases: NavigationPersistenceCase[] = [
  {
    label: "toolbar Up",
    async prepare() {
      const listPrefix = parentNavigationListPrefix();
      const { api } = await renderWithMockApi({
        appState: parentNavigationState(),
        api: { listPrefix },
      });
      await waitFor(() =>
        expect(listPrefix).toHaveBeenCalledWith(
          expect.objectContaining({ prefix: "configs/database/" }),
        ),
      );
      return { api, listPrefix };
    },
    async trigger(user) {
      await user.click(screen.getByLabelText("Up"));
    },
    expectedTab: { prefix: "configs/", sort: undefined, selectedKeys: [] },
    expectedPath: "configs/database/",
    visibleRow: "configs/database/item.json",
  },
  {
    label: "prefix double-click",
    async prepare() {
      const { api } = await renderWithMockApi();
      await screen.findByText("configs");
      return { api, listPrefix: vi.mocked(api.listPrefix) };
    },
    async trigger() {
      fireEvent.doubleClick(screen.getByText("configs"));
    },
    expectedTab: {
      prefix: "configs/",
      historyBack: [
        expect.objectContaining({ connectionId, bucket: "example-backups", prefix: "" }),
      ],
    },
    expectedPath: "",
    visibleRow: "manifest.json",
  },
];

describe("browser navigation flow", () => {
  installAppTestHooks();

  it("navigates to the parent prefix from the toolbar Up button", async () => {
    const listPrefix = parentNavigationListPrefix();
    const state = parentNavigationState();
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({ prefix: "configs/database/" }),
      ),
    );
    const upButton = screen.getByLabelText("Up");
    expect(upButton).toBeEnabled();

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    await user.click(upButton);

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "configs/",
          sort: undefined,
          selectedKeys: [],
          loaded: true,
        }),
      ),
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
  });

  it("keeps the toolbar Up button disabled at bucket root", async () => {
    await renderWithMockApi();

    await screen.findByText("manifest.json");

    expect(screen.getByLabelText("Up")).toHaveAttribute("aria-disabled", "true");
  });

  it.each(persistenceFailureCases)(
    "surfaces $label persistence failures without loading the target prefix",
    async ({ prepare, trigger, expectedTab, expectedPath, visibleRow }) => {
      const { api, listPrefix } = await prepare();
      const user = userEvent.setup();
      vi.mocked(api.updateTab).mockClear();
      listPrefix.mockClear();
      vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
      const rejections = captureUnhandledRejections();
      try {
        await trigger(user);

        await waitFor(() =>
          expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining(expectedTab)),
        );
        expect(
          screen.getAllByText("Navigation update failed: State store unavailable.").length,
        ).toBeGreaterThan(0);
        expect(screen.getByLabelText("Path or S3 URI")).toHaveValue(expectedPath);
        expect(
          within(screen.getByRole("grid", { name: "Object list" })).getByText(visibleRow),
        ).toBeInTheDocument();
        expect(listPrefix).not.toHaveBeenCalled();
        await flushUnhandledRejections();
        expect(rejections.unhandled).toEqual([]);
      } finally {
        rejections.dispose();
      }
    },
  );

  it("does not render parent prefix rows after active tab changes during navigation load", async () => {
    const parentPrefix = Promise.withResolvers<ListPrefixResult>();
    const listPrefix = vi.fn<ListPrefix>(async (request) => {
      if (request.prefix === "configs/") {
        return parentPrefix.promise;
      }
      return parentNavigationResult(request);
    });
    const state = parentNavigationState("configs/database/database-item.json");
    const { api, switchActiveTab } = await renderParentNavigationWithSnapshotControl(
      state,
      listPrefix,
    );
    const user = userEvent.setup();

    await user.click(screen.getByLabelText("Up"));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(expect.objectContaining({ prefix: "configs/" })),
    );
    vi.mocked(api.updateTab).mockClear();
    switchActiveTab();
    await act(async () => {
      parentPrefix.resolve({
        bucket: "example-backups",
        prefix: "configs/",
        rows: [
          {
            id: "object:configs/parent-item.json",
            type: "object",
            key: "configs/parent-item.json",
            displayName: "parent-item.json",
            size: 256,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      });
      await parentPrefix.promise;
    });

    expect(
      await screen.findByText("Navigation context changed. Repeat the navigation to continue."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(screen.queryByText("parent-item.json")).not.toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
  });

  it("does not load parent prefixes after active tab changes during navigation persistence", async () => {
    const navigationUpdate = Promise.withResolvers<AppState>();
    const listPrefix = parentNavigationListPrefix();
    const state = parentNavigationState();
    const targetState = parentNavigationTargetState(state);
    const { api, switchActiveTab } = await renderParentNavigationWithSnapshotControl(
      state,
      listPrefix,
    );
    const user = userEvent.setup();
    vi.mocked(api.updateTab).mockImplementationOnce(() => navigationUpdate.promise);

    await user.click(screen.getByLabelText("Up"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "configs/",
          sort: undefined,
          selectedKeys: [],
        }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledTimes(1);
    switchActiveTab();
    await act(async () => {
      navigationUpdate.resolve(targetState);
      await navigationUpdate.promise;
    });

    expect(
      await screen.findByText("Navigation context changed. Repeat the navigation to continue."),
    ).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.queryByText("configs/item.json")).not.toBeInTheDocument();
    expect(screen.queryByText(/Navigation update failed:/u)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });
});
