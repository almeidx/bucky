/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { type Mock, describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, ConnectionId, RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  USE_DETECTED_BUCKET_REGION_LABEL,
  expectNoRegionAdoptionPrompt,
  findRegionAdoptionPrompt,
  makeRegionMismatchError,
} from "./bucketRegionAdoptionFlowTestHelpers.js";

type Connection = RendererSnapshot["config"]["connections"][number];

function makeConnection(overrides: Partial<Connection> = {}): Connection {
  return { ...makeSnapshot(makeState()).config.connections[0]!, ...overrides };
}

function makeEmptyPrefixResult(): Awaited<ReturnType<BuckyApi["listPrefix"]>> {
  return {
    bucket: "example-backups",
    prefix: "",
    rows: [],
    isTruncated: false,
    loadedCount: 0,
    statusMessage: "End of prefix.",
  };
}

async function adoptRegionThenSwitchActiveTab(options: {
  listPrefix: Mock;
  rememberedRegion: PromiseWithResolvers<RendererSnapshot>;
}): Promise<{ api: BuckyApi; initialState: AppState }> {
  let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
  const initialState = makeState();
  const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
  const { api } = await renderWithMockApi({
    appState: initialState,
    api: {
      listPrefix: options.listPrefix,
      onSnapshotChanged: vi.fn((callback) => {
        pushSnapshot = callback;
        return () => undefined;
      }),
      rememberBucketRegion: vi.fn(() => options.rememberedRegion.promise),
    },
  });
  const user = userEvent.setup();

  expect(await findRegionAdoptionPrompt()).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: USE_DETECTED_BUCKET_REGION_LABEL }));

  await waitFor(() =>
    expect(api.rememberBucketRegion).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "eu-west-1",
    ),
  );
  await waitFor(() => expect(pushSnapshot).toBeDefined());
  act(() => {
    pushSnapshot?.(switchedSnapshot);
  });

  return { api, initialState };
}

const promptRetryCases: {
  label: string;
  buildApi: (failing: Mock) => Partial<BuckyApi>;
  start?: (user: ReturnType<typeof userEvent.setup>) => Promise<void>;
}[] = [
  {
    label: "a direct path retry",
    buildApi: (failing) => ({ directJump: failing }),
    start: async (user) => {
      await screen.findByText("manifest.json");
      await user.type(
        screen.getByLabelText("Path or S3 URI"),
        "s3://reports/archive/report.csv{Enter}",
      );
    },
  },
  {
    label: "a prefix retry",
    buildApi: (failing) => ({ listPrefix: failing }),
  },
];

describe("bucket region adoption flow", () => {
  installAppTestHooks();

  it("prompts to adopt a detected bucket region and retries direct S3 URI path jumps", async () => {
    const user = userEvent.setup();
    const regionError = makeRegionMismatchError();
    const retriedJump = Promise.withResolvers<Awaited<ReturnType<BuckyApi["directJump"]>>>();
    const directJump = vi
      .fn()
      .mockRejectedValueOnce(regionError)
      .mockImplementationOnce(() => retriedJump.promise);
    const retriedResult = {
      bucket: "reports",
      prefix: "archive/",
      selectedKey: "archive/report.csv",
      treatedAs: "object" as const,
      rows: {
        bucket: "reports",
        prefix: "archive/",
        rows: [
          {
            id: "object:archive/report.csv",
            type: "object" as const,
            key: "archive/report.csv",
            displayName: "report.csv",
            size: 256,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    };
    const listBuckets = vi.fn(async () => [
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      { name: "reports", status: "verified" as const, manuallyPinned: true },
    ]);
    const { api } = await renderWithMockApi({ api: { directJump, listBuckets } });
    await screen.findByText("manifest.json");

    const pathInput = screen.getByLabelText("Path or S3 URI");
    await user.type(pathInput, "s3://reports/archive/report.csv");
    await user.click(screen.getByRole("button", { name: "Go to location" }));

    expect(await findRegionAdoptionPrompt()).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: USE_DETECTED_BUCKET_REGION_LABEL }));

    await waitFor(() =>
      expect(api.rememberBucketRegion).toHaveBeenCalledWith(connectionId, "reports", "eu-west-1"),
    );
    await waitFor(() => expect(directJump).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(pathInput).toHaveFocus());
    expect(screen.getByRole("button", { name: "Go to location" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(screen.getAllByText("Resolving path.")).toHaveLength(1);
    expect(directJump).toHaveBeenLastCalledWith(
      connectionId,
      "example-backups",
      "s3://reports/archive/report.csv",
    );
    retriedJump.resolve(retriedResult);
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "reports",
          prefix: "archive/",
          selectedKeys: ["archive/report.csv"],
        }),
      ),
    );
    expect(await screen.findByText("report.csv")).toBeInTheDocument();
  });

  it("prompts to adopt a detected bucket region and retries the prefix load", async () => {
    const user = userEvent.setup();
    const regionError = makeRegionMismatchError();
    const listPrefix = vi
      .fn()
      .mockRejectedValueOnce(regionError)
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:manifest.json",
            type: "object" as const,
            key: "manifest.json",
            displayName: "manifest.json",
            size: 3481,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      });
    const { api } = await renderWithMockApi({ api: { listPrefix } });

    expect(await findRegionAdoptionPrompt()).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: USE_DETECTED_BUCKET_REGION_LABEL }));

    await waitFor(() =>
      expect(api.rememberBucketRegion).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "eu-west-1",
      ),
    );
    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
  });

  it("recovers a newly selected bucket after adopting its detected region", async () => {
    const user = userEvent.setup();
    const regionError = makeRegionMismatchError({ correctRegion: "eu-central-1" });
    let reportsAttempts = 0;
    const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (input) => {
      if (input.bucket === "reports") {
        reportsAttempts += 1;
        if (reportsAttempts === 1) {
          throw regionError;
        }
      }
      const displayName = input.bucket === "reports" ? "report.csv" : "manifest.json";
      return {
        bucket: input.bucket,
        prefix: input.prefix,
        rows: [
          {
            id: `object:${displayName}`,
            type: "object",
            key: displayName,
            displayName,
            size: 256,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      };
    });
    const listBuckets = vi.fn<BuckyApi["listBuckets"]>(async () => [
      { name: "example-backups", status: "unverified", manuallyPinned: false },
      { name: "reports", status: "unverified", manuallyPinned: false },
    ]);
    const { api } = await renderWithMockApi({ api: { listBuckets, listPrefix } });
    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Open bucket reports" }));

    expect(await findRegionAdoptionPrompt("eu-central-1")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: USE_DETECTED_BUCKET_REGION_LABEL }));

    await waitFor(() =>
      expect(api.rememberBucketRegion).toHaveBeenCalledWith(
        connectionId,
        "reports",
        "eu-central-1",
      ),
    );
    expect(await screen.findByText("report.csv")).toBeInTheDocument();
    expect(reportsAttempts).toBe(2);
    expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
  });

  it("returns focus to refresh when a prefix region adoption is canceled", async () => {
    const user = userEvent.setup();
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce(makeEmptyPrefixResult())
      .mockRejectedValueOnce(makeRegionMismatchError());
    await renderWithMockApi({ api: { listPrefix } });
    const refresh = await screen.findByRole("button", { name: "Refresh objects" });

    await user.click(refresh);

    expect(await findRegionAdoptionPrompt()).toBeInTheDocument();
    const cancel = screen.getByRole("button", { name: "Cancel" });
    await waitFor(() => expect(cancel).toHaveFocus());
    await user.click(cancel);

    await waitFor(() =>
      expect(
        screen.queryByRole("alertdialog", { name: "Use Detected Region?" }),
      ).not.toBeInTheDocument(),
    );
    expect(refresh).toHaveFocus();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("does not retry region adoption after the refreshed snapshot switches active tabs", async () => {
    const user = userEvent.setup();
    const backupConnectionId = "conn_archive" as ConnectionId;
    const connections: Connection[] = [
      makeConnection(),
      makeConnection({
        id: backupConnectionId,
        displayName: "Archive Account",
        provider: "backblaze-b2",
        endpoint: "https://s3.us-west-004.backblazeb2.com",
        region: "us-west-004",
        maskedAccessKeyId: "B2...TEST",
      }),
    ];
    const switchedSnapshot = makeSnapshot(
      makeState({
        connectionId: backupConnectionId,
        bucket: undefined,
        loaded: false,
      }),
    );
    switchedSnapshot.config.connections = connections;
    const listPrefix = vi
      .fn()
      .mockRejectedValueOnce(makeRegionMismatchError())
      .mockResolvedValueOnce(makeEmptyPrefixResult());
    const { api } = await renderWithMockApi({
      config: { connections },
      api: {
        listPrefix,
        rememberBucketRegion: vi.fn(async () => switchedSnapshot),
      },
    });

    expect(await findRegionAdoptionPrompt()).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: USE_DETECTED_BUCKET_REGION_LABEL }));

    await waitFor(() =>
      expect(api.rememberBucketRegion).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "eu-west-1",
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog", { name: "Use Detected Region?" })).toBeNull(),
    );
    await nextTick();
    expect(listPrefix).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Select connection Archive Account")).toBeInTheDocument();
  });

  it("does not retry region adoption after active tab changes during persistence", async () => {
    const rememberedRegion = Promise.withResolvers<RendererSnapshot>();
    const listPrefix = vi
      .fn()
      .mockRejectedValueOnce(makeRegionMismatchError())
      .mockResolvedValueOnce(makeEmptyPrefixResult());
    const { initialState } = await adoptRegionThenSwitchActiveTab({ listPrefix, rememberedRegion });
    const staleSnapshot = makeSnapshot(initialState);
    staleSnapshot.config.connections = staleSnapshot.config.connections.map((connection) =>
      connection.id === connectionId
        ? {
            ...connection,
            bucketRegions: { ...connection.bucketRegions, "example-backups": "eu-west-1" },
          }
        : connection,
    );

    await act(async () => {
      rememberedRegion.resolve(staleSnapshot);
      await rememberedRegion.promise;
    });

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog", { name: "Use Detected Region?" })).toBeNull(),
    );
    await nextTick();
    expect(listPrefix).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("keeps region adoption prompt open when persistence fails", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const user = userEvent.setup();
    const listPrefix = vi.fn().mockRejectedValueOnce(makeRegionMismatchError());
    const { api } = await renderWithMockApi({
      api: {
        listPrefix,
        rememberBucketRegion: vi.fn(async () => {
          throw new Error("Config store unavailable.");
        }),
      },
    });
    process.on("unhandledRejection", onUnhandled);
    try {
      expect(await findRegionAdoptionPrompt()).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: USE_DETECTED_BUCKET_REGION_LABEL }));

      await waitFor(() =>
        expect(api.rememberBucketRegion).toHaveBeenCalledWith(
          connectionId,
          "example-backups",
          "eu-west-1",
        ),
      );
      await waitFor(() =>
        expect(
          screen.getAllByText("Bucket region save failed: Config store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      const dialog = screen.getByRole("alertdialog", { name: "Use Detected Region?" });
      expect(dialog).toBeInTheDocument();
      expect(screen.getByRole("alert", { name: "Action failed" })).toHaveTextContent(
        "Config store unavailable.",
      );
      expect(screen.getByRole("button", { name: "Try Again" })).toBeEnabled();
      expect(listPrefix).toHaveBeenCalledTimes(1);
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not surface region adoption save failures after active tab changes during persistence", async () => {
    const rememberedRegion = Promise.withResolvers<RendererSnapshot>();
    const listPrefix = vi.fn().mockRejectedValueOnce(makeRegionMismatchError());
    await adoptRegionThenSwitchActiveTab({ listPrefix, rememberedRegion });

    await act(async () => {
      rememberedRegion.reject(new Error("Config store unavailable."));
      await rememberedRegion.promise.catch(() => undefined);
    });

    expect(
      (await screen.findAllByText("The original location changed, so the request was not retried."))
        .length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText("Bucket region save failed: Config store unavailable.")).toBeNull();
    expect(screen.queryByRole("alertdialog", { name: "Use Detected Region?" })).toBeNull();
    expect(listPrefix).toHaveBeenCalledTimes(1);
  });

  it.each(promptRetryCases)(
    "does not repeat region adoption when $label reports another region",
    async ({ buildApi, start }) => {
      const user = userEvent.setup();
      const failing = vi
        .fn()
        .mockRejectedValueOnce(makeRegionMismatchError())
        .mockRejectedValueOnce(makeRegionMismatchError({ correctRegion: "ap-southeast-2" }));
      const { api } = await renderWithMockApi({ api: buildApi(failing) });
      await start?.(user);

      expect(await findRegionAdoptionPrompt()).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: USE_DETECTED_BUCKET_REGION_LABEL }));

      await waitFor(() => expect(failing).toHaveBeenCalledTimes(2));
      expect(api.rememberBucketRegion).toHaveBeenCalledTimes(1);
      expectNoRegionAdoptionPrompt("ap-southeast-2");
      const messages = await screen.findAllByText(
        "The bucket appears to live in a different region.",
      );
      expect(messages.filter((message) => !message.closest(".sr-only"))).toHaveLength(1);
    },
  );

  it("does not prompt when a region mismatch omits a usable detected region", async () => {
    const regionError = makeRegionMismatchError({
      hint: "Retry after checking the bucket region.",
      correctRegion: "   ",
    });
    const listPrefix = vi.fn(async () => {
      throw regionError;
    });
    const { api } = await renderWithMockApi({ api: { listPrefix } });

    await waitFor(() => expect(listPrefix).toHaveBeenCalledOnce());
    expect(await screen.findAllByText("Refresh to load.")).not.toHaveLength(0);
    expect(screen.queryByText(/provider reports/u)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: USE_DETECTED_BUCKET_REGION_LABEL }),
    ).not.toBeInTheDocument();
    expect(api.rememberBucketRegion).not.toHaveBeenCalled();
    expect(listPrefix).toHaveBeenCalledOnce();
  });

  it("does not prompt when a detected bucket region is already remembered", async () => {
    const regionError = makeRegionMismatchError();
    const listPrefix = vi.fn(async () => {
      throw regionError;
    });
    const { api } = await renderWithMockApi({
      config: {
        connections: [makeConnection({ bucketRegions: { "example-backups": "eu-west-1" } })],
      },
      api: { listPrefix },
    });

    await waitFor(() => expect(listPrefix).toHaveBeenCalledOnce());
    expect(await screen.findAllByText("Refresh to load.")).not.toHaveLength(0);
    expect(screen.queryByText(/provider reports eu-west-1/u)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: USE_DETECTED_BUCKET_REGION_LABEL }),
    ).not.toBeInTheDocument();
    expect(api.rememberBucketRegion).not.toHaveBeenCalled();
    expect(listPrefix).toHaveBeenCalledOnce();
  });

  it("keeps region adoption inert for R2 path jumps", async () => {
    const user = userEvent.setup();
    const regionError = makeRegionMismatchError({ correctRegion: "us-east-1" });
    const directJump = vi.fn(async () => {
      throw regionError;
    });
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          makeConnection({
            displayName: "R2",
            provider: "cloudflare-r2",
            endpoint: "https://account.r2.cloudflarestorage.com",
            region: "auto",
            addressing: "path",
            maskedAccessKeyId: "R2...TEST",
          }),
        ],
      },
      api: { directJump },
    });
    await screen.findByText("manifest.json");

    await user.type(screen.getByLabelText("Path or S3 URI"), "reports/{Enter}");

    expect(
      await screen.findAllByText("The bucket appears to live in a different region."),
    ).toHaveLength(1);
    expectNoRegionAdoptionPrompt("us-east-1");
    expect(api.rememberBucketRegion).not.toHaveBeenCalled();
    expect(directJump).toHaveBeenCalledOnce();
  });

  it("keeps region adoption inert for MinIO prefix refreshes", async () => {
    const user = userEvent.setup();
    const prefixResult = {
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:manifest.json",
          type: "object" as const,
          key: "manifest.json",
          displayName: "manifest.json",
          size: 3481,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    };
    const regionError = makeRegionMismatchError();
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce(prefixResult)
      .mockRejectedValueOnce(regionError);
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          makeConnection({
            displayName: "MinIO",
            provider: "minio",
            endpoint: "https://minio.example.local",
            addressing: "path",
          }),
        ],
      },
      api: { listPrefix },
    });

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh objects" }));

    expect(
      await screen.findAllByText("The bucket appears to live in a different region."),
    ).toHaveLength(1);
    expectNoRegionAdoptionPrompt();
    expect(api.rememberBucketRegion).not.toHaveBeenCalled();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });
});
