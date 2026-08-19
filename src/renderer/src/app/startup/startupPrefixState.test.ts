import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  STALE_STARTUP_PREFIX_ACTIVATION_STATUS,
  STARTUP_PREFIX_REFRESH_TO_LOAD_STATUS,
  staleStartupPrefixObjectPage,
  startupPrefixRefreshToLoadObjectPage,
  startupRegionMismatchDialogState,
} from "./startupPrefixState.js";
import {
  isStartupPrefixSourceActive,
  isStartupPrefixSourceActiveInState,
  showStaleStartupPrefixStatus,
  startupPrefixSourceFromTab,
} from "./startupPrefixActivationGuards.js";
import {
  connection,
  connectionId,
  objectPage,
  regionError,
  snapshot,
  tab,
} from "./startupPrefixStateTestHelpers.js";
import { stateWithTab } from "./startupPrefixRunnerTestFixtures.js";

describe("startup prefix state", () => {
  describe("region mismatch dialog state", () => {
    it("builds startup region mismatch dialog state for adoptable errors", () => {
      const active = tab();
      const dialog = startupRegionMismatchDialogState({
        active,
        error: regionError,
        snapshot: snapshot([connection()]),
      });

      expect(dialog).toEqual({
        kind: "region-mismatch",
        connectionId,
        bucket: "example-backups",
        currentRegion: "us-east-1",
        correctRegion: "eu-west-1",
        retryTab: active,
      });
      expect(dialog?.retryTab).toBe(active);
      expect(dialog).not.toHaveProperty("objectPageStatus");
    });

    it("uses remembered bucket regions when building startup region mismatch dialogs", () => {
      expect(
        startupRegionMismatchDialogState({
          active: tab({ bucket: "archive-bucket" }),
          error: regionError,
          snapshot: snapshot([
            connection({
              bucketRegions: { "archive-bucket": "us-west-1" },
            }),
          ]),
        }),
      ).toEqual({
        kind: "region-mismatch",
        connectionId,
        bucket: "archive-bucket",
        currentRegion: "us-west-1",
        correctRegion: "eu-west-1",
        retryTab: tab({ bucket: "archive-bucket" }),
      });
    });

    it.each([
      {
        reason: "the error is not a region mismatch",
        active: tab(),
        error: { ...regionError, category: "network" },
        connections: [connection()],
      },
      {
        reason: "the detected region is blank",
        active: tab(),
        error: { ...regionError, correctRegion: "   " },
        connections: [connection()],
      },
      {
        reason: "the tab has no connection",
        active: tab({ connectionId: undefined }),
        error: regionError,
        connections: [connection()],
      },
      {
        reason: "the tab connection is unknown",
        active: tab({ connectionId: "missing-connection" as ConnectionId }),
        error: regionError,
        connections: [connection()],
      },
      {
        reason: "the tab has no bucket",
        active: tab({ bucket: undefined }),
        error: regionError,
        connections: [connection()],
      },
      {
        reason: "the remembered bucket region already matches",
        active: tab(),
        error: regionError,
        connections: [connection({ bucketRegions: { "example-backups": "eu-west-1" } })],
      },
      {
        reason: "the provider ignores regions",
        active: tab(),
        error: regionError,
        connections: [connection({ provider: "cloudflare-r2", region: "auto" })],
      },
      {
        reason: "the provider is region-agnostic minio",
        active: tab(),
        error: regionError,
        connections: [connection({ provider: "minio", region: "us-east-1" })],
      },
    ])(
      "suppresses startup region mismatch dialogs when $reason",
      ({ active, error, connections }) => {
        expect(
          startupRegionMismatchDialogState({
            active,
            error,
            snapshot: snapshot(connections),
          }),
        ).toBeUndefined();
      },
    );
  });

  describe("object-page state", () => {
    it("builds stale activation and refresh-to-load object pages without dropping rows", () => {
      const page = objectPage();
      const stalePage = staleStartupPrefixObjectPage(page);
      const refreshPage = startupPrefixRefreshToLoadObjectPage(page);

      expect(stalePage).not.toBe(page);
      expect(refreshPage).not.toBe(page);
      expect(page).toMatchObject({
        loading: true,
        status: "Loading prefix.",
      });
      expect(stalePage).toEqual({
        ...page,
        loading: false,
        status: STALE_STARTUP_PREFIX_ACTIVATION_STATUS,
      });
      expect(refreshPage).toEqual({
        ...page,
        loading: false,
        status: STARTUP_PREFIX_REFRESH_TO_LOAD_STATUS,
      });
    });
  });

  describe("activation guards", () => {
    it("derives startup sources from active bucket tabs", () => {
      expect(startupPrefixSourceFromTab(tab())).toEqual({
        tabId: "tab-1",
        connectionId: "connection-1",
        bucket: "example-backups",
        prefix: "logs/",
      });
      expect(startupPrefixSourceFromTab(tab({ bucket: undefined }))).toBeUndefined();
      expect(startupPrefixSourceFromTab(tab({ connectionId: undefined }))).toBeUndefined();
    });

    it("checks source freshness against the latest active tab and persisted state", () => {
      const source = startupPrefixSourceFromTab(tab());
      const latestActiveTab = vi.fn<() => BrowseTabState>(() => tab());
      const next = snapshot([connection()]);

      expect(isStartupPrefixSourceActive(latestActiveTab, undefined)).toBe(true);
      expect(isStartupPrefixSourceActive(latestActiveTab, source)).toBe(true);
      latestActiveTab.mockReturnValue(tab({ prefix: "archive/" }));
      expect(isStartupPrefixSourceActive(latestActiveTab, source)).toBe(false);
      expect(isStartupPrefixSourceActiveInState(stateWithTab(next, tab()), source)).toBe(true);
      expect(
        isStartupPrefixSourceActiveInState(stateWithTab(next, tab({ prefix: "archive/" })), source),
      ).toBe(false);
    });

    it("writes stale startup prefix status without dropping the existing page", () => {
      let page = objectPage();
      const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
        page = typeof update === "function" ? update(page) : update;
      });

      showStaleStartupPrefixStatus({ setObjectPage });

      expect(page).toEqual({
        ...objectPage(),
        loading: false,
        status: "Tab activation changed. Select the tab again to load it.",
      });
    });
  });
});
