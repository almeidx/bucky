/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, BrowseTabState } from "../../../../shared/types.js";
import {
  connectionId,
  getObjectTableScrollElement,
  installAppTestHooks,
  makeSnapshot,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import { trackUnhandledRejections } from "../startup/appStartupFlowTestHelpers.js";
import {
  bucketObjectListPrefix,
  bucketObjectPrefixResult,
  connectionShellTab,
  dbSnapshotsTab,
  logsTab,
  manifestPrefixResult,
  nightlyDbPrefixResult,
  noConnectionShellTab,
  snapshotListenerCapture,
  stateWithRestoredTabs,
  withActiveTab,
  withSwitchedTab,
  type ListPrefix,
  type ListPrefixResult,
} from "./tabActivationFlowTestHelpers.js";

const dbSnapshotsTrigger = "Activate tab s3://db-snapshots/nightly/";
const logsTrigger = "Activate tab s3://logs/archive/";
const staleActivationMessage = "Tab activation changed. Select the tab again to load it.";

async function renderRestoredTabs(options: {
  tabs: BrowseTabState[];
  initialRow: string;
  api?: Partial<BuckyApi>;
}): Promise<{
  api: BuckyApi;
  state: AppState;
  user: ReturnType<typeof userEvent.setup>;
}> {
  const { state } = stateWithRestoredTabs(...options.tabs);
  const { api } = await renderWithMockApi({ appState: state, api: options.api });
  const user = userEvent.setup();

  expect(await screen.findByText(options.initialRow)).toBeInTheDocument();
  await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
  vi.mocked(api.updateTab).mockClear();
  vi.mocked(api.listBuckets).mockClear();
  vi.mocked(api.listPrefix).mockClear();

  return { api, state, user };
}

describe("tab activation flow", () => {
  installAppTestHooks();

  describe("restored tab loading", () => {
    it("loads a restored background tab when it is focused", async () => {
      const secondTab = dbSnapshotsTab();
      const listPrefix = vi.fn<ListPrefix>(async (request) =>
        request.bucket === "db-snapshots" ? nightlyDbPrefixResult() : manifestPrefixResult(),
      );
      const { api, user } = await renderRestoredTabs({
        tabs: [secondTab],
        initialRow: "manifest.json",
        api: { listPrefix },
      });

      await user.click(screen.getByLabelText(dbSnapshotsTrigger));

      await waitFor(() => expect(api.updateTab).toHaveBeenCalledWith(secondTab));
      await waitFor(() =>
        expect(listPrefix).toHaveBeenLastCalledWith(
          expect.objectContaining({
            connectionId,
            bucket: "db-snapshots",
            prefix: "nightly/",
          }),
        ),
      );
      expect(listPrefix).toHaveBeenCalledTimes(1);
      expect(await screen.findByText("db.sql")).toBeInTheDocument();
      expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
      expect(screen.getByRole("tab", { name: dbSnapshotsTrigger })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });

    it("keeps the current tab stable while persistence is pending, then clears stale rows", async () => {
      const activation = Promise.withResolvers<AppState>();
      const activatedPrefix = Promise.withResolvers<ListPrefixResult>();
      const targetTab = dbSnapshotsTab();
      const listPrefix = bucketObjectListPrefix();
      listPrefix.mockImplementation(async (request) =>
        request.bucket === targetTab.bucket
          ? activatedPrefix.promise
          : bucketObjectPrefixResult(request),
      );
      const { api, state, user } = await renderRestoredTabs({
        tabs: [targetTab],
        initialRow: "example-backups.txt",
        api: { listPrefix },
      });
      vi.mocked(api.updateTab).mockImplementationOnce(() => activation.promise);

      const currentTrigger = screen.getByRole("tab", {
        name: "Activate tab s3://example-backups/",
      });
      const targetTrigger = screen.getByRole("tab", { name: dbSnapshotsTrigger });
      await user.click(targetTrigger);

      expect(targetTrigger).toHaveFocus();
      expect(targetTrigger).toHaveAttribute("aria-busy", "true");
      expect(targetTrigger).toHaveAttribute("aria-selected", "false");
      expect(currentTrigger).toHaveAttribute("aria-selected", "true");
      expect(screen.getByText("example-backups.txt")).toBeInTheDocument();

      await act(async () => {
        activation.resolve(withActiveTab(state, targetTab));
        await activation.promise;
      });

      await waitFor(() => expect(targetTrigger).toHaveAttribute("aria-selected", "true"));
      expect(targetTrigger).toHaveAttribute("aria-busy", "true");
      expect(targetTrigger).toHaveFocus();
      expect(screen.queryByText("example-backups.txt")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Browser status")).toHaveTextContent("Loading items");
      expect(screen.getByLabelText("Browser status")).not.toHaveTextContent("5 items");
      expect(screen.queryByText("Filtering all 5 rows")).not.toBeInTheDocument();
      expect(screen.getByText("0 loaded")).toBeInTheDocument();

      await act(async () => {
        activatedPrefix.resolve(
          bucketObjectPrefixResult({
            connectionId: targetTab.connectionId!,
            bucket: targetTab.bucket!,
            prefix: targetTab.prefix,
            requestId: "tab-activation",
          }),
        );
        await activatedPrefix.promise;
      });

      expect(await screen.findByText("db-snapshots.txt")).toBeInTheDocument();
      await waitFor(() => expect(targetTrigger).not.toHaveAttribute("aria-busy"));
      expect(targetTrigger).toHaveFocus();
    });
  });

  describe("shell tab activation", () => {
    const shellCases = [
      {
        name: "connection shell",
        makeTab: connectionShellTab,
        emptyState: "Choose a bucket from Navigation to browse its objects.",
        bucketNavigation: "visible",
        listBucketsLastCall: [connectionId],
      },
      {
        name: "no-connection shell",
        makeTab: noConnectionShellTab,
        emptyState: "Choose a connection.",
        bucketNavigation: "hidden",
        listBucketsLastCall: undefined,
      },
    ] as const;

    it.each(shellCases)(
      "focuses a restored $name without showing stale rows",
      async ({ makeTab, emptyState, bucketNavigation, listBucketsLastCall }) => {
        const shellTab = makeTab();
        const { api, user } = await renderRestoredTabs({
          tabs: [shellTab],
          initialRow: "manifest.json",
        });
        expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();

        await user.click(screen.getByLabelText("Activate tab New tab"));

        await waitFor(() => expect(api.updateTab).toHaveBeenCalledWith(shellTab));
        const objectList = screen.getByLabelText("Object list");
        expect(within(objectList).queryByText("manifest.json")).not.toBeInTheDocument();
        expect(
          within(getObjectTableScrollElement(objectList)).getByText(emptyState),
        ).toBeInTheDocument();
        expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
        expect(screen.queryByRole("button", { name: "Refresh to load" })).not.toBeInTheDocument();
        expect(api.listPrefix).not.toHaveBeenCalled();
        expect(
          screen.queryByLabelText("Open bucket example-backups") === null ? "hidden" : "visible",
        ).toBe(bucketNavigation);
        await waitFor(() =>
          expect(vi.mocked(api.listBuckets).mock.lastCall).toEqual(listBucketsLastCall),
        );
      },
    );
  });

  describe("stale and superseded activations", () => {
    it("does not load activated tabs after active tab changes during activation", async () => {
      const tabActivation = Promise.withResolvers<AppState>();
      const secondTab = dbSnapshotsTab();
      const thirdTab = logsTab();
      const listPrefix = bucketObjectListPrefix();
      const snapshots = snapshotListenerCapture();
      const { api, state, user } = await renderRestoredTabs({
        tabs: [secondTab],
        initialRow: "example-backups.txt",
        api: { listPrefix, onSnapshotChanged: snapshots.onSnapshotChanged },
      });
      vi.mocked(api.updateTab).mockImplementationOnce(() => tabActivation.promise);

      await user.click(screen.getByLabelText(dbSnapshotsTrigger));

      await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(secondTab));
      await waitFor(() => expect(snapshots.captured).toBe(true));
      act(() => {
        snapshots.push(makeSnapshot(withSwitchedTab(state, thirdTab)));
      });
      await act(async () => {
        tabActivation.resolve(withActiveTab(state, secondTab));
        await tabActivation.promise;
      });

      expect(await screen.findByText(staleActivationMessage)).toBeInTheDocument();
      expect(listPrefix).not.toHaveBeenCalled();
      expect(screen.queryByText("db-snapshots.txt")).not.toBeInTheDocument();
    });

    it("does not render activated tab rows after active tab changes during activation load", async () => {
      const activatedPrefix = Promise.withResolvers<ListPrefixResult>();
      const secondTab = dbSnapshotsTab();
      const thirdTab = logsTab();
      const listPrefix = vi.fn<ListPrefix>(async (request) =>
        request.bucket === "db-snapshots"
          ? activatedPrefix.promise
          : bucketObjectPrefixResult(request),
      );
      const snapshots = snapshotListenerCapture();
      const { api, state, user } = await renderRestoredTabs({
        tabs: [secondTab],
        initialRow: "example-backups.txt",
        api: { listPrefix, onSnapshotChanged: snapshots.onSnapshotChanged },
      });

      await user.click(screen.getByLabelText(dbSnapshotsTrigger));

      await waitFor(() =>
        expect(listPrefix).toHaveBeenLastCalledWith(
          expect.objectContaining({
            connectionId,
            bucket: "db-snapshots",
            prefix: "nightly/",
          }),
        ),
      );
      await waitFor(() => expect(snapshots.captured).toBe(true));
      act(() => {
        snapshots.push(makeSnapshot(withSwitchedTab(state, thirdTab)));
      });
      await act(async () => {
        activatedPrefix.resolve(nightlyDbPrefixResult());
        await activatedPrefix.promise;
      });

      expect((await screen.findAllByText(staleActivationMessage)).length).toBeGreaterThan(0);
      expect(screen.queryByText("db.sql")).not.toBeInTheDocument();
      expect(api.updateTab).toHaveBeenCalledTimes(1);
    });

    it("ignores older tab activation responses after a newer activation starts", async () => {
      const firstActivation = Promise.withResolvers<AppState>();
      const secondTab = dbSnapshotsTab();
      const thirdTab = logsTab();
      const listPrefix = bucketObjectListPrefix();
      const { api, state, user } = await renderRestoredTabs({
        tabs: [secondTab, thirdTab],
        initialRow: "example-backups.txt",
        api: { listPrefix },
      });
      vi.mocked(api.updateTab).mockImplementationOnce(() => firstActivation.promise);

      await user.click(screen.getByLabelText(dbSnapshotsTrigger));
      await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(secondTab));

      await user.click(screen.getByLabelText(logsTrigger));
      await waitFor(() => expect(api.updateTab).toHaveBeenCalledWith(thirdTab));
      await waitFor(() =>
        expect(listPrefix).toHaveBeenCalledWith(
          expect.objectContaining({
            bucket: "logs",
            prefix: "archive/",
          }),
        ),
      );
      expect(await screen.findByText("logs.txt")).toBeInTheDocument();

      await act(async () => {
        firstActivation.resolve(withActiveTab(state, secondTab));
        await firstActivation.promise;
      });

      expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
      expect(screen.getByText("logs.txt")).toBeInTheDocument();
      expect(screen.queryByText("db-snapshots.txt")).not.toBeInTheDocument();
      expect(listPrefix).not.toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: "db-snapshots",
        }),
      );
    });

    it("ignores an older activation failure after a newer activation succeeds", async () => {
      const firstActivation = Promise.withResolvers<AppState>();
      const secondTab = dbSnapshotsTab();
      const thirdTab = logsTab();
      const listPrefix = bucketObjectListPrefix();
      const { api, user } = await renderRestoredTabs({
        tabs: [secondTab, thirdTab],
        initialRow: "example-backups.txt",
        api: { listPrefix },
      });
      vi.mocked(api.updateTab).mockImplementationOnce(() => firstActivation.promise);

      await user.click(screen.getByLabelText(dbSnapshotsTrigger));
      await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(secondTab));
      await user.click(screen.getByLabelText(logsTrigger));
      expect(await screen.findByText("logs.txt")).toBeInTheDocument();

      await act(async () => {
        firstActivation.reject(new Error("Older persistence failed."));
        await firstActivation.promise.catch(() => undefined);
      });

      expect(screen.getByText("logs.txt")).toBeInTheDocument();
      expect(
        screen.queryByText("Activate tab failed: Older persistence failed."),
      ).not.toBeInTheDocument();
      expect(screen.getByLabelText("Browser status")).toHaveTextContent("End of prefix.");
    });
  });

  describe("activation failure", () => {
    it("surfaces failed tab activation without unhandled rejection", async () => {
      const secondTab = dbSnapshotsTab();
      const listPrefix = bucketObjectListPrefix();
      const { api, user } = await renderRestoredTabs({
        tabs: [secondTab],
        initialRow: "example-backups.txt",
        api: { listPrefix },
      });
      vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
      const rejections = trackUnhandledRejections();
      try {
        await user.click(screen.getByLabelText(dbSnapshotsTrigger));

        await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(secondTab));
        expect(api.updateTab).toHaveBeenCalledTimes(1);
        expect(
          screen.getAllByText("Activate tab failed: State store unavailable.").length,
        ).toBeGreaterThan(0);
        expect(screen.getByText("example-backups.txt")).toBeInTheDocument();
        expect(screen.queryByText("db-snapshots.txt")).not.toBeInTheDocument();
        expect(api.listPrefix).not.toHaveBeenCalled();
        await nextTick();
        expect(rejections.unhandled).toEqual([]);
      } finally {
        rejections.stop();
      }
    });
  });
});
