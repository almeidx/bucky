/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
  act,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { BuckyApi } from "../../preload/api.js";
import { DEFAULT_PRESIGN_SECONDS, MAX_SIGV4_PRESIGN_SECONDS } from "../../shared/constants.js";
import {
  escapeKeyForDisplay,
  makeObjectRow,
  objectDetailsToInspector,
} from "../../shared/model.js";
import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  DiagnosticEntry,
  NativeMenuCommand,
  NormalizedError,
  OperationId,
  OperationReport,
  RendererSnapshot,
  TabId,
  TransferId,
} from "../../shared/types.js";

const connectionId = "conn_test" as ConnectionId;
const tabId = "tab_test" as TabId;

describe("Bucky renderer", () => {
  beforeEach(() => {
    vi.resetModules();
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: makeLocalStorage(),
    });
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.style.colorScheme = "";
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn() },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders the light explorer chrome, buckets, rows, and inspector", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    await screen.findByText("Connections");
    const sidebar = document.querySelector(".sidebar");
    expect(sidebar).toBeInstanceOf(HTMLElement);
    expect(within(sidebar as HTMLElement).queryByText("Bucky")).not.toBeInTheDocument();
    expect(within(sidebar as HTMLElement).getByText("Connections")).toBeInTheDocument();
    expect(screen.getByText("1 connection")).toBeInTheDocument();
    expect(screen.getByText("AWS S3 · us-east-1")).toBeInTheDocument();
    expect(screen.getByText("AKIA...TEST · verified")).toBeInTheDocument();
    expect((await screen.findAllByText("example-backups")).length).toBeGreaterThan(0);
    expect(screen.getByText("1 bucket")).toBeInTheDocument();
    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    const objectList = screen.getByRole("grid", { name: "Object list" });
    expect(within(objectList).getByText("JSON file")).toBeInTheDocument();
    expect(within(objectList).getByText("Markdown")).toBeInTheDocument();
    expect(within(objectList).getByText("2026-06-05 03:15:00")).toBeInTheDocument();
    expect(within(objectList).getByText("2026-03-12 10:00:00")).toBeInTheDocument();
    expect(within(objectList).queryByText("Storage class")).not.toBeInTheDocument();
    expect(within(objectList).queryByText("Standard")).not.toBeInTheDocument();
    const browserStatus = screen.getByLabelText("Browser status");
    expect(within(browserStatus).getByText("3 items")).toBeInTheDocument();
    expect(within(browserStatus).getByText("No selection")).toBeInTheDocument();
    expect(within(browserStatus).getByText("AWS · us-east-1")).toBeInTheDocument();

    await user.click(screen.getByText("manifest.json"));

    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    expect(within(browserStatus).getByText("1 selected")).toBeInTheDocument();
    expect(await screen.findByText("s3://example-backups/manifest.json")).toBeInTheDocument();
    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    expect(inspectorView.getByText("Raw key", { selector: "dt" })).toBeInTheDocument();
    expect(inspectorView.getByText("JSON file")).toBeInTheDocument();
    expect(inspectorView.getByText("Escaped key")).toBeInTheDocument();
    expect(inspectorView.getByText("2026-06-05 03:15:00")).toBeInTheDocument();
    expect(inspectorView.getByText("Standard")).toBeInTheDocument();
    expect(inspectorView.getByText("SHA256=abc123")).toBeInTheDocument();
    expect(
      inspectorView.getByText("Multipart ETag; not a whole-file MD5 checksum."),
    ).toBeInTheDocument();
    expect(inspectorView.getByText("us-east-1")).toBeInTheDocument();
    expect(inspectorView.getByText("owner=ops")).toBeInTheDocument();
    expect(inspectorView.queryByText("Tags", { selector: "dt" })).not.toBeInTheDocument();
    const primaryActions = (inspectorPane as HTMLElement).querySelector(
      ".inspector-primary-actions",
    );
    expect(primaryActions).toBeInstanceOf(HTMLElement);
    const primaryActionView = within(primaryActions as HTMLElement);
    expect(primaryActionView.getByRole("button", { name: "Download" })).toHaveTextContent(
      "Download",
    );
    expect(primaryActionView.getByRole("button", { name: "Copy S3 URI" })).toHaveTextContent(
      "S3 URI",
    );
    const identityActions = (inspectorPane as HTMLElement).querySelector(".selection-copy-actions");
    expect(identityActions).toBeInstanceOf(HTMLElement);
    expect(
      within(identityActions as HTMLElement).queryByRole("button", { name: "Copy S3 URI" }),
    ).not.toBeInTheDocument();

    await user.click(inspectorView.getByRole("button", { name: "Copy bucket name" }));
    expect(writeText).toHaveBeenLastCalledWith("example-backups");

    await user.click(inspectorView.getByRole("button", { name: "Copy raw key" }));
    expect(writeText).toHaveBeenLastCalledWith("manifest.json");

    await user.click(inspectorView.getByRole("button", { name: "Copy S3 URI" }));
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/manifest.json");
  });

  it("renders plural sidebar counts for multiple connections and buckets", async () => {
    const backupConnectionId = "conn_archive" as ConnectionId;
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const connections: RendererSnapshot["config"]["connections"] = [
      baseConnection,
      {
        ...baseConnection,
        id: backupConnectionId,
        displayName: "Archive Account",
        provider: "backblaze-b2",
        endpoint: "https://s3.us-west-004.backblazeb2.com",
        region: "us-west-004",
        maskedAccessKeyId: "B2...TEST",
      },
    ];

    await renderWithMockApi({
      config: { connections },
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          { name: "logs", status: "verified" as const, manuallyPinned: false },
        ]),
      },
    });

    expect(await screen.findByText("2 buckets")).toBeInTheDocument();
    expect(screen.getByText("2 connections")).toBeInTheDocument();
    expect(screen.getByText("Backblaze B2 S3 · us-west-004")).toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket logs")).toBeInTheDocument();
  });

  it("renders regionless custom connections without dangling separators", async () => {
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    await renderWithMockApi({
      config: {
        connections: [
          {
            ...baseConnection,
            displayName: "Local Object Store",
            provider: "custom",
            endpoint: "https://objects.example.test",
            region: "",
            bucketRegions: {},
          },
        ],
      },
    });

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    expect(screen.getByText("Custom S3-compatible")).toBeInTheDocument();
    expect(screen.queryByText(/Custom S3-compatible ·/u)).not.toBeInTheDocument();
    const browserStatus = screen.getByLabelText("Browser status");
    expect(within(browserStatus).getByText("Local Object Store")).toBeInTheDocument();
    expect(within(browserStatus).queryByText(/Local Object Store ·/u)).not.toBeInTheDocument();
  });

  it("labels image objects by detected image subtype", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({
              key: "diagrams/topology.png",
              prefix: "",
              type: "object",
              size: 2048,
              contentType: "image/png",
            }),
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
      },
    });

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    expect(within(objectList).getByText("PNG image")).toBeInTheDocument();
  });

  it("labels text objects by detected text subtype", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({
              key: "exports/snapshot.csv",
              prefix: "",
              type: "object",
              size: 512,
              contentType: "text/csv; charset=utf-8",
            }),
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
      },
    });

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    expect(within(objectList).getByText("Csv text")).toBeInTheDocument();
  });

  it("surfaces startup snapshot failures and retries without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const snapshot = makeSnapshot(makeState());
    const snapshotRequest = vi
      .fn()
      .mockRejectedValueOnce(new Error("Snapshot IPC failed."))
      .mockResolvedValueOnce(snapshot);
    process.on("unhandledRejection", onUnhandled);
    try {
      await renderWithMockApi({ api: { snapshot: snapshotRequest } });
      const user = userEvent.setup();

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent("Startup failed.");
      expect(alert).toHaveTextContent("Snapshot IPC failed.");
      await nextTick();
      expect(unhandled).toEqual([]);

      await user.click(screen.getByRole("button", { name: "Retry" }));

      expect(await screen.findByText("manifest.json")).toBeInTheDocument();
      expect(snapshotRequest).toHaveBeenCalledTimes(2);
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("ignores snapshot-bound native menu commands before startup finishes", async () => {
    const snapshotRequest = vi.fn().mockRejectedValue(new Error("Snapshot IPC failed."));
    const { api } = await renderWithMockApi({ api: { snapshot: snapshotRequest } });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Startup failed.");

    await emitNativeMenuCommand(api, "toggle-inspector");
    await emitNativeMenuCommand(api, "toggle-diagnostics");
    await emitNativeMenuCommand(api, "toggle-transfers");

    await nextTick();
    expect(api.setLayout).not.toHaveBeenCalled();
    expect(alert).toHaveTextContent("Snapshot IPC failed.");
    expect(screen.queryByLabelText("Diagnostics")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Transfers" })).not.toBeInTheDocument();
  });

  it("surfaces startup prefix state persistence failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const updateTab = vi.fn(async () => {
      throw new Error("State store unavailable.");
    });
    process.on("unhandledRejection", onUnhandled);
    try {
      await renderWithMockApi({ api: { updateTab } });

      expect(await screen.findByText("manifest.json")).toBeInTheDocument();
      expect(
        screen.getAllByText("Prefix state update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("surfaces clipboard failures for object identity copy actions", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    await user.click(await screen.findByText("manifest.json"));

    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    expect(await screen.findByRole("heading", { name: "manifest.json" })).toBeInTheDocument();

    writeText.mockRejectedValueOnce(new Error("Clipboard denied."));
    await user.click(inspectorView.getByRole("button", { name: "Copy raw key" }));
    expect(await screen.findByText("Copy raw key failed: Clipboard denied.")).toBeInTheDocument();

    writeText.mockRejectedValueOnce("Clipboard service unavailable.");
    await user.click(inspectorView.getByRole("button", { name: "Copy S3 URI" }));
    expect(
      await screen.findByText("Copy S3 URI failed: Clipboard service unavailable."),
    ).toBeInTheDocument();

    writeText.mockRejectedValueOnce(new Error());
    await user.keyboard("{Control>}a{/Control}");
    await user.click(screen.getByRole("button", { name: "Copy selected keys" }));
    expect(
      await screen.findByText("Copy selected keys failed: Action failed."),
    ).toBeInTheDocument();
  });

  it("does not surface clipboard failures after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const copyResult = deferred<void>();
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockReturnValueOnce(copyResult.promise);
    await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });

    await user.click(await screen.findByText("manifest.json"));
    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    expect(await screen.findByRole("heading", { name: "manifest.json" })).toBeInTheDocument();

    await user.click(inspectorView.getByRole("button", { name: "Copy raw key" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("manifest.json"));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      copyResult.reject(new Error("Clipboard denied."));
      await copyResult.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText("Copy context changed. Repeat the copy action to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Copy raw key failed: Clipboard denied.")).toBeNull();
  });

  it("clears stale inspector details when row detail loading fails", async () => {
    const detailsError: NormalizedError = {
      category: "access-denied",
      title: "Permission denied",
      message: "The provider denied head object.",
      hint: "Check that the credentials allow s3:GetObject for the object key.",
    };
    const headObject = vi
      .fn()
      .mockResolvedValueOnce({
        bucket: "example-backups",
        key: "manifest.json",
        escapedKey: "manifest.json",
        s3Uri: "s3://example-backups/manifest.json",
        size: 3481,
        contentType: "application/json",
        metadata: {},
      })
      .mockRejectedValueOnce(detailsError);
    await renderWithMockApi({ api: { headObject } });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await user.click(screen.getByText("manifest.json"));
    expect(await screen.findByText("s3://example-backups/manifest.json")).toBeInTheDocument();

    await user.click(screen.getByText("README.md"));

    expect(await screen.findByText("The provider denied head object.")).toBeInTheDocument();
    const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("verified")).toBeInTheDocument();
    expect(
      within(bucketButton).queryByText("The provider denied head object."),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("s3://example-backups/manifest.json")).not.toBeInTheDocument();
    expect(screen.getByText("s3://example-backups/README.md")).toBeInTheDocument();
  });

  it("marks the active bucket erroring when object detail loading fails from provider reachability", async () => {
    const detailsError: NormalizedError = {
      category: "network",
      title: "Provider offline",
      message: "The provider is offline.",
      hint: "Check the endpoint or network connection.",
    };
    const headObject = vi.fn().mockRejectedValueOnce(detailsError).mockResolvedValueOnce({
      bucket: "example-backups",
      key: "README.md",
      escapedKey: "README.md",
      s3Uri: "s3://example-backups/README.md",
      size: 1200,
      contentType: "text/markdown",
      metadata: {},
    });
    await renderWithMockApi({ api: { headObject } });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await user.click(screen.getByText("manifest.json"));

    expect(await screen.findAllByText("The provider is offline.")).toHaveLength(2);
    let bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("error")).toBeInTheDocument();
    expect(within(bucketButton).getByText("The provider is offline.")).toBeInTheDocument();

    await user.click(screen.getByText("README.md"));

    expect(await screen.findByText("s3://example-backups/README.md")).toBeInTheDocument();
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("verified")).toBeInTheDocument();
    expect(within(bucketButton).queryByText("The provider is offline.")).not.toBeInTheDocument();
  });

  it("surfaces generic object detail failures without marking the bucket errored", async () => {
    const headObject = vi.fn().mockRejectedValueOnce("provider closed stream");
    await renderWithMockApi({ api: { headObject } });
    const user = userEvent.setup();

    await user.click(await screen.findByText("manifest.json"));

    expect(await screen.findByText("Object details failed.")).toBeInTheDocument();
    expect(headObject).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "manifest.json",
      false,
    );
    const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("verified")).toBeInTheDocument();
    expect(within(bucketButton).queryByText("Object details failed.")).not.toBeInTheDocument();
    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    expect(inspectorView.getByRole("heading", { name: "manifest.json" })).toBeInTheDocument();
    expect(inspectorView.getByText("1 item")).toBeInTheDocument();
    expect(inspectorView.getByText("JSON file")).toBeInTheDocument();
    expect(inspectorView.getByText("s3://example-backups/manifest.json")).toBeInTheDocument();
    expect(screen.getByText("README.md")).toBeInTheDocument();
    expect(screen.queryByText("provider closed stream")).not.toBeInTheDocument();
  });

  it("ignores stale row detail responses from older selections", async () => {
    type HeadObjectDetails = Awaited<ReturnType<BuckyApi["headObject"]>>;
    const manifestDetails = deferred<HeadObjectDetails>();
    const readmeDetails: HeadObjectDetails = {
      bucket: "example-backups",
      key: "README.md",
      escapedKey: "README.md",
      s3Uri: "s3://example-backups/README.md",
      size: 1200,
      contentType: "text/markdown",
      metadata: {},
    };
    const headObject = vi.fn((_connection, _bucket, key) =>
      key === "manifest.json" ? manifestDetails.promise : Promise.resolve(readmeDetails),
    );
    await renderWithMockApi({ api: { headObject } });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await user.click(screen.getByText("manifest.json"));
    await waitFor(() =>
      expect(headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    await user.click(screen.getByText("README.md"));

    expect(await screen.findByText("s3://example-backups/README.md")).toBeInTheDocument();
    manifestDetails.resolve({
      bucket: "example-backups",
      key: "manifest.json",
      escapedKey: "manifest.json",
      s3Uri: "s3://example-backups/manifest.json",
      size: 3481,
      contentType: "application/json",
      metadata: {},
    });

    await waitFor(() =>
      expect(screen.queryByText("s3://example-backups/manifest.json")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { name: "README.md" })).toBeInTheDocument();
  });

  it("renders provider HEAD metadata headers in the inspector", async () => {
    await renderWithMockApi({
      api: {
        headObject: vi.fn(async () => ({
          bucket: "example-backups",
          key: "manifest.json",
          escapedKey: "manifest.json",
          s3Uri: "s3://example-backups/manifest.json",
          size: 3481,
          lastModified: "2026-06-05T03:15:00.000Z",
          etag: "3fb17d47-1",
          checksum: {},
          storageClass: "Standard",
          contentType: "application/json",
          contentDisposition: 'attachment; filename="manifest.json"',
          contentEncoding: "gzip",
          cacheControl: "max-age=3600",
          metadata: { owner: "ops" },
        })),
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByText("manifest.json"));

    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    expect(inspectorView.getByText("Content disposition")).toBeInTheDocument();
    expect(inspectorView.getByText('attachment; filename="manifest.json"')).toBeInTheDocument();
    expect(inspectorView.getByText("Content encoding")).toBeInTheDocument();
    expect(inspectorView.getByText("gzip")).toBeInTheDocument();
    expect(inspectorView.getByText("Cache control")).toBeInTheDocument();
    expect(inspectorView.getByText("max-age=3600")).toBeInTheDocument();
  });

  it("renders empty inspector metadata fallbacks without inventing values", async () => {
    await renderWithMockApi({
      api: {
        headObject: vi.fn(async () => ({
          bucket: "example-backups",
          key: "manifest.json",
          escapedKey: "manifest.json",
          s3Uri: "s3://example-backups/manifest.json",
          size: 3481,
          checksum: {},
          metadata: {},
          tags: {},
        })),
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByText("manifest.json"));

    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    const contentTypeLabel = inspectorView.getByText("Content type", { selector: "dt" });
    expect(contentTypeLabel.nextElementSibling).toHaveTextContent("");
    expect(inspectorView.getByText("Tags", { selector: "dt" })).toBeInTheDocument();
    expect(inspectorView.getByText("None", { selector: "dd" })).toBeInTheDocument();
  });

  it("renders object versioning warnings in the inspector", async () => {
    await renderWithMockApi({
      api: {
        headObject: vi.fn(async () => ({
          bucket: "example-backups",
          key: "manifest.json",
          escapedKey: "manifest.json",
          s3Uri: "s3://example-backups/manifest.json",
          size: 3481,
          lastModified: "2026-06-05T03:15:00.000Z",
          etag: "3fb17d47-1",
          checksum: {},
          storageClass: "Standard",
          contentType: "application/json",
          metadata: {},
          versioningWarning:
            "This bucket is versioned. Deletes create delete markers and metadata rewrites create new versions.",
        })),
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByText("manifest.json"));

    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    expect(
      inspectorView.getByText(
        /Deletes create delete markers and metadata rewrites create new versions/u,
      ),
    ).toBeInTheDocument();
  });

  it("keeps object actions available on erroring connections until operations fail", async () => {
    const connection = makeSnapshot(makeState()).config.connections[0]!;
    await renderWithMockApi({
      config: {
        connections: [
          {
            ...connection,
            status: "error",
            lastValidation: {
              ok: false,
              checkedAt: "2026-06-06T00:00:00.000Z",
              message: "Validation failed.",
              error: {
                category: "access-denied",
                title: "Permission denied",
                message: "List access was denied.",
                hint: "Check the bucket policy.",
              },
            },
          },
        ],
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByText("manifest.json"));

    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    expect(inspectorView.getByRole("button", { name: "Download" })).toBeEnabled();
    expect(inspectorView.getByRole("button", { name: "Rename or move" })).toBeEnabled();
    expect(inspectorView.getByRole("button", { name: "Delete" })).toBeEnabled();
    expect(inspectorView.getByRole("button", { name: "Preview object" })).toBeEnabled();
    expect(inspectorView.getByRole("button", { name: "Edit tags" })).toBeEnabled();
    expect(inspectorView.getByRole("button", { name: "Rewrite metadata" })).toBeEnabled();
    expect(inspectorView.getByRole("button", { name: "Create presigned URL" })).toBeEnabled();
  });

  it("renders connection and bucket health as visible labels", async () => {
    const healthError: NormalizedError = {
      category: "signature",
      title: "Signature mismatch",
      message: "The request signature did not match.",
      hint: "Check the access key, secret key, region, and addressing mode.",
    };
    const connection = makeSnapshot(makeState()).config.connections[0]!;
    const listBuckets = vi.fn(async () => [
      {
        name: "manual-archive",
        status: "unverified" as const,
        manuallyPinned: true,
      },
      {
        name: "blocked-data",
        status: "error" as const,
        manuallyPinned: false,
        error: {
          category: "access-denied" as const,
          title: "Access denied",
          message: "Access denied while validating bucket.",
          hint: "Check the bucket policy.",
        },
      },
    ]);

    await renderWithMockApi({
      config: {
        connections: [
          {
            ...connection,
            status: "error",
            lastValidation: {
              ok: false,
              checkedAt: "2026-06-06T00:00:00.000Z",
              message: "Validation failed.",
              error: healthError,
            },
          },
        ],
      },
      api: { listBuckets },
    });

    const connectionRow = await screen.findByRole("button", { name: "Select connection AWS" });
    expect(within(connectionRow).getByText("AKIA...TEST · error")).toBeInTheDocument();
    expect(
      within(connectionRow).getByText("The request signature did not match."),
    ).toBeInTheDocument();

    const pinnedBucket = await screen.findByRole("button", { name: "Open bucket manual-archive" });
    expect(within(pinnedBucket).getByText("pinned · unverified")).toBeInTheDocument();

    const errorBucket = await screen.findByRole("button", { name: "Open bucket blocked-data" });
    expect(within(errorBucket).getByText("error")).toBeInTheDocument();
    expect(
      within(errorBucket).getByText("Access denied while validating bucket."),
    ).toBeInTheDocument();
  });

  it("shows visible bucket discovery loading state", async () => {
    type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;
    const bucketList = deferred<BucketListResult>();
    const listBuckets = vi.fn(() => bucketList.promise);
    await renderWithMockApi({ api: { listBuckets } });

    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();

    bucketList.resolve([
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
    ]);

    await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
  });

  it("ignores startup bucket discovery after active tab snapshot changes", async () => {
    type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const bucketList = deferred<BucketListResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listBuckets = vi.fn(() => bucketList.promise);
    await renderWithMockApi({
      appState: initialState,
      api: {
        listBuckets,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });

    await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      bucketList.resolve([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
        { name: "stale-bucket", status: "verified" as const, manuallyPinned: false },
      ]);
      await bucketList.promise;
    });

    await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
    expect(screen.queryByLabelText("Open bucket stale-bucket")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("does not surface startup bucket discovery failures after active tab snapshot changes", async () => {
    type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const bucketList = deferred<BucketListResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listBuckets = vi.fn(() => bucketList.promise);
    await renderWithMockApi({
      appState: initialState,
      api: {
        listBuckets,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });

    await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      bucketList.reject(new Error("Bucket discovery denied."));
      await bucketList.promise.catch(() => undefined);
    });

    await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
    expect(screen.queryByText("Bucket discovery denied.")).not.toBeInTheDocument();
    expect(screen.queryByText("Bucket discovery failed")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("ignores superseded bucket discovery results after a later refresh starts", async () => {
    type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;
    const startupBuckets = deferred<BucketListResult>();
    const refreshBuckets = deferred<BucketListResult>();
    const listBuckets = vi
      .fn()
      .mockImplementationOnce(() => startupBuckets.promise)
      .mockImplementationOnce(() => refreshBuckets.promise);
    await renderWithMockApi({ api: { listBuckets } });
    const user = userEvent.setup();

    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Refresh buckets"));
    await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));

    await act(async () => {
      startupBuckets.resolve([
        { name: "stale-startup", status: "verified" as const, manuallyPinned: false },
      ]);
      await startupBuckets.promise;
    });

    expect(screen.queryByLabelText("Open bucket stale-startup")).not.toBeInTheDocument();
    expect(screen.getByText("Loading buckets.")).toBeInTheDocument();

    await act(async () => {
      refreshBuckets.resolve([
        { name: "fresh-refresh", status: "verified" as const, manuallyPinned: false },
      ]);
      await refreshBuckets.promise;
    });

    await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
    expect(screen.queryByLabelText("Open bucket stale-startup")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket fresh-refresh")).toBeInTheDocument();
  });

  it("ignores superseded bucket discovery failures after a later refresh starts", async () => {
    type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;
    const startupBuckets = deferred<BucketListResult>();
    const refreshBuckets = deferred<BucketListResult>();
    const listBuckets = vi
      .fn()
      .mockImplementationOnce(() => startupBuckets.promise)
      .mockImplementationOnce(() => refreshBuckets.promise);
    await renderWithMockApi({ api: { listBuckets } });
    const user = userEvent.setup();

    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Refresh buckets"));
    await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));

    await act(async () => {
      startupBuckets.reject(new Error("Stale bucket discovery failed."));
      await startupBuckets.promise.catch(() => undefined);
    });

    expect(screen.queryByText("Stale bucket discovery failed.")).not.toBeInTheDocument();
    expect(screen.queryByText("Bucket discovery failed")).not.toBeInTheDocument();
    expect(screen.getByText("Loading buckets.")).toBeInTheDocument();

    await act(async () => {
      refreshBuckets.resolve([
        { name: "fresh-refresh", status: "verified" as const, manuallyPinned: false },
      ]);
      await refreshBuckets.promise;
    });

    await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
    expect(screen.queryByText("Stale bucket discovery failed.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket fresh-refresh")).toBeInTheDocument();
  });

  it("shows failed bucket discovery as a visible sidebar status", async () => {
    const discoveryError: NormalizedError = {
      category: "access-denied",
      title: "Access denied",
      message: "Bucket discovery was denied.",
      hint: "Manually pin buckets when ListBuckets is unavailable.",
    };
    await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => {
          throw discoveryError;
        }),
      },
    });

    expect(await screen.findByText("Bucket discovery was denied.")).toBeInTheDocument();
  });

  it("shows failed connection-shell bucket discovery without stale buckets", async () => {
    const listBuckets = vi.fn(async () => {
      throw new Error("ListBuckets is disabled.");
    });
    const { api } = await renderWithMockApi({
      state: {
        bucket: undefined,
        loaded: false,
      },
      api: { listBuckets },
    });

    const failureAlert = await screen.findByRole("alert");

    expect(within(failureAlert).getByText("Bucket discovery failed")).toBeInTheDocument();
    expect(within(failureAlert).getByText("ListBuckets is disabled.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
    expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("ignores superseded connection-shell bucket discovery failures", async () => {
    type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;
    const startupBuckets = deferred<BucketListResult>();
    const refreshBuckets = deferred<BucketListResult>();
    const listBuckets = vi
      .fn()
      .mockImplementationOnce(() => startupBuckets.promise)
      .mockImplementationOnce(() => refreshBuckets.promise);
    await renderWithMockApi({
      state: {
        bucket: undefined,
        loaded: false,
      },
      api: { listBuckets },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Refresh buckets"));
    await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));

    await act(async () => {
      startupBuckets.reject(new Error("Stale connection-shell discovery failed."));
      await startupBuckets.promise.catch(() => undefined);
    });

    expect(screen.queryByText("Stale connection-shell discovery failed.")).not.toBeInTheDocument();
    expect(screen.queryByText("Bucket discovery failed")).not.toBeInTheDocument();
    expect(screen.getByText("Loading buckets.")).toBeInTheDocument();

    await act(async () => {
      refreshBuckets.resolve([
        { name: "fresh-shell", status: "verified" as const, manuallyPinned: false },
      ]);
      await refreshBuckets.promise;
    });

    await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
    expect(screen.getByLabelText("Open bucket fresh-shell")).toBeInTheDocument();
  });

  it("uses a safe fallback for primitive bucket discovery failures", async () => {
    await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => {
          throw "bucket bridge closed unexpectedly";
        }),
      },
    });

    expect(await screen.findByText("Bucket discovery failed.")).toBeInTheDocument();
    expect(screen.queryByText("bucket bridge closed unexpectedly")).not.toBeInTheDocument();
  });

  it("keeps visible buckets when explicit bucket refresh fails", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const listBuckets = vi
      .fn()
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
        { name: "logs", status: "verified" as const, manuallyPinned: false },
      ])
      .mockRejectedValueOnce(new Error("Bucket discovery denied."))
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
        { name: "logs", status: "verified" as const, manuallyPinned: false },
      ]);
    const { api } = await renderWithMockApi({ api: { listBuckets } });
    const user = userEvent.setup();

    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket logs")).toBeInTheDocument();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByLabelText("Refresh buckets"));

      const failureAlert = await screen.findByRole("alert");
      expect(within(failureAlert).getByText("Bucket refresh failed")).toBeInTheDocument();
      expect(within(failureAlert).getByText("Bucket discovery denied.")).toBeInTheDocument();
      expect(failureAlert.closest(".bucket-list")).toBeNull();
      expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
      expect(screen.getByLabelText("Open bucket logs")).toBeInTheDocument();
      expect(api.listBuckets).toHaveBeenCalledTimes(2);
      await user.click(within(failureAlert).getByRole("button", { name: "Retry bucket refresh" }));

      await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
      expect(api.listBuckets).toHaveBeenCalledTimes(3);
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("ignores explicit bucket refreshes after active tab snapshot changes", async () => {
    type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const bucketRefresh = deferred<BucketListResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listBuckets = vi
      .fn()
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      ])
      .mockImplementationOnce(() => bucketRefresh.promise);
    await renderWithMockApi({
      appState: initialState,
      api: {
        listBuckets,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Refresh buckets"));
    await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      bucketRefresh.resolve([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
        { name: "stale-bucket", status: "verified" as const, manuallyPinned: false },
      ]);
      await bucketRefresh.promise;
    });

    await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
    expect(screen.queryByLabelText("Open bucket stale-bucket")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("does not surface explicit bucket refresh failures after active tab snapshot changes", async () => {
    type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const bucketRefresh = deferred<BucketListResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listBuckets = vi
      .fn()
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      ])
      .mockImplementationOnce(() => bucketRefresh.promise);
    await renderWithMockApi({
      appState: initialState,
      api: {
        listBuckets,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Refresh buckets"));
    await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      bucketRefresh.reject(new Error("Bucket discovery denied."));
      await bucketRefresh.promise.catch(() => undefined);
    });

    await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
    expect(screen.queryByText("Bucket discovery denied.")).not.toBeInTheDocument();
    expect(screen.queryByText("Bucket refresh failed")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("uses the provider id when a connection has no masked access key", async () => {
    const connection = makeSnapshot(makeState()).config.connections[0]!;

    await renderWithMockApi({
      config: {
        connections: [
          {
            ...connection,
            provider: "custom",
            maskedAccessKeyId: "",
            status: "unverified",
          },
        ],
      },
    });

    const connectionRow = await screen.findByRole("button", { name: "Select connection AWS" });
    expect(within(connectionRow).getByText("custom · unverified")).toBeInTheDocument();
  });

  it("falls back to validation messages for connection error details", async () => {
    const connection = makeSnapshot(makeState()).config.connections[0]!;

    await renderWithMockApi({
      config: {
        connections: [
          {
            ...connection,
            status: "error",
            lastValidation: {
              ok: false,
              checkedAt: "2026-06-06T00:00:00.000Z",
              message: "Validation failed without provider detail.",
            },
          },
        ],
      },
    });

    const connectionRow = await screen.findByRole("button", { name: "Select connection AWS" });
    expect(
      within(connectionRow).getByText("Validation failed without provider detail."),
    ).toBeInTheDocument();
  });

  it("cycles toolbar theme modes and persists the local renderer preference", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    const system = await screen.findByRole("button", { name: "Theme: System" });
    expect(document.documentElement.dataset.theme).toBe("system");
    expect(document.documentElement.style.colorScheme).toBe("light dark");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("system");

    await user.click(system);
    expect(screen.getByRole("button", { name: "Theme: Light" })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("light");

    await user.click(screen.getByRole("button", { name: "Theme: Light" }));
    expect(screen.getByRole("button", { name: "Theme: Dark" })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("dark");

    await user.click(screen.getByRole("button", { name: "Theme: Dark" }));
    expect(screen.getByRole("button", { name: "Theme: System" })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("system");
    expect(document.documentElement.style.colorScheme).toBe("light dark");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("system");
  });

  it("restores a valid stored renderer theme preference", async () => {
    window.localStorage.setItem("bucky.themeMode", "dark");

    await renderWithMockApi();

    expect(await screen.findByRole("button", { name: "Theme: Dark" })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("dark");
  });

  it("falls back to the system theme when local storage is unavailable", async () => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: vi.fn(() => {
          throw new Error("local storage unavailable");
        }),
        setItem: vi.fn(() => {
          throw new Error("local storage unavailable");
        }),
      },
    });

    await renderWithMockApi();

    expect(document.documentElement.dataset.theme).toBe("system");
    expect(document.documentElement.style.colorScheme).toBe("light dark");
  });

  it("renders unusual S3 keys as safe row labels while preserving raw inspector keys", async () => {
    const rawKey = " \u001b[31m\nreport.txt ";
    const row = makeObjectRow({
      key: rawKey,
      prefix: "",
      type: "object",
      size: 9,
    });
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [row],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
        headObject: vi.fn(async (_connection, bucket, key) =>
          objectDetailsToInspector({
            bucket,
            key,
            size: 9,
            lastModified: "2026-06-05T03:15:00.000Z",
            contentType: "text/plain",
          }),
        ),
      },
    });
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    expect(await screen.findByText("\\u0020\\u001b[31m\\nreport.txt\\u0020")).toBeInTheDocument();
    await user.click(screen.getByText(row.displayName));

    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(connectionId, "example-backups", rawKey, false),
    );
    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    expect(inspectorView.getByText(escapeKeyForDisplay(rawKey))).toBeInTheDocument();
    expect(
      inspectorView.getByText(`s3://example-backups/${escapeKeyForDisplay(rawKey)}`),
    ).toBeInTheDocument();

    await user.click(inspectorView.getByRole("button", { name: "Copy S3 URI" }));
    expect(writeText).toHaveBeenLastCalledWith(`s3://example-backups/${rawKey}`);
  });

  it("renders ambiguous object, prefix, and folder-marker rows with distinct type labels", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({ key: "foo", prefix: "", type: "object", size: 12 }),
            makeObjectRow({ key: "foo/", prefix: "", type: "prefix" }),
            makeObjectRow({ key: "foo/", prefix: "", type: "folder-marker", size: 0 }),
          ],
          isTruncated: false,
          loadedCount: 3,
          statusMessage: "End of prefix.",
        })),
      },
    });

    const objectList = await screen.findByLabelText("Object list");
    const rowViews = within(objectList).getAllByRole("row");

    expect(rowViews.some((row) => within(row).queryByText("Object") !== null)).toBe(true);
    expect(rowViews.some((row) => within(row).queryByText("Prefix") !== null)).toBe(true);
    expect(rowViews.some((row) => within(row).queryByText("Folder marker") !== null)).toBe(true);
    expect(within(objectList).getAllByText("foo")).toHaveLength(3);
  });

  it("renders MDX objects with a document type label", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({
              key: "guide.mdx",
              prefix: "",
              type: "object",
              size: 256,
              contentType: "application/octet-stream",
            }),
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
        headObject: vi.fn(async (_connection, bucket, key) =>
          objectDetailsToInspector({
            bucket,
            key,
            size: 256,
            lastModified: "2026-06-13T18:10:42.000Z",
            contentType: "application/octet-stream",
          }),
        ),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByLabelText("Object list");
    expect(within(objectList).getByText("guide.mdx")).toBeInTheDocument();
    expect(within(objectList).getByText("MDX")).toBeInTheDocument();
    expect(within(objectList).queryByText("Object")).not.toBeInTheDocument();

    await user.click(within(objectList).getByText("guide.mdx"));

    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    expect(within(inspectorPane as HTMLElement).getByText("MDX")).toBeInTheDocument();
  });

  it("formats provider timestamps as yyyy-mm-dd hh:mm:ss in the table and inspector", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({
              key: "dated-report.csv",
              prefix: "",
              type: "object",
              size: 64,
              lastModified: "2026-06-13T18:10:42.000Z",
              contentType: "text/csv",
            }),
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
        headObject: vi.fn(async (_connection, bucket, key) =>
          objectDetailsToInspector({
            bucket,
            key,
            size: 64,
            lastModified: "2026-06-13T18:10:42.000Z",
            contentType: "text/csv",
          }),
        ),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    expect(within(objectList).getByText("2026-06-13 18:10:42")).toBeInTheDocument();

    await user.click(within(objectList).getByText("dated-report.csv"));

    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    expect(
      within(inspectorPane as HTMLElement).getByText("2026-06-13 18:10:42"),
    ).toBeInTheDocument();
  });

  it("keeps unparseable provider timestamps visible instead of blanking them", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({
              key: "raw-date.txt",
              prefix: "",
              type: "object",
              size: 64,
              lastModified: "not-a-provider-date",
              contentType: "text/plain",
            }),
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
        headObject: vi.fn(async (_connection, bucket, key) =>
          objectDetailsToInspector({
            bucket,
            key,
            size: 64,
            lastModified: "not-a-provider-date",
            contentType: "text/plain",
          }),
        ),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    expect(within(objectList).getByText("not-a-provider-date")).toBeInTheDocument();

    await user.click(within(objectList).getByText("raw-date.txt"));

    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    expect(
      within(inspectorPane as HTMLElement).getByText("not-a-provider-date"),
    ).toBeInTheDocument();
  });

  it("renders row warning and error indicators without relying on color alone", async () => {
    const rowError: NormalizedError = {
      category: "unknown",
      title: "Malformed row metadata",
      message: "The provider returned malformed object metadata.",
      hint: "Refresh the prefix or inspect the provider response in diagnostics.",
    };
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              ...makeObjectRow({ key: "warned.log", prefix: "", type: "object", size: 12 }),
              status: "warning" as const,
            },
            {
              ...makeObjectRow({ key: "failed.log", prefix: "", type: "object", size: 18 }),
              status: "error" as const,
              error: rowError,
            },
          ],
          isTruncated: false,
          loadedCount: 2,
          statusMessage: "End of prefix.",
        })),
      },
    });

    const objectList = await screen.findByLabelText("Object list");
    expect(within(objectList).getByText("Warning")).toBeVisible();
    expect(
      within(objectList).getByText("Error: The provider returned malformed object metadata."),
    ).toBeVisible();

    const warningRow = within(objectList)
      .getByRole("rowheader", { name: /warned\.log/u })
      .closest("tr");
    const errorRow = within(objectList)
      .getByRole("rowheader", { name: /failed\.log/u })
      .closest("tr");
    expect(warningRow).toContainElement(within(objectList).getByText("Warning"));
    expect(errorRow).toContainElement(
      within(objectList).getByText("Error: The provider returned malformed object metadata."),
    );
  });

  it("exposes every sortable table column as a human-labeled header control", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    const objectList = await screen.findByLabelText("Object list");
    expect(await within(objectList).findByText("manifest.json")).toBeInTheDocument();
    expect(objectList).toHaveAttribute("aria-colcount", "4");
    expect(objectList).toHaveAttribute("aria-rowcount", "4");

    const headerRow = within(objectList).getAllByRole("row")[0]!;
    expect(headerRow).toHaveAttribute("aria-rowindex", "1");
    expect(
      within(objectList)
        .getAllByRole("columnheader")
        .map((header) => header.getAttribute("aria-colindex")),
    ).toEqual(["1", "2", "3", "4"]);

    for (const label of ["name", "type", "size", "last modified"]) {
      expect(within(objectList).getByRole("button", { name: `Sort by ${label}` })).toBeVisible();
    }
    expect(within(objectList).queryByRole("button", { name: "Sort by lastModified" })).toBeNull();
    expect(within(objectList).queryByRole("button", { name: "Sort by storage class" })).toBeNull();
    expect(within(objectList).queryByText("Modified")).not.toBeInTheDocument();
    expect(within(objectList).queryByText("Storage class")).not.toBeInTheDocument();

    vi.mocked(api.updateTab).mockClear();
    await user.click(within(objectList).getByRole("button", { name: "Sort by last modified" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          sort: { column: "lastModified", direction: "asc", complete: true },
        }),
      ),
    );
    expect(within(objectList).getByText("Last modified").closest("th")).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
  });

  it("ignores restored storage-class sort state in the object list", async () => {
    const state = makeState({
      sort: { column: "storageClass", direction: "asc", complete: true },
    });
    await renderWithMockApi({
      appState: state,
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({
              key: "z-live.log",
              prefix: "",
              type: "object",
              size: 12,
              lastModified: "2026-06-05T03:15:00.000Z",
              storageClass: "STANDARD",
              contentType: "text/plain",
            }),
            makeObjectRow({
              key: "a-archive.log",
              prefix: "",
              type: "object",
              size: 14,
              lastModified: "2026-06-05T03:16:00.000Z",
              storageClass: "DEEP_ARCHIVE",
              contentType: "text/plain",
            }),
          ],
          isTruncated: false,
          loadedCount: 2,
          statusMessage: "End of prefix.",
        })),
      },
    });

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    expect(await within(objectList).findByText("z-live.log")).toBeInTheDocument();
    const visibleNames = within(objectList)
      .getAllByRole("rowheader")
      .map((header) => header.textContent);

    expect(visibleNames).toEqual(["z-live.log", "a-archive.log"]);
    expect(within(objectList).queryByRole("button", { name: "Sort by storage class" })).toBeNull();
    expect(within(objectList).queryByText("DEEP_ARCHIVE")).not.toBeInTheDocument();
  });

  it("cancels an in-progress startup prefix listing", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const firstPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(
      (_request: Parameters<BuckyApi["listPrefix"]>[0]) => firstPage.promise,
    );
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
    const requestId = listPrefix.mock.calls[0]?.[0].requestId;
    await user.click(await screen.findByLabelText("Cancel prefix load"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    expect((await screen.findAllByText("Canceling prefix load.")).length).toBeGreaterThan(0);

    firstPage.resolve({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:late.txt",
          type: "object",
          key: "late.txt",
          displayName: "late.txt",
          size: 12,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    });

    expect((await screen.findAllByText("Prefix load canceled.")).length).toBeGreaterThan(0);
    expect(screen.queryByText("late.txt")).not.toBeInTheDocument();
  });

  it("keeps startup prefix cancellation visible when the canceled request rejects", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const firstPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(
      (_request: Parameters<BuckyApi["listPrefix"]>[0]) => firstPage.promise,
    );
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
    const requestId = listPrefix.mock.calls[0]?.[0].requestId;
    await user.click(await screen.findByLabelText("Cancel prefix load"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    expect((await screen.findAllByText("Canceling prefix load.")).length).toBeGreaterThan(0);

    await act(async () => {
      firstPage.reject(new Error("Provider aborted the request."));
      await firstPage.promise.catch(() => undefined);
    });

    expect((await screen.findAllByText("Prefix load canceled.")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Refresh to load.")).not.toBeInTheDocument();
    expect(screen.queryByText("Provider aborted the request.")).not.toBeInTheDocument();
  });

  it("does not render startup prefix rows after active tab changes while loading", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const firstPage = deferred<ListPrefixResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn(
      (_request: Parameters<BuckyApi["listPrefix"]>[0]) => firstPage.promise,
    );
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    vi.mocked(api.updateTab).mockClear();

    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      firstPage.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:late-startup.txt",
            type: "object",
            key: "late-startup.txt",
            displayName: "late-startup.txt",
            size: 12,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      });
      await firstPage.promise;
    });

    expect(
      await screen.findAllByText("Tab activation changed. Select the tab again to load it."),
    ).not.toHaveLength(0);
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByText("late-startup.txt")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("does not surface startup prefix failures after active tab changes while loading", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const firstPage = deferred<ListPrefixResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn(
      (_request: Parameters<BuckyApi["listPrefix"]>[0]) => firstPage.promise,
    );
    await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(pushSnapshot).toBeDefined());

    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      firstPage.reject(new Error("Late startup prefix failure."));
      await firstPage.promise.catch(() => undefined);
    });

    expect(
      await screen.findAllByText("Tab activation changed. Select the tab again to load it."),
    ).not.toHaveLength(0);
    expect(screen.queryByText("Refresh to load.")).not.toBeInTheDocument();
    expect(screen.queryByText("Late startup prefix failure.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("does not apply startup prefix state after active tab changes during persistence", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const firstPage = deferred<ListPrefixResult>();
    const persistedState = deferred<AppState>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn(
      (_request: Parameters<BuckyApi["listPrefix"]>[0]) => firstPage.promise,
    );
    const updateTab = vi.fn(() => persistedState.promise);
    await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
        updateTab,
      },
    });

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    await act(async () => {
      firstPage.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:persisted-late-startup.txt",
            type: "object",
            key: "persisted-late-startup.txt",
            displayName: "persisted-late-startup.txt",
            size: 12,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      });
      await firstPage.promise;
    });
    await waitFor(() =>
      expect(updateTab).toHaveBeenCalledWith(expect.objectContaining({ loaded: true })),
    );

    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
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

    expect(
      await screen.findAllByText("Tab activation changed. Select the tab again to load it."),
    ).not.toHaveLength(0);
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("does not surface startup prefix persistence failures after a newer refresh starts", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const startupPage = deferred<ListPrefixResult>();
    const refreshPage = deferred<ListPrefixResult>();
    const startupState = deferred<AppState>();
    const initialState = makeState();
    const listPrefix = vi
      .fn()
      .mockImplementationOnce(() => startupPage.promise)
      .mockImplementationOnce(() => refreshPage.promise);
    const updateTab = vi
      .fn()
      .mockImplementationOnce(() => startupState.promise)
      .mockResolvedValue(initialState);
    await renderWithMockApi({
      appState: initialState,
      api: { listPrefix, updateTab },
    });
    const user = userEvent.setup();

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
    await act(async () => {
      startupPage.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:startup-visible.txt",
            type: "object",
            key: "startup-visible.txt",
            displayName: "startup-visible.txt",
            size: 12,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      });
      await startupPage.promise;
    });
    await waitFor(() => expect(updateTab).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("startup-visible.txt")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    await act(async () => {
      startupState.reject(new Error("State store unavailable."));
      await startupState.promise.catch(() => undefined);
    });

    expect(screen.queryByText("Prefix state update failed: State store unavailable.")).toBeNull();
    expect(screen.getByText("Loading prefix.")).toBeInTheDocument();
  });

  it("surfaces prefix cancellation delivery failures without unhandled rejection", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const firstPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(
      (_request: Parameters<BuckyApi["listPrefix"]>[0]) => firstPage.promise,
    );
    const { api } = await renderWithMockApi({
      api: {
        listPrefix,
        cancelListPrefixRequest: vi.fn(async () => {
          throw new Error("Cancel IPC unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(1));
      const requestId = listPrefix.mock.calls[0]?.[0].requestId;

      await user.click(await screen.findByLabelText("Cancel prefix load"));

      expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
      expect(
        (await screen.findAllByText("Cancel prefix load failed: Cancel IPC unavailable.")).length,
      ).toBeGreaterThan(0);
      await nextTick();
      expect(unhandled).toEqual([]);

      firstPage.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:late.txt",
            type: "object",
            key: "late.txt",
            displayName: "late.txt",
            size: 12,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      });

      expect((await screen.findAllByText("Prefix load canceled.")).length).toBeGreaterThan(0);
      expect(screen.queryByText("late.txt")).not.toBeInTheDocument();
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("filters loaded rows through loaded-row scoped filter fields", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    expect(screen.queryByPlaceholderText("Search current bucket")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Filter current bucket")).not.toBeInTheDocument();
    expect(screen.getAllByPlaceholderText("Filter loaded rows")).toHaveLength(1);
    expect(screen.getByLabelText("Toolbar filter loaded rows")).toBeInTheDocument();
    expect(screen.queryByLabelText("Filter loaded rows")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Toolbar filter loaded rows"), "readme");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ filterText: "readme" }),
      ),
    );
  });

  it("surfaces filter persistence failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      fireEvent.change(screen.getByLabelText("Toolbar filter loaded rows"), {
        target: { value: "readme" },
      });

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({ filterText: "readme" }),
        ),
      );
      expect(
        screen.getAllByText("Filter update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not apply loaded-row filters after active tab changes during persistence", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const filterUpdate = deferred<AppState>();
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

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => filterUpdate.promise);

    fireEvent.change(screen.getByLabelText("Toolbar filter loaded rows"), {
      target: { value: "readme" },
    });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ filterText: "readme" }),
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      filterUpdate.resolve(makeState({ filterText: "readme" }));
      await filterUpdate.promise;
    });

    expect(
      await screen.findByText("View state changed. Repeat the action to continue."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("does not surface filter persistence failures after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const filterUpdate = deferred<AppState>();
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

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => filterUpdate.promise);

    fireEvent.change(screen.getByLabelText("Toolbar filter loaded rows"), {
      target: { value: "readme" },
    });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ filterText: "readme" }),
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      filterUpdate.reject(new Error("State store unavailable."));
      await filterUpdate.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText("View state changed. Repeat the action to continue."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Filter update failed: State store unavailable."),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("gates partial-prefix filtering behind an explicit load-all action", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return {
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "object:readme-archive.md",
              type: "object" as const,
              key: "readme-archive.md",
              displayName: "readme-archive.md",
              size: 42,
            },
          ],
          isTruncated: false,
          loadedCount: 4,
          statusMessage: "End of prefix.",
        };
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "prefix:configs/",
            type: "prefix" as const,
            key: "configs/",
            displayName: "configs",
          },
          {
            id: "object:manifest.json",
            type: "object" as const,
            key: "manifest.json",
            displayName: "manifest.json",
            size: 3481,
          },
          {
            id: "object:README.md",
            type: "object" as const,
            key: "README.md",
            displayName: "README.md",
            size: 1200,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 3,
        statusMessage: "Loaded first page.",
      };
    });
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await user.type(screen.getByLabelText("Toolbar filter loaded rows"), "readme");

    expect(await screen.findByText("Filtering 3 loaded rows; more may exist.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Load all and filter" }));
    expect(await screen.findByText("Load All and Filter")).toBeInTheDocument();
    expect(screen.getByText(/LIST requests/u)).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Load all and filter" })[1]!);

    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ continuationToken: "page-2" }),
      ),
    );
    expect(await screen.findByText("Filtering all 4 rows")).toBeInTheDocument();
    expect(api.updateTab).toHaveBeenLastCalledWith(
      expect.objectContaining({ filterText: "readme" }),
    );
  });

  it("keeps multi-page load-all progress visible between continuation pages", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const finalPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken === "page-3") {
        return finalPage.promise;
      }
      if (request.continuationToken === "page-2") {
        return {
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "object:page-two.log",
              type: "object" as const,
              key: "page-two.log",
              displayName: "page-two.log",
              size: 2,
            },
          ],
          continuationToken: "page-3",
          isTruncated: true,
          loadedCount: 4,
          statusMessage: "Loaded second page.",
        };
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
          {
            id: "object:first-page-2.log",
            type: "object" as const,
            key: "first-page-2.log",
            displayName: "first-page-2.log",
            size: 1,
          },
          {
            id: "object:first-page-3.log",
            type: "object" as const,
            key: "first-page-3.log",
            displayName: "first-page-3.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 3,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("first-page.log")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Load all rows" }));
    const dialog = await screen.findByRole("dialog", { name: "Load All Rows dialog" });
    await user.click(within(dialog).getByRole("button", { name: "Load all rows" }));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ continuationToken: "page-3" }),
      ),
    );
    expect(await screen.findByText("Loading all rows (4 loaded).")).toBeInTheDocument();
    expect(screen.getByText("page-two.log")).toBeInTheDocument();

    await act(async () => {
      finalPage.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:final-page.log",
            type: "object" as const,
            key: "final-page.log",
            displayName: "final-page.log",
            size: 3,
          },
        ],
        isTruncated: false,
        loadedCount: 5,
        statusMessage: "End of prefix.",
      });
      await finalPage.promise;
    });

    expect(await screen.findByText("final-page.log")).toBeInTheDocument();
    expect(screen.getByText("End of prefix.")).toBeInTheDocument();
  });

  it("does not issue load-all requests when a truncated page has no continuation token", async () => {
    const listPrefix = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:first-page.log",
          type: "object" as const,
          key: "first-page.log",
          displayName: "first-page.log",
          size: 1,
        },
      ],
      isTruncated: true,
      loadedCount: 1,
      statusMessage: "Loaded first page.",
    }));
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("first-page.log")).toBeInTheDocument();
    expect(screen.getByText("Showing 1 loaded rows; more may exist.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Load all rows" }));
    const dialog = await screen.findByRole("dialog", { name: "Load All Rows dialog" });
    await user.click(within(dialog).getByRole("button", { name: "Load all rows" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Load All Rows dialog" }),
      ).not.toBeInTheDocument(),
    );
    expect(listPrefix).toHaveBeenCalledTimes(1);
    expect(screen.getByText("first-page.log")).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
    expect(screen.queryByLabelText("Cancel load all")).not.toBeInTheDocument();
  });

  it("marks the active bucket erroring when load-all fails and clears it on recovery", async () => {
    let continuationAttempts = 0;
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        continuationAttempts += 1;
        if (continuationAttempts === 1) {
          throw {
            category: "network",
            title: "Provider offline",
            message: "The provider is offline.",
            hint: "Check the endpoint or network connection.",
          } satisfies NormalizedError;
        }
        return {
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "object:next-page.log",
              type: "object" as const,
              key: "next-page.log",
              displayName: "next-page.log",
              size: 2,
            },
          ],
          isTruncated: false,
          loadedCount: 2,
          statusMessage: "End of prefix.",
        };
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("first-page.log")).toBeInTheDocument();
    let bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("verified")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Load all rows" }));
    await screen.findByText("Load All Rows");
    await user.click(screen.getAllByRole("button", { name: "Load all rows" })[1]!);

    expect(await screen.findAllByText("The provider is offline.")).toHaveLength(2);
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("error")).toBeInTheDocument();
    expect(within(bucketButton).getByText("The provider is offline.")).toBeInTheDocument();
    expect(screen.getByText("first-page.log")).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Load all rows" }));
    await screen.findByText("Load All Rows");
    await user.click(screen.getAllByRole("button", { name: "Load all rows" })[1]!);

    expect(await screen.findByText("next-page.log")).toBeInTheDocument();
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("verified")).toBeInTheDocument();
    expect(within(bucketButton).queryByText("The provider is offline.")).not.toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(3);
  });

  it("loads every page before applying a complete sort on partial prefixes", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return {
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "object:z-final.bin",
              type: "object" as const,
              key: "z-final.bin",
              displayName: "z-final.bin",
              size: 10,
            },
          ],
          isTruncated: false,
          loadedCount: 4,
          statusMessage: "End of prefix.",
        };
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:b.bin",
            type: "object" as const,
            key: "b.bin",
            displayName: "b.bin",
            size: 2,
          },
          {
            id: "object:a.bin",
            type: "object" as const,
            key: "a.bin",
            displayName: "a.bin",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 2,
        statusMessage: "Loaded first page.",
      };
    });
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("b.bin");
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByRole("button", { name: "Sort by size" }));
    expect(await screen.findByText("Load All and Sort")).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalledWith(
      expect.objectContaining({ sort: expect.anything() }),
    );

    await user.click(screen.getByRole("button", { name: "Load all and sort" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          sort: { column: "size", direction: "asc", complete: true },
        }),
      ),
    );
    expect(listPrefix).toHaveBeenLastCalledWith(
      expect.objectContaining({ continuationToken: "page-2" }),
    );
  });

  it("does not start load-all from stale dialogs after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return {
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "object:z-final.bin",
              type: "object" as const,
              key: "z-final.bin",
              displayName: "z-final.bin",
              size: 10,
            },
          ],
          isTruncated: false,
          loadedCount: 2,
          statusMessage: "End of prefix.",
        };
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:a.bin",
            type: "object" as const,
            key: "a.bin",
            displayName: "a.bin",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("a.bin");
    await user.click(screen.getByRole("button", { name: "Load all rows" }));
    const dialog = await screen.findByRole("dialog", { name: "Load All Rows dialog" });
    listPrefix.mockClear();

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByRole("button", { name: "Load all rows" }));

    expect(
      await screen.findByText(
        "Load all context changed. Open the load-all action again to continue.",
      ),
    ).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.queryByText("z-final.bin")).not.toBeInTheDocument();
  });

  it("does not apply load-all sorts after active tab changes during listing", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const nextPage = deferred<ListPrefixResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return nextPage.promise;
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:b.bin",
            type: "object" as const,
            key: "b.bin",
            displayName: "b.bin",
            size: 2,
          },
          {
            id: "object:a.bin",
            type: "object" as const,
            key: "a.bin",
            displayName: "a.bin",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 2,
        statusMessage: "Loaded first page.",
      };
    });
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("b.bin");
    vi.mocked(api.updateTab).mockClear();
    await user.click(screen.getByRole("button", { name: "Sort by size" }));
    const dialog = await screen.findByRole("dialog", { name: "Load All and Sort dialog" });
    await user.click(within(dialog).getByRole("button", { name: "Load all and sort" }));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ continuationToken: "page-2" }),
      ),
    );

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      nextPage.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:z-final.bin",
            type: "object" as const,
            key: "z-final.bin",
            displayName: "z-final.bin",
            size: 10,
          },
        ],
        isTruncated: false,
        loadedCount: 3,
        statusMessage: "End of prefix.",
      });
      await nextPage.promise;
    });

    expect(
      await screen.findByText(
        "Load all context changed. Open the load-all action again to continue.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("z-final.bin")).not.toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalledWith(
      expect.objectContaining({
        sort: { column: "size", direction: "asc", complete: true },
      }),
    );
  });

  it("does not surface load-all failures after active tab changes during listing", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const nextPage = deferred<ListPrefixResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return nextPage.promise;
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:a.bin",
            type: "object" as const,
            key: "a.bin",
            displayName: "a.bin",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("a.bin");
    await user.click(screen.getByRole("button", { name: "Load all rows" }));
    const dialog = await screen.findByRole("dialog", { name: "Load All Rows dialog" });
    await user.click(within(dialog).getByRole("button", { name: "Load all rows" }));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ continuationToken: "page-2" }),
      ),
    );

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      nextPage.reject(new Error("Late load-all failure."));
      await nextPage.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText(
        "Load all context changed. Open the load-all action again to continue.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Late load-all failure.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("sorts complete prefixes immediately and toggles direction", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();

    await user.click(screen.getByRole("button", { name: "Sort by size" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort: { column: "size", direction: "asc", complete: true } }),
      ),
    );
    expect(screen.queryByText("Load All and Sort")).not.toBeInTheDocument();
    expect(api.listPrefix).not.toHaveBeenCalled();
    const readme = screen.getByText("README.md");
    const manifest = screen.getByText("manifest.json");
    expect(
      readme.compareDocumentPosition(manifest) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Sort by size" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort: { column: "size", direction: "desc", complete: true } }),
      ),
    );
    const descendingManifest = screen.getByText("manifest.json");
    const descendingReadme = screen.getByText("README.md");
    expect(
      descendingManifest.compareDocumentPosition(descendingReadme) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("surfaces sort persistence failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByRole("button", { name: "Sort by size" }));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({ sort: { column: "size", direction: "asc", complete: true } }),
        ),
      );
      expect(
        screen.getAllByText("Sort update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      const sizeHeader = screen.getByText("Size").closest("th");
      expect(sizeHeader).toHaveAttribute("aria-sort", "none");
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("clears restored sort when jumping to a different partial prefix", async () => {
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "logs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "logs/",
        rows: [
          {
            id: "object:logs/small.bin",
            type: "object" as const,
            key: "logs/small.bin",
            displayName: "small.bin",
            size: 1,
          },
          {
            id: "object:logs/large.bin",
            type: "object" as const,
            key: "logs/large.bin",
            displayName: "large.bin",
            size: 9,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 2,
        statusMessage: "Loaded first page.",
      },
    }));
    const { api } = await renderWithMockApi({
      state: {
        sort: { column: "size", direction: "desc", complete: true },
      },
      api: { directJump },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");

    await waitFor(() => {
      const lastCall = vi.mocked(api.updateTab).mock.lastCall;
      expect(lastCall?.[0]).toEqual(expect.objectContaining({ prefix: "logs/" }));
      expect(lastCall?.[0].sort).toBeUndefined();
    });
    const small = await screen.findByText("small.bin");
    const large = await screen.findByText("large.bin");
    expect(small.compareDocumentPosition(large) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows the row soft-ceiling guard when direct jump loads a large partial prefix", async () => {
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "logs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "logs/",
        rows: [
          {
            id: "object:logs/a.log",
            type: "object" as const,
            key: "logs/a.log",
            displayName: "a.log",
            size: 1,
          },
          {
            id: "object:logs/b.log",
            type: "object" as const,
            key: "logs/b.log",
            displayName: "b.log",
            size: 2,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 2,
        statusMessage: "Loaded first page.",
      },
    }));
    await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { directJump },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");

    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    expect(screen.getByText("Loaded 2 rows; row soft ceiling reached.")).toBeInTheDocument();
    expect(
      screen.getByText(
        "2 rows are loaded and more rows are available. Continuing may use substantial memory.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("a.log")).toBeInTheDocument();
    expect(screen.getByText("b.log")).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
  });

  it("requires a higher row soft ceiling before enabling persistence", async () => {
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "logs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "logs/",
        rows: [
          {
            id: "object:logs/a.log",
            type: "object" as const,
            key: "logs/a.log",
            displayName: "a.log",
            size: 1,
          },
          {
            id: "object:logs/b.log",
            type: "object" as const,
            key: "logs/b.log",
            displayName: "b.log",
            size: 2,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 2,
        statusMessage: "Loaded first page.",
      },
    }));
    const { api } = await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { directJump },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");
    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();

    const ceilingInput = screen.getByLabelText("New row soft ceiling");
    await user.clear(ceilingInput);
    await user.type(ceilingInput, "2");

    expect(screen.getByRole("button", { name: "Raise row soft ceiling" })).toBeDisabled();

    await user.clear(ceilingInput);
    await user.type(ceilingInput, "6000");

    expect(screen.getByRole("button", { name: "Raise row soft ceiling" })).toBeEnabled();
    expect(api.setRowSoftCeiling).not.toHaveBeenCalled();
  });

  it("keeps the row soft-ceiling dialog open when persistence fails", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "logs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "logs/",
        rows: [
          {
            id: "object:logs/a.log",
            type: "object" as const,
            key: "logs/a.log",
            displayName: "a.log",
            size: 1,
          },
          {
            id: "object:logs/b.log",
            type: "object" as const,
            key: "logs/b.log",
            displayName: "b.log",
            size: 2,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 2,
        statusMessage: "Loaded first page.",
      },
    }));
    const { api } = await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: {
        directJump,
        setRowSoftCeiling: vi.fn(async () => {
          throw new Error("Config store unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await screen.findByText("manifest.json");
      await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");
      expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();

      await user.clear(screen.getByLabelText("New row soft ceiling"));
      await user.type(screen.getByLabelText("New row soft ceiling"), "6000");
      await user.click(screen.getByRole("button", { name: "Raise row soft ceiling" }));

      await waitFor(() => expect(api.setRowSoftCeiling).toHaveBeenCalledWith(6000));
      await waitFor(() =>
        expect(
          screen.getAllByText("Row soft ceiling save failed: Config store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(screen.getByRole("dialog", { name: "Row Soft Ceiling dialog" })).toBeInTheDocument();
      expect(screen.getByLabelText("New row soft ceiling")).toHaveValue(6000);
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not restore stale active tabs after row soft-ceiling persistence", async () => {
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "logs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "logs/",
        rows: [
          {
            id: "object:logs/a.log",
            type: "object" as const,
            key: "logs/a.log",
            displayName: "a.log",
            size: 1,
          },
          {
            id: "object:logs/b.log",
            type: "object" as const,
            key: "logs/b.log",
            displayName: "b.log",
            size: 2,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 2,
        statusMessage: "Loaded first page.",
      },
    }));
    const staleSnapshot = makeActiveTabSwitchSnapshot(makeState());
    staleSnapshot.config.rowSoftCeiling = 6000;
    const { api } = await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: {
        directJump,
        setRowSoftCeiling: vi.fn(async () => staleSnapshot),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");
    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("New row soft ceiling"));
    await user.type(screen.getByLabelText("New row soft ceiling"), "6000");
    await user.click(screen.getByRole("button", { name: "Raise row soft ceiling" }));

    await waitFor(() => expect(api.setRowSoftCeiling).toHaveBeenCalledWith(6000));
    expect(
      screen.queryByRole("dialog", { name: "Row Soft Ceiling dialog" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
  });

  it("stops load-all at the row soft ceiling until the user raises it", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return {
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "object:d.bin",
              type: "object" as const,
              key: "d.bin",
              displayName: "d.bin",
              size: 4,
            },
            {
              id: "object:e.bin",
              type: "object" as const,
              key: "e.bin",
              displayName: "e.bin",
              size: 5,
            },
          ],
          continuationToken: "page-3",
          isTruncated: true,
          loadedCount: 5,
          statusMessage: "Loaded second page.",
        };
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:a.bin",
            type: "object" as const,
            key: "a.bin",
            displayName: "a.bin",
            size: 1,
          },
          {
            id: "object:b.bin",
            type: "object" as const,
            key: "b.bin",
            displayName: "b.bin",
            size: 2,
          },
          {
            id: "object:c.bin",
            type: "object" as const,
            key: "c.bin",
            displayName: "c.bin",
            size: 3,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 3,
        statusMessage: "Loaded first page.",
      };
    });
    const { api } = await renderWithMockApi({
      config: { rowSoftCeiling: 4 },
      api: { listPrefix },
    });
    const user = userEvent.setup();

    await screen.findByText("a.bin");
    await user.click(screen.getByRole("button", { name: "Load all rows" }));
    await screen.findByText("Load All Rows");
    await user.click(screen.getAllByRole("button", { name: "Load all rows" })[1]!);

    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
    expect(listPrefix).toHaveBeenLastCalledWith(
      expect.objectContaining({ continuationToken: "page-2" }),
    );

    await user.clear(screen.getByLabelText("New row soft ceiling"));
    await user.type(screen.getByLabelText("New row soft ceiling"), "6000");
    await user.click(screen.getByRole("button", { name: "Raise row soft ceiling" }));

    expect(api.setRowSoftCeiling).toHaveBeenCalledWith(6000);
  });

  it("does not start load-all when the current rows are already at the soft ceiling", async () => {
    const listPrefix = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:a.bin",
          type: "object" as const,
          key: "a.bin",
          displayName: "a.bin",
          size: 1,
        },
        {
          id: "object:b.bin",
          type: "object" as const,
          key: "b.bin",
          displayName: "b.bin",
          size: 2,
        },
      ],
      continuationToken: "page-2",
      isTruncated: true,
      loadedCount: 2,
      statusMessage: "Loaded first page.",
    }));
    await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { listPrefix },
    });
    const user = userEvent.setup();

    await screen.findByText("a.bin");
    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep row soft ceiling" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Row Soft Ceiling dialog" }),
      ).not.toBeInTheDocument(),
    );
    listPrefix.mockClear();

    await user.click(screen.getByRole("button", { name: "Load all rows" }));
    await screen.findByText("Load All Rows");
    await user.click(screen.getAllByRole("button", { name: "Load all rows" })[1]!);

    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    expect(screen.getByText("Loaded 2 rows; row soft ceiling reached.")).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.getByText("More available")).toBeInTheDocument();
  });

  it("cancels an in-progress load-all prefix listing", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const nextPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return nextPage.promise;
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:a.bin",
            type: "object" as const,
            key: "a.bin",
            displayName: "a.bin",
            size: 1,
          },
          {
            id: "object:b.bin",
            type: "object" as const,
            key: "b.bin",
            displayName: "b.bin",
            size: 2,
          },
          {
            id: "object:c.bin",
            type: "object" as const,
            key: "c.bin",
            displayName: "c.bin",
            size: 3,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 3,
        statusMessage: "Loaded first page.",
      };
    });
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("a.bin");
    await user.click(screen.getByRole("button", { name: "Load all rows" }));
    await screen.findByText("Load All Rows");
    await user.click(screen.getAllByRole("button", { name: "Load all rows" })[1]!);
    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    const requestId = listPrefix.mock.calls[1]?.[0].requestId;

    await user.click(await screen.findByLabelText("Cancel load all rows"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    expect(await screen.findByText("Canceling load all.")).toBeInTheDocument();

    nextPage.resolve({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:d.bin",
          type: "object" as const,
          key: "d.bin",
          displayName: "d.bin",
          size: 4,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    });

    expect(await screen.findByText("Load all canceled after 3 loaded.")).toBeInTheDocument();
    expect(screen.queryByText("d.bin")).not.toBeInTheDocument();
  });

  it("keeps load-all cancellation visible when the canceled request rejects", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const nextPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return nextPage.promise;
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:a.bin",
            type: "object" as const,
            key: "a.bin",
            displayName: "a.bin",
            size: 1,
          },
          {
            id: "object:b.bin",
            type: "object" as const,
            key: "b.bin",
            displayName: "b.bin",
            size: 2,
          },
          {
            id: "object:c.bin",
            type: "object" as const,
            key: "c.bin",
            displayName: "c.bin",
            size: 3,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 3,
        statusMessage: "Loaded first page.",
      };
    });
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("a.bin");
    await user.click(screen.getByRole("button", { name: "Load all rows" }));
    await screen.findByText("Load All Rows");
    await user.click(screen.getAllByRole("button", { name: "Load all rows" })[1]!);
    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    const requestId = listPrefix.mock.calls[1]?.[0].requestId;

    await user.click(await screen.findByLabelText("Cancel load all rows"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    expect(await screen.findByText("Canceling load all.")).toBeInTheDocument();

    await act(async () => {
      nextPage.reject(new Error("Provider aborted the load-all request."));
      await nextPage.promise.catch(() => undefined);
    });

    expect(await screen.findByText("Load all canceled after 3 loaded.")).toBeInTheDocument();
    expect(screen.queryByText("Provider aborted the load-all request.")).not.toBeInTheDocument();
  });

  it("surfaces load-all cancellation delivery failures without unhandled rejection", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const nextPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return nextPage.promise;
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:a.bin",
            type: "object" as const,
            key: "a.bin",
            displayName: "a.bin",
            size: 1,
          },
          {
            id: "object:b.bin",
            type: "object" as const,
            key: "b.bin",
            displayName: "b.bin",
            size: 2,
          },
          {
            id: "object:c.bin",
            type: "object" as const,
            key: "c.bin",
            displayName: "c.bin",
            size: 3,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 3,
        statusMessage: "Loaded first page.",
      };
    });
    const { api } = await renderWithMockApi({
      api: {
        listPrefix,
        cancelListPrefixRequest: vi.fn(async () => {
          throw new Error("Cancel IPC unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await screen.findByText("a.bin");
      await user.click(screen.getByRole("button", { name: "Load all rows" }));
      await screen.findByText("Load All Rows");
      await user.click(screen.getAllByRole("button", { name: "Load all rows" })[1]!);
      await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
      const requestId = listPrefix.mock.calls[1]?.[0].requestId;

      await user.click(await screen.findByLabelText("Cancel load all rows"));

      expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
      expect(
        (await screen.findAllByText("Cancel load all failed: Cancel IPC unavailable.")).length,
      ).toBeGreaterThan(0);
      await nextTick();
      expect(unhandled).toEqual([]);

      nextPage.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:d.bin",
            type: "object" as const,
            key: "d.bin",
            displayName: "d.bin",
            size: 4,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      });

      expect(await screen.findByText("Load all canceled after 3 loaded.")).toBeInTheDocument();
      expect(screen.queryByText("d.bin")).not.toBeInTheDocument();
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("ignores stale load-all responses after a direct path jump", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const nextPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return nextPage.promise;
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:a.bin",
            type: "object" as const,
            key: "a.bin",
            displayName: "a.bin",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "logs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "logs/",
        rows: [
          {
            id: "object:logs/run.log",
            type: "object" as const,
            key: "logs/run.log",
            displayName: "run.log",
            size: 32,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({ api: { directJump, listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("a.bin");
    vi.mocked(api.updateTab).mockClear();
    await user.click(screen.getByRole("button", { name: "Load all rows" }));
    await screen.findByText("Load All Rows");
    await user.click(screen.getAllByRole("button", { name: "Load all rows" })[1]!);
    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");

    expect(await screen.findByText("run.log")).toBeInTheDocument();
    nextPage.resolve({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:d.bin",
          type: "object" as const,
          key: "d.bin",
          displayName: "d.bin",
          size: 4,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    });
    await Promise.resolve();

    expect(screen.queryByText("d.bin")).not.toBeInTheDocument();
    expect(screen.getByText("run.log")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
  });

  it("prefetches the next page near the list end without duplicate continuation requests", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const nextPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return nextPage.promise;
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({ api: { listPrefix } });

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    makeScrollableNearEnd(objectList);

    fireEvent.scroll(objectList);
    fireEvent.scroll(objectList);

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    expect(listPrefix).toHaveBeenLastCalledWith(
      expect.objectContaining({ continuationToken: "page-2" }),
    );
    expect(await screen.findByText("Loading next page.")).toBeInTheDocument();

    fireEvent.scroll(objectList);
    await nextTick();

    expect(listPrefix).toHaveBeenCalledTimes(2);

    nextPage.resolve({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:next-page.log",
          type: "object" as const,
          key: "next-page.log",
          displayName: "next-page.log",
          size: 2,
        },
      ],
      isTruncated: false,
      loadedCount: 2,
      statusMessage: "End of prefix.",
    });

    expect(await screen.findByText("next-page.log")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("does not prefetch the next page while the list is away from the end", async () => {
    const listPrefix = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:first-page.log",
          type: "object" as const,
          key: "first-page.log",
          displayName: "first-page.log",
          size: 1,
        },
      ],
      continuationToken: "page-2",
      isTruncated: true,
      loadedCount: 1,
      statusMessage: "Loaded first page.",
    }));
    await renderWithMockApi({ api: { listPrefix } });

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    makeScrollableAwayFromEnd(objectList);

    fireEvent.scroll(objectList);
    await nextTick();

    expect(listPrefix).toHaveBeenCalledTimes(1);
    expect(screen.getByText("More available")).toBeInTheDocument();
    expect(screen.queryByLabelText("Cancel next page load")).not.toBeInTheDocument();
  });

  it("does not prefetch near the list end without a continuation token", async () => {
    const listPrefix = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:complete.log",
          type: "object" as const,
          key: "complete.log",
          displayName: "complete.log",
          size: 1,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    await renderWithMockApi({ api: { listPrefix } });

    await screen.findByText("complete.log");
    const objectList = screen.getByLabelText("Object list");
    listPrefix.mockClear();
    makeScrollableNearEnd(objectList);

    fireEvent.scroll(objectList);
    await nextTick();

    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.getByText("End of prefix.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Cancel next page load")).not.toBeInTheDocument();
  });

  it("ignores next-page prefetch rows after active tab snapshot changes", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const nextPage = deferred<ListPrefixResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return nextPage.promise;
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectList);

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      nextPage.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:late-next-page.log",
            type: "object",
            key: "late-next-page.log",
            displayName: "late-next-page.log",
            size: 2,
          },
        ],
        isTruncated: false,
        loadedCount: 2,
        statusMessage: "End of prefix.",
      });
      await nextPage.promise;
    });

    expect(
      await screen.findByText("Prefix context changed. Refresh again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByText("late-next-page.log")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("blocks automatic next-page prefetch at the row soft ceiling", async () => {
    const listPrefix = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:a.log",
          type: "object" as const,
          key: "a.log",
          displayName: "a.log",
          size: 1,
        },
        {
          id: "object:b.log",
          type: "object" as const,
          key: "b.log",
          displayName: "b.log",
          size: 2,
        },
      ],
      continuationToken: "page-2",
      isTruncated: true,
      loadedCount: 2,
      statusMessage: "Loaded first page.",
    }));
    await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { listPrefix },
    });
    const user = userEvent.setup();

    await screen.findByText("a.log");
    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep row soft ceiling" }));
    expect(screen.queryByText("Row Soft Ceiling")).not.toBeInTheDocument();
    listPrefix.mockClear();

    const objectList = screen.getByLabelText("Object list");
    makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectList);

    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.getByText("More available")).toBeInTheDocument();
  });

  it("opens the row soft-ceiling guard when next-page prefetch reaches the ceiling", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const nextPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return nextPage.promise;
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { listPrefix },
    });

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectList);

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    expect(listPrefix).toHaveBeenLastCalledWith(
      expect.objectContaining({ continuationToken: "page-2" }),
    );

    await act(async () => {
      nextPage.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:second-page.log",
            type: "object" as const,
            key: "second-page.log",
            displayName: "second-page.log",
            size: 2,
          },
        ],
        continuationToken: "page-3",
        isTruncated: true,
        loadedCount: 2,
        statusMessage: "Loaded second page.",
      });
      await nextPage.promise;
    });

    expect(await screen.findByText("second-page.log")).toBeInTheDocument();
    expect(screen.getByText("Loaded 2 rows; row soft ceiling reached.")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Row Soft Ceiling dialog" })).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
  });

  it("cancels an in-progress next-page prefetch without appending late rows", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const nextPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return nextPage.promise;
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectList);

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    const requestId = listPrefix.mock.calls[1]?.[0].requestId;
    await user.click(await screen.findByLabelText("Cancel next page load"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    expect(await screen.findByText("Canceling next page load.")).toBeInTheDocument();

    nextPage.resolve({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:late-next-page.log",
          type: "object" as const,
          key: "late-next-page.log",
          displayName: "late-next-page.log",
          size: 2,
        },
      ],
      isTruncated: false,
      loadedCount: 2,
      statusMessage: "End of prefix.",
    });

    expect(await screen.findByText("Next page load canceled.")).toBeInTheDocument();
    expect(screen.getByText("first-page.log")).toBeInTheDocument();
    expect(screen.queryByText("late-next-page.log")).not.toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
  });

  it("keeps next-page cancellation visible when the canceled request rejects", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const nextPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return nextPage.promise;
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectList);

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    const requestId = listPrefix.mock.calls[1]?.[0].requestId;
    await user.click(await screen.findByLabelText("Cancel next page load"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    expect(await screen.findByText("Canceling next page load.")).toBeInTheDocument();

    await act(async () => {
      nextPage.reject(new Error("Provider aborted the continuation request."));
      await nextPage.promise.catch(() => undefined);
    });

    expect(await screen.findByText("Next page load canceled.")).toBeInTheDocument();
    expect(screen.getByText("first-page.log")).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
    expect(
      screen.queryByText("Provider aborted the continuation request."),
    ).not.toBeInTheDocument();
  });

  it("surfaces next-page cancellation delivery failures without unhandled rejection", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const nextPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return nextPage.promise;
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    const { api } = await renderWithMockApi({
      api: {
        listPrefix,
        cancelListPrefixRequest: vi.fn(async () => {
          throw new Error("Cancel IPC unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await screen.findByText("first-page.log");
      const objectList = screen.getByLabelText("Object list");
      makeScrollableNearEnd(objectList);
      fireEvent.scroll(objectList);

      await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
      const requestId = listPrefix.mock.calls[1]?.[0].requestId;
      await user.click(await screen.findByLabelText("Cancel next page load"));

      expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
      expect(
        (await screen.findAllByText("Cancel next page load failed: Cancel IPC unavailable."))
          .length,
      ).toBeGreaterThan(0);
      await nextTick();
      expect(unhandled).toEqual([]);

      nextPage.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:late-next-page.log",
            type: "object" as const,
            key: "late-next-page.log",
            displayName: "late-next-page.log",
            size: 2,
          },
        ],
        isTruncated: false,
        loadedCount: 2,
        statusMessage: "End of prefix.",
      });

      expect(await screen.findByText("Next page load canceled.")).toBeInTheDocument();
      expect(screen.getByText("first-page.log")).toBeInTheDocument();
      expect(screen.queryByText("late-next-page.log")).not.toBeInTheDocument();
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("clears the loading state when next-page prefetch fails", async () => {
    let continuationAttempts = 0;
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        continuationAttempts += 1;
        if (continuationAttempts === 1) {
          throw {
            category: "network",
            title: "Provider offline",
            message: "The provider is offline.",
            hint: "Check the endpoint or network connection.",
          } satisfies NormalizedError;
        }
        return {
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "object:next-page.log",
              type: "object" as const,
              key: "next-page.log",
              displayName: "next-page.log",
              size: 2,
            },
          ],
          isTruncated: false,
          loadedCount: 2,
          statusMessage: "End of prefix.",
        };
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({ api: { listPrefix } });

    await screen.findByText("first-page.log");
    let bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("verified")).toBeInTheDocument();
    const objectList = screen.getByLabelText("Object list");
    makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectList);

    expect(await screen.findAllByText("The provider is offline.")).toHaveLength(2);
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("error")).toBeInTheDocument();
    expect(within(bucketButton).getByText("The provider is offline.")).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);

    fireEvent.scroll(objectList);

    expect(await screen.findByText("next-page.log")).toBeInTheDocument();
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("verified")).toBeInTheDocument();
    expect(within(bucketButton).queryByText("The provider is offline.")).not.toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(3);
  });

  it("uses a generic fallback when next-page prefetch fails with an unstructured error", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return Promise.reject("provider failed");
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({ api: { listPrefix } });

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectList);

    expect(await screen.findByText("Next page load failed.")).toBeInTheDocument();
    expect(screen.getByText("first-page.log")).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("surfaces plain Error messages when next-page prefetch fails", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        throw new Error("Continuation token expired.");
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({ api: { listPrefix } });

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectList);

    expect(await screen.findByText("Continuation token expired.")).toBeInTheDocument();
    expect(screen.getByText("first-page.log")).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("uses a generic fallback when prefix loading fails with an unstructured error", async () => {
    const listPrefix = vi.fn(() => Promise.reject("provider failed"));
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByRole("button", { name: "Refresh to load" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh to load" }));
    expect(await screen.findAllByText("Prefix load failed.")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Retry refresh" })).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("keeps loaded rows visible when manual refresh fails", async () => {
    const listPrefix = vi
      .fn()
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
          {
            id: "object:README.md",
            type: "object" as const,
            key: "README.md",
            displayName: "README.md",
            size: 1200,
          },
        ],
        isTruncated: false,
        loadedCount: 2,
        statusMessage: "End of prefix.",
      })
      .mockRejectedValueOnce(new Error("Provider offline"));
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh" }));

    expect(await screen.findByText("Provider offline")).toBeInTheDocument();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(screen.getByText("README.md")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("surfaces refresh state persistence failures without marking the bucket erroring", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByRole("button", { name: "Refresh" }));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            bucket: "example-backups",
            loaded: true,
            selectedKeys: [],
            selectedRowIds: [],
          }),
        ),
      );
      expect(
        screen.getAllByText("Prefix state update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
      expect(within(bucketButton).getByText("verified")).toBeInTheDocument();
      expect(within(bucketButton).queryByText("State store unavailable.")).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("marks the active bucket erroring when prefix refresh fails and clears it on recovery", async () => {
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
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce(prefixResult)
      .mockRejectedValueOnce({
        category: "network",
        title: "Provider offline",
        message: "The provider is offline.",
        hint: "Check the endpoint or network connection.",
      } satisfies NormalizedError)
      .mockResolvedValueOnce(prefixResult);
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    let bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("verified")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refresh" }));

    expect(await screen.findAllByText("The provider is offline.")).toHaveLength(2);
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("error")).toBeInTheDocument();
    expect(within(bucketButton).getByText("The provider is offline.")).toBeInTheDocument();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(3));
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("verified")).toBeInTheDocument();
    expect(within(bucketButton).queryByText("The provider is offline.")).not.toBeInTheDocument();
  });

  it("surfaces throttling prefix refresh failures as bucket health errors", async () => {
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
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce(prefixResult)
      .mockRejectedValueOnce({
        category: "throttling",
        title: "Provider throttled the request",
        message: "The provider is slowing requests down.",
        hint: "Bucky will back off through the SDK retry policy; retry later if the operation fails.",
        httpStatus: 429,
        providerRequestId: "REQ-RATE-LIMIT",
        retryCount: 2,
      } satisfies NormalizedError);
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refresh" }));

    expect(await screen.findAllByText("The provider is slowing requests down.")).toHaveLength(2);
    const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("error")).toBeInTheDocument();
    expect(
      within(bucketButton).getByText("The provider is slowing requests down."),
    ).toBeInTheDocument();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
  });

  it("cancels an in-progress prefix refresh without replacing visible rows", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const refreshResult = deferred<ListPrefixResult>();
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:initial.log",
            type: "object" as const,
            key: "initial.log",
            displayName: "initial.log",
            size: 1,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      })
      .mockImplementationOnce(() => refreshResult.promise);
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("initial.log")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    const requestId = listPrefix.mock.calls[1]?.[0].requestId;
    await user.click(await screen.findByLabelText("Cancel prefix load"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    expect(await screen.findByText("Canceling prefix load.")).toBeInTheDocument();
    expect(screen.getByText("initial.log")).toBeInTheDocument();

    refreshResult.resolve({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:late-refresh.log",
          type: "object" as const,
          key: "late-refresh.log",
          displayName: "late-refresh.log",
          size: 2,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    });

    expect(await screen.findByText("Prefix load canceled.")).toBeInTheDocument();
    expect(screen.getByText("initial.log")).toBeInTheDocument();
    expect(screen.queryByText("late-refresh.log")).not.toBeInTheDocument();
  });

  it("keeps prefix refresh cancellation visible when the canceled request rejects", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const refreshResult = deferred<ListPrefixResult>();
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:initial.log",
            type: "object" as const,
            key: "initial.log",
            displayName: "initial.log",
            size: 1,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      })
      .mockImplementationOnce(() => refreshResult.promise);
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("initial.log")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    const requestId = listPrefix.mock.calls[1]?.[0].requestId;
    await user.click(await screen.findByLabelText("Cancel prefix load"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    expect(await screen.findByText("Canceling prefix load.")).toBeInTheDocument();

    await act(async () => {
      refreshResult.reject(new Error("Provider aborted the prefix request."));
      await refreshResult.promise.catch(() => undefined);
    });

    expect(await screen.findByText("Prefix load canceled.")).toBeInTheDocument();
    expect(screen.getByText("initial.log")).toBeInTheDocument();
    expect(screen.queryByText("Provider aborted the prefix request.")).not.toBeInTheDocument();
  });

  it("shows the row soft-ceiling guard when manual refresh loads a large partial prefix", async () => {
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:initial.log",
            type: "object" as const,
            key: "initial.log",
            displayName: "initial.log",
            size: 1,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      })
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:a.log",
            type: "object" as const,
            key: "a.log",
            displayName: "a.log",
            size: 1,
          },
          {
            id: "object:b.log",
            type: "object" as const,
            key: "b.log",
            displayName: "b.log",
            size: 2,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 2,
        statusMessage: "Loaded first page.",
      });
    await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { listPrefix },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("initial.log")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh" }));

    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    expect(screen.getByText("Loaded 2 rows; row soft ceiling reached.")).toBeInTheDocument();
    expect(screen.getByText("a.log")).toBeInTheDocument();
    expect(screen.getByText("b.log")).toBeInTheDocument();
    expect(screen.queryByText("initial.log")).not.toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("offers an in-pane retry when manual refresh fails on an empty prefix", async () => {
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "",
        rows: [],
        isTruncated: false,
        loadedCount: 0,
        statusMessage: "End of prefix.",
      })
      .mockRejectedValueOnce(new Error("Provider offline"))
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
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findAllByText("End of prefix.")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Refresh to load" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refresh" }));

    expect(await screen.findAllByText("Provider offline")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Retry refresh" }));

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(3);
  });

  it("opens the command palette with Ctrl-K", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");

    expect(await screen.findByText("Refresh")).toBeInTheDocument();
    expect(screen.getByText("Edit Active Connection")).toBeInTheDocument();
    expect(screen.getByText("Test Active Connection")).toBeInTheDocument();
    expect(screen.getByText("Select All Loaded")).toBeInTheDocument();
    expect(screen.queryByText("Download Selection")).not.toBeInTheDocument();
    expect(screen.queryByText("Copy Keys")).not.toBeInTheDocument();
  });

  it("opens the command palette with Meta-K", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.keyboard("{Meta>}k{/Meta}");

    expect(await screen.findByRole("textbox", { name: "Command palette" })).toHaveFocus();
    expect(screen.getByText("Refresh")).toBeInTheDocument();
    expect(screen.getByText("Select All Loaded")).toBeInTheDocument();
  });

  it("refreshes the active prefix from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.listPrefix).mockClear();

    await user.keyboard("{Control>}k{/Control}");
    const results = document.querySelector(".palette-results");
    expect(results).toBeInstanceOf(HTMLElement);
    await user.click(within(results as HTMLElement).getByRole("button", { name: "Refresh" }));

    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          prefix: "",
          requestId: expect.stringMatching(/^prefix-/u),
        }),
      ),
    );
    expect(screen.queryByRole("textbox", { name: "Command palette" })).not.toBeInTheDocument();
  });

  it("opens the command palette from the native menu with a fresh query", async () => {
    const { api } = await renderWithMockApi({
      state: {
        bucket: undefined,
        loaded: false,
      },
    });
    const user = userEvent.setup();

    await emitNativeMenuCommand(api, "command-palette");
    const firstInput = await screen.findByRole("textbox", { name: "Command palette" });
    await user.type(firstInput, "zzzzzz");
    expect(screen.getByRole("status")).toHaveTextContent("No matching commands");

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: "Command palette" })).not.toBeInTheDocument(),
    );

    await emitNativeMenuCommand(api, "command-palette");
    const reopenedInput = await screen.findByRole("textbox", { name: "Command palette" });
    const results = document.querySelector(".palette-results");
    expect(results).toBeInstanceOf(HTMLElement);
    const paletteResults = within(results as HTMLElement);

    expect(reopenedInput).toHaveValue("");
    expect(paletteResults.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
    expect(paletteResults.queryByRole("status")).not.toBeInTheDocument();
  });

  it("uses native menu commands without rendering a duplicate app menu", async () => {
    const { api } = await renderWithMockApi();

    expect(screen.queryByRole("button", { name: "Providers menu" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "File menu" })).not.toBeInTheDocument();

    await emitNativeMenuCommand(api, "new-connection");

    expect(
      await screen.findByRole("dialog", { name: "New Connection dialog" }),
    ).toBeInTheDocument();
  });

  it("ignores native layout commands before the startup snapshot loads", async () => {
    const snapshotLoad = deferred<RendererSnapshot>();
    const { api } = await renderWithMockApi({
      api: {
        snapshot: vi.fn(() => snapshotLoad.promise),
      },
    });

    await emitNativeMenuCommand(api, "toggle-inspector");
    await emitNativeMenuCommand(api, "toggle-transfers");
    await emitNativeMenuCommand(api, "toggle-diagnostics");

    await nextTick();
    expect(api.setLayout).not.toHaveBeenCalled();
    expect(screen.queryByText("Diagnostics")).not.toBeInTheDocument();

    await act(async () => {
      snapshotLoad.resolve(makeSnapshot(makeState()));
      await snapshotLoad.promise;
    });
    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
  });

  it("runs selection actions from the native menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await selectManifest(user);
    vi.mocked(api.updateTab).mockClear();

    await emitNativeMenuCommand(api, "copy-key");
    expect(writeText).toHaveBeenLastCalledWith("manifest.json");

    await emitNativeMenuCommand(api, "copy-uri");
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/manifest.json");

    await emitNativeMenuCommand(api, "select-all");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "manifest.json", "README.md"],
          selectedRowIds: ["prefix:configs/", "object:manifest.json", "object:README.md"],
        }),
      ),
    );

    await emitNativeMenuCommand(api, "download");
    expect(await screen.findByLabelText("Download destination")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Close dialog"));
    await waitFor(() =>
      expect(screen.queryByLabelText("Download destination")).not.toBeInTheDocument(),
    );

    vi.mocked(api.listPrefix).mockClear();
    await emitNativeMenuCommand(api, "refresh");
    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          prefix: "",
        }),
      ),
    );

    await emitNativeMenuCommand(api, "edit-connection");
    const dialog = await screen.findByRole("dialog", { name: "Connection dialog" });
    expect(within(dialog).getByLabelText("Display name")).toHaveValue("AWS");
  });

  it("ignores native refresh commands while a connection shell has no bucket", async () => {
    const { api } = await renderWithMockApi({
      state: {
        bucket: undefined,
        loaded: false,
      },
    });

    await screen.findByLabelText("Open bucket example-backups");
    vi.mocked(api.listPrefix).mockClear();

    await emitNativeMenuCommand(api, "refresh");

    await nextTick();
    expect(api.listPrefix).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
  });

  it("ignores unavailable connection import from the native menu", async () => {
    const { api } = await renderWithMockApi({
      capabilities: {
        importAwsReadable: false,
        importRcloneReadable: false,
      },
    });

    await emitNativeMenuCommand(api, "import-connections");

    expect(api.importCandidates).not.toHaveBeenCalled();
  });

  it("runs connection import from the native menu when only rclone import is readable", async () => {
    const importCandidates = vi.fn(async () => []);
    const { api } = await renderWithMockApi({
      capabilities: {
        importAwsReadable: false,
        importRcloneReadable: true,
      },
      api: { importCandidates },
    });
    await screen.findByText("manifest.json");

    await emitNativeMenuCommand(api, "import-connections");

    await waitFor(() => expect(api.importCandidates).toHaveBeenCalledOnce());
    const dialog = await screen.findByRole("dialog", { name: "New Connection dialog" });
    expect(within(dialog).getByText("No importable connections found.")).toBeInTheDocument();
  });

  it("runs direct path jumps from command palette path results", async () => {
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "configs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "configs/",
        rows: [
          makeObjectRow({
            key: "configs/app.json",
            prefix: "configs/",
            type: "object",
            size: 128,
          }),
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({ api: { directJump } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.keyboard("{Control>}k{/Control}");
    await user.type(await screen.findByRole("textbox", { name: "Command palette" }), "configs/");
    await user.click(screen.getByRole("button", { name: "Jump to Path: configs/" }));

    await waitFor(() =>
      expect(api.directJump).toHaveBeenCalledWith(connectionId, "example-backups", "configs/"),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "example-backups",
          prefix: "configs/",
          selectedKeys: [],
        }),
      ),
    );
    expect(await screen.findByText("app.json")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
  });

  it("runs provider import, bucket refresh, and theme commands from the palette", async () => {
    const listBuckets = vi.fn(async () => [
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      { name: "logs", status: "verified" as const, manuallyPinned: false },
    ]);
    const importCandidates = vi.fn(async () => []);
    const { api } = await renderWithMockApi({ api: { importCandidates, listBuckets } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.listBuckets).mockClear();

    await emitNativeMenuCommand(api, "import-connections");

    await waitFor(() => expect(api.importCandidates).toHaveBeenCalledOnce());
    await user.click(await screen.findByLabelText("Close dialog"));

    vi.mocked(api.importCandidates).mockClear();
    await runPaletteCommand(user, "Import Connections", "import");

    await waitFor(() => expect(api.importCandidates).toHaveBeenCalledOnce());
    await user.click(await screen.findByLabelText("Close dialog"));

    await user.keyboard("{Control>}k{/Control}");
    const goInput = await screen.findByRole("textbox", { name: "Command palette" });
    await user.type(goInput, "Bucket");
    const goResults = document.querySelector(".palette-results");
    expect(goResults).toBeInstanceOf(HTMLElement);
    const goCommands = within(goResults as HTMLElement);
    expect(goInput).toHaveValue("Bucket");
    expect(goCommands.getByRole("button", { name: "Add Manual Bucket" })).toBeInTheDocument();
    expect(goCommands.getByRole("button", { name: "Open Bucket: logs" })).toBeInTheDocument();
    await user.click(goCommands.getByRole("button", { name: "Refresh Buckets" }));

    await waitFor(() => expect(api.listBuckets).toHaveBeenLastCalledWith(connectionId));

    await user.keyboard("{Control>}k{/Control}");
    const themeInput = await screen.findByRole("textbox", { name: "Command palette" });
    await user.type(themeInput, "Theme");
    const themeResults = document.querySelector(".palette-results");
    expect(themeResults).toBeInstanceOf(HTMLElement);
    await user.click(
      within(themeResults as HTMLElement).getByRole("button", { name: "Cycle Theme" }),
    );

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("light");
  });

  it("runs workspace commands from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await runPaletteCommand(user, "Focus Path Bar", "focus");
    expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toHaveFocus();

    await runPaletteCommand(user, "Toggle Inspector", "inspector");
    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ inspectorOpen: false }),
      ),
    );

    await runPaletteCommand(user, "Toggle Transfers", "transfers");
    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferDrawerOpen: false }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Transfers" })).not.toBeInTheDocument(),
    );

    await runPaletteCommand(user, "Open Diagnostics", "diagnostics");
    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ diagnosticsOpen: true }),
      ),
    );
    expect(await screen.findByLabelText("Diagnostics")).toBeInTheDocument();

    await runPaletteCommand(user, "Close Diagnostics", "diagnostics");
    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ diagnosticsOpen: false }),
      ),
    );
    expect(screen.queryByLabelText("Diagnostics")).not.toBeInTheDocument();

    vi.mocked(api.updateTab).mockClear();
    await runPaletteCommand(user, "New Tab", "new tab");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          loaded: false,
          prefix: "",
        }),
      ),
    );
    const newTab = vi.mocked(api.updateTab).mock.calls.at(-1)?.[0];
    expect(newTab).toBeDefined();

    vi.mocked(api.closeTab).mockClear();
    await runPaletteCommand(user, "Close Tab", "close tab");
    await waitFor(() => expect(api.closeTab).toHaveBeenLastCalledWith(newTab!.id));
  });

  it("runs selected object actions from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await selectManifest(user);

    await runPaletteCommand(user, "Copy Keys", "copy keys");
    expect(writeText).toHaveBeenLastCalledWith("manifest.json");

    await runPaletteCommand(user, "Copy S3 URIs", "copy s3");
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/manifest.json");

    vi.mocked(api.preview).mockClear();
    await runPaletteCommand(user, "Preview Object", "preview");
    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: "example-backups",
          key: "manifest.json",
        }),
      ),
    );
    expectPreviewOverlay();
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Object preview" })).not.toBeInTheDocument(),
    );

    await runPaletteCommand(user, "Create Presigned URL", "presigned");
    expect(await screen.findByRole("dialog", { name: "Presigned GET dialog" })).toBeInTheDocument();
    await user.click(screen.getByLabelText("Close dialog"));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Presigned GET dialog" }),
      ).not.toBeInTheDocument(),
    );

    await runPaletteCommand(user, "Edit Metadata", "metadata");
    expect(
      await screen.findByRole("dialog", { name: "Metadata Rewrite dialog" }),
    ).toBeInTheDocument();
    await user.click(screen.getByLabelText("Close dialog"));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Metadata Rewrite dialog" }),
      ).not.toBeInTheDocument(),
    );

    await runPaletteCommand(user, "Rename or Move Selection", "rename");
    expect(await screen.findByRole("dialog", { name: "Rename / Move dialog" })).toBeInTheDocument();
    await user.click(screen.getByLabelText("Close dialog"));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Rename / Move dialog" }),
      ).not.toBeInTheDocument(),
    );

    await selectManifest(user);
    await runPaletteCommand(user, "Download Options", "download options");
    expect(await screen.findByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
    await user.click(screen.getByLabelText("Close dialog"));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Download dialog" })).not.toBeInTheDocument(),
    );

    await selectManifest(user);
    await runPaletteCommand(user, "Delete Selection", "delete selection");
    expect(await screen.findByRole("dialog", { name: "Delete dialog" })).toBeInTheDocument();
    await user.click(screen.getByLabelText("Close dialog"));
  });

  it("pins a manual bucket from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.keyboard("{Control>}k{/Control}");
    await user.type(screen.getByRole("textbox", { name: "Command palette" }), "manual");
    await user.click(screen.getByRole("button", { name: "Add Manual Bucket" }));

    expect(await screen.findByRole("dialog", { name: "Manual Bucket dialog" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Command palette" })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Manual bucket name"), "logs");
    await user.click(screen.getByRole("button", { name: "Save manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          pinnedBuckets: ["example-backups", "logs"],
        }),
      ),
    );
    expect(screen.queryByRole("dialog", { name: "Manual Bucket dialog" })).not.toBeInTheDocument();
    expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
  });

  it("runs tab, path, and diagnostics commands from the native menu", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");

    await emitNativeMenuCommand(api, "focus-path");
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toHaveFocus(),
    );

    await emitNativeMenuCommand(api, "toggle-diagnostics");

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ diagnosticsOpen: true }),
      ),
    );
    expect(await screen.findByLabelText("Diagnostics")).toBeInTheDocument();

    await emitNativeMenuCommand(api, "toggle-diagnostics");

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ diagnosticsOpen: false }),
      ),
    );
    expect(screen.queryByLabelText("Diagnostics")).not.toBeInTheDocument();

    await emitNativeMenuCommand(api, "toggle-inspector");

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ inspectorOpen: false }),
      ),
    );

    await emitNativeMenuCommand(api, "new-tab");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          historyBack: [],
          historyForward: [],
          loaded: false,
          prefix: "",
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    const newTab = vi.mocked(api.updateTab).mock.calls.at(-1)?.[0];
    expect(newTab).toBeDefined();

    await emitNativeMenuCommand(api, "close-tab");

    await waitFor(() => expect(api.closeTab).toHaveBeenLastCalledWith(newTab!.id));
  });

  it("ignores browse native menu commands when restored active tab state is missing", async () => {
    const restoredState = makeState();
    restoredState.activeTabId = "tab_missing" as TabId;
    const { api } = await renderWithMockApi({ appState: restoredState });
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByLabelText("Select connection AWS");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.closeTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.startDownload).mockClear();

    for (const command of [
      "close-tab",
      "download",
      "copy-key",
      "copy-uri",
      "select-all",
      "refresh",
      "back",
      "forward",
      "up",
    ] satisfies NativeMenuCommand[]) {
      await emitNativeMenuCommand(api, command);
    }

    await emitNativeMenuCommand(api, "focus-path");

    expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toHaveFocus();
    expect(api.closeTab).not.toHaveBeenCalled();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
  });

  it("ignores object-list keyboard shortcuts when restored active tab state is missing", async () => {
    const restoredState = makeState();
    restoredState.activeTabId = "tab_missing" as TabId;
    const { api } = await renderWithMockApi({ appState: restoredState });
    await screen.findByLabelText("Select connection AWS");
    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    fireEvent.keyDown(objectList, { key: "Escape" });
    fireEvent.keyDown(objectList, { key: " " });

    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.headObject).not.toHaveBeenCalled();
    expect(api.preview).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
    expect(screen.queryByRole("dialog", { name: "Object preview" })).not.toBeInTheDocument();
  });

  it("runs browser history commands from the native menu", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.prefix}item.txt`,
          type: "object" as const,
          key: `${request.prefix}item.txt`,
          displayName: "item.txt",
          size: 64,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: `Loaded ${request.prefix || "root"}.`,
    }));
    const { api } = await renderWithMockApi({
      state: {
        prefix: "database/",
        historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
        historyForward: [{ connectionId, bucket: "example-backups", prefix: "logs/" }],
      },
      api: { listPrefix },
    });
    await screen.findByText("item.txt");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({ prefix: "database/", loaded: true }),
      ),
    );
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    await emitNativeMenuCommand(api, "back");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          prefix: "",
          historyBack: [],
          historyForward: [
            { connectionId, bucket: "example-backups", prefix: "logs/" },
            { connectionId, bucket: "example-backups", prefix: "database/" },
          ],
        }),
      ),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "example-backups", prefix: "" }),
      ),
    );

    listPrefix.mockClear();
    await emitNativeMenuCommand(api, "forward");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          prefix: "database/",
          historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
          historyForward: [{ connectionId, bucket: "example-backups", prefix: "logs/" }],
        }),
      ),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "example-backups", prefix: "database/" }),
      ),
    );

    listPrefix.mockClear();
    await emitNativeMenuCommand(api, "up");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          prefix: "",
          historyBack: [
            { connectionId, bucket: "example-backups", prefix: "" },
            { connectionId, bucket: "example-backups", prefix: "database/" },
          ],
          historyForward: [],
        }),
      ),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "example-backups", prefix: "" }),
      ),
    );
  });

  it("navigates command palette results with arrow keys and runs the active result", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");
    const input = await screen.findByRole("textbox", { name: "Command palette" });
    const results = document.querySelector(".palette-results");
    expect(results).toBeInstanceOf(HTMLElement);
    const paletteResults = within(results as HTMLElement);
    const refresh = paletteResults.getByRole("button", { name: "Refresh" });
    expect(input).toHaveAttribute("aria-activedescendant", refresh.id);
    expect(refresh).toHaveAttribute("data-active", "true");

    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}");
    const testConnection = paletteResults.getByRole("button", { name: "Test Active Connection" });
    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", testConnection.id));
    expect(testConnection).toHaveAttribute("data-active", "true");

    await user.keyboard("{Enter}");

    await waitFor(() => expect(api.testConnection).toHaveBeenCalledWith(connectionId));
  });

  it("opens the active connection editor from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Edit Active Connection" }));

    const dialog = await screen.findByRole("dialog", { name: "Connection dialog" });
    const connectionDialog = within(dialog);
    expect(connectionDialog.getByRole("heading", { name: "Connection" })).toBeInTheDocument();
    expect(connectionDialog.getByLabelText("Display name")).toHaveValue("AWS");
    expect(connectionDialog.getByLabelText("Provider")).toHaveValue("aws-s3");
    expect(connectionDialog.getByLabelText("Endpoint URL")).toHaveValue("https://s3.amazonaws.com");
    expect(connectionDialog.getByLabelText("Region")).toHaveValue("us-east-1");
    expect(api.testConnection).not.toHaveBeenCalled();
  });

  it("opens the new connection form from the command palette", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "New Connection" }));

    const dialog = await screen.findByRole("dialog", { name: "New Connection dialog" });
    const connectionDialog = within(dialog);
    expect(connectionDialog.getByRole("heading", { name: "New Connection" })).toBeInTheDocument();
    expect(connectionDialog.getByLabelText("Display name")).toHaveValue("");
    expect(connectionDialog.getByLabelText("Provider")).toHaveValue("custom");
    expect(connectionDialog.getByLabelText("Endpoint URL")).toHaveValue("");
    expect(connectionDialog.getByLabelText("Region")).toHaveValue("us-east-1");
  });

  it("opens new connection dialogs from restored no-connection shells", async () => {
    const shellTab: BrowseTabState = {
      id: "tab_shell" as TabId,
      prefix: "",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    };
    await renderWithMockApi({
      appState: {
        schemaVersion: 1,
        activeTabId: shellTab.id,
        tabs: [shellTab],
        layout: {
          inspectorOpen: true,
          transferDrawerOpen: true,
          diagnosticsOpen: false,
        },
        recentReports: [],
      },
      config: { connections: [] },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("0 connections")).toBeInTheDocument();
    expect(screen.getByText("0 buckets")).toBeInTheDocument();
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "New connection" }));

    const dialog = await screen.findByRole("dialog", { name: "New Connection dialog" });
    const connectionDialog = within(dialog);
    expect(connectionDialog.getByRole("heading", { name: "New Connection" })).toBeInTheDocument();
    expect(connectionDialog.getByLabelText("Display name")).toHaveValue("");
    expect(connectionDialog.getByLabelText("Provider")).toHaveValue("custom");
    expect(connectionDialog.getByLabelText("Endpoint URL")).toHaveValue("");

    const backdrop = dialog.closest(".modal-backdrop");
    expect(backdrop).toBeInstanceOf(HTMLElement);
    fireEvent.mouseDown(backdrop as HTMLElement);

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "New Connection dialog" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText("0 connections")).toBeInTheDocument();
    expect(screen.getByText("0 buckets")).toBeInTheDocument();
  });

  it("limits command palette actions in restored no-connection shells", async () => {
    const shellTab: BrowseTabState = {
      id: "tab_shell" as TabId,
      prefix: "",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    };
    const { api } = await renderWithMockApi({
      appState: {
        schemaVersion: 1,
        activeTabId: shellTab.id,
        tabs: [shellTab],
        layout: {
          inspectorOpen: true,
          transferDrawerOpen: true,
          diagnosticsOpen: false,
        },
        recentReports: [],
      },
      config: { connections: [] },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("0 connections")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listBuckets).mockClear();
    vi.mocked(api.listPrefix).mockClear();

    await user.keyboard("{Control>}k{/Control}");
    const palette = await screen.findByRole("textbox", { name: "Command palette" });
    await user.type(palette, "bucket");

    const results = document.querySelector(".palette-results");
    expect(results).toBeInstanceOf(HTMLElement);
    const resultView = within(results as HTMLElement);
    expect(resultView.getByText("No matching commands")).toBeInTheDocument();
    expect(resultView.queryByRole("button", { name: "Add Manual Bucket" })).not.toBeInTheDocument();
    expect(resultView.queryByRole("button", { name: "Refresh Buckets" })).not.toBeInTheDocument();
    expect(resultView.queryByRole("button", { name: /Open Bucket:/u })).not.toBeInTheDocument();

    await user.clear(palette);
    await user.type(palette, "connection");
    expect(resultView.getByRole("button", { name: "New Connection" })).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.listBuckets).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("renders connection dialogs with grouped sections and scoped actions", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "New connection" }));

    let dialog = await screen.findByRole("dialog", { name: "New Connection dialog" });
    let connectionDialog = within(dialog);
    for (const heading of ["Import", "Endpoint", "Credentials", "Security", "Buckets"]) {
      expect(connectionDialog.getByRole("heading", { name: heading })).toBeInTheDocument();
    }
    expect(connectionDialog.getByRole("button", { name: "Import connections" })).toHaveTextContent(
      "Import connections",
    );
    expect(connectionDialog.getByRole("button", { name: "Save connection" })).toBeInTheDocument();
    expect(
      connectionDialog.queryByRole("button", { name: "Test connection" }),
    ).not.toBeInTheDocument();
    expect(
      connectionDialog.queryByRole("button", { name: "Remove connection" }),
    ).not.toBeInTheDocument();

    await user.click(connectionDialog.getByLabelText("Close dialog"));
    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));

    dialog = await screen.findByRole("dialog", { name: "Connection dialog" });
    connectionDialog = within(dialog);
    expect(connectionDialog.queryByRole("heading", { name: "Import" })).not.toBeInTheDocument();
    expect(connectionDialog.getByText("verified")).toBeInTheDocument();
    expect(connectionDialog.getByRole("button", { name: "Test connection" })).toHaveTextContent(
      "Test",
    );
    expect(connectionDialog.getByRole("button", { name: "Remove connection" })).toHaveTextContent(
      "Remove",
    );
    expect(connectionDialog.getByRole("button", { name: "Save connection" })).toHaveTextContent(
      "Save",
    );
  });

  it("jumps command palette results with Home and End", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");
    const input = await screen.findByRole("textbox", { name: "Command palette" });
    const results = document.querySelector(".palette-results");
    expect(results).toBeInstanceOf(HTMLElement);
    const paletteButtons = within(results as HTMLElement).getAllByRole("button");
    expect(paletteButtons.length).toBeGreaterThan(1);
    const firstResult = paletteButtons[0]!;
    const lastResult = paletteButtons[paletteButtons.length - 1]!;

    await user.keyboard("{End}");

    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", lastResult.id));
    expect(lastResult).toHaveAttribute("data-active", "true");

    await user.keyboard("{Home}");

    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", firstResult.id));
    expect(firstResult).toHaveAttribute("data-active", "true");

    await user.keyboard("{ArrowUp}");

    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", lastResult.id));
    expect(lastResult).toHaveAttribute("data-active", "true");
  });

  it("keeps command palette keyboard handling safe when no commands match", async () => {
    await renderWithMockApi({
      state: {
        bucket: undefined,
        loaded: false,
      },
    });
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");
    const input = await screen.findByRole("textbox", { name: "Command palette" });
    await user.type(input, "zzzzzz");
    const results = document.querySelector(".palette-results");
    expect(results).toBeInstanceOf(HTMLElement);
    const paletteResults = within(results as HTMLElement);

    expect(paletteResults.getByRole("status")).toHaveTextContent("No matching commands");
    expect(paletteResults.queryAllByRole("button")).toHaveLength(0);
    expect(input).not.toHaveAttribute("aria-activedescendant");

    await user.keyboard("{ArrowDown}{ArrowUp}{Enter}");

    expect(input).toHaveFocus();
    expect(paletteResults.getByRole("status")).toHaveTextContent("No matching commands");
  });

  it("closes the command palette with Escape", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");
    expect(await screen.findByRole("textbox", { name: "Command palette" })).toHaveFocus();

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: "Command palette" })).not.toBeInTheDocument(),
    );
  });

  it("uses the command palette to switch connections, open buckets, and jump paths", async () => {
    const backupConnectionId = "conn_backup" as ConnectionId;
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const connections: RendererSnapshot["config"]["connections"] = [
      baseConnection,
      {
        ...baseConnection,
        id: backupConnectionId,
        displayName: "Backblaze",
        provider: "backblaze-b2",
        endpoint: "https://s3.us-west-004.backblazeb2.com",
        region: "us-west-004",
        maskedAccessKeyId: "B2...TEST",
      },
    ];
    const listBuckets = vi.fn(async (id: ConnectionId) =>
      id === backupConnectionId
        ? [{ name: "archive", status: "verified" as const, manuallyPinned: false }]
        : [{ name: "example-backups", status: "verified" as const, manuallyPinned: false }],
    );
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}.json`,
          type: "object" as const,
          key: `${request.bucket}.json`,
          displayName: `${request.bucket}.json`,
          size: 10,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const directJump = vi.fn(async (_connectionId: ConnectionId, bucket: string, path: string) => ({
      bucket,
      prefix: path,
      treatedAs: "prefix" as const,
      rows: {
        bucket,
        prefix: path,
        rows: [
          {
            id: "object:logs/report.csv",
            type: "object" as const,
            key: "logs/report.csv",
            displayName: "report.csv",
            size: 42,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({
      config: { connections },
      api: { directJump, listBuckets, listPrefix },
    });
    const user = userEvent.setup();

    await screen.findByText("example-backups.json");
    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Switch Connection: Backblaze" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: undefined,
          connectionId: backupConnectionId,
          prefix: "",
        }),
      ),
    );
    await waitFor(() => expect(listBuckets).toHaveBeenLastCalledWith(backupConnectionId));
    expect(await screen.findByLabelText("Open bucket archive")).toBeInTheDocument();

    await user.keyboard("{Control>}k{/Control}");
    await user.type(screen.getByRole("textbox", { name: "Command palette" }), "archive");
    await user.click(screen.getByRole("button", { name: "Open Bucket: archive" }));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId: backupConnectionId,
          bucket: "archive",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("archive.json")).toBeInTheDocument();

    await user.keyboard("{Control>}k{/Control}");
    await user.type(screen.getByRole("textbox", { name: "Command palette" }), "logs/");
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(directJump).toHaveBeenCalledWith(backupConnectionId, "archive", "logs/"),
    );
    expect(await screen.findByText("report.csv")).toBeInTheDocument();
  });

  it("invokes selection actions from the command palette", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await selectManifest(user);

    await user.keyboard("{Control>}k{/Control}");

    expect(await screen.findByText("Download Selection")).toBeInTheDocument();
    expect(screen.getByText("Download Options")).toBeInTheDocument();
    expect(screen.getByText("Copy Keys")).toBeInTheDocument();
    expect(screen.getByText("Copy S3 URIs")).toBeInTheDocument();
    expect(await screen.findByText("Delete Selection")).toBeInTheDocument();
    expect(screen.getByText("Rename or Move Selection")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Copy Keys" }));
    expect(writeText).toHaveBeenLastCalledWith("manifest.json");

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Copy S3 URIs" }));
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/manifest.json");

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Download Options" }));

    expect(await screen.findByRole("heading", { name: "Download" })).toBeInTheDocument();
  });

  it("starts selected downloads from the command palette", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Download Selection" }));

    await waitFor(() =>
      expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
    );
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/default-downloads",
        destinationKind: "directory",
        conflictPolicy: "ask",
      }),
    );
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).not.toBeInTheDocument();
  });

  it("selects all loaded rows from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Select All Loaded" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "manifest.json", "README.md"],
          selectedRowIds: ["prefix:configs/", "object:manifest.json", "object:README.md"],
        }),
      ),
    );
    expect(await screen.findByRole("heading", { name: "3 selected" })).toBeInTheDocument();
  });

  it("opens the rename or move flow from the command palette", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Rename or Move Selection" }));

    expect(await screen.findByRole("heading", { name: "Rename / Move" })).toBeInTheDocument();
    expect(screen.getByLabelText("Destination bucket")).toHaveValue("example-backups");
    expect(screen.getByLabelText("Remote conflict policy")).toHaveValue("cancel");
    expect(screen.getByText(/S3 move is copy followed by delete/u)).toBeInTheDocument();
    expect(screen.queryByLabelText("Typed rename confirmation")).not.toBeInTheDocument();
  });

  it("opens the delete confirmation from the command palette", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Delete Selection" }));

    const dialog = await screen.findByRole("dialog", { name: "Delete dialog" });
    expect(within(dialog).getByText("Delete manifest.json?")).toBeInTheDocument();
    expect(within(dialog).getByText("manifest.json")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Confirm delete")).toBeEnabled();
  });

  it("invokes single-object actions from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.headObject).mockClear();

    await user.keyboard("{Control>}k{/Control}");

    expect(await screen.findByText("Preview Object")).toBeInTheDocument();
    expect(screen.getByText("Edit Tags")).toBeInTheDocument();
    expect(screen.getByText("Edit Metadata")).toBeInTheDocument();
    expect(screen.getByText("Create Presigned URL")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create Presigned URL" }));

    expect(await screen.findByRole("heading", { name: "Presigned GET" })).toBeInTheDocument();
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
  });

  it("opens the metadata rewrite flow from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.headObject).mockClear();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Edit Metadata" }));

    expect(await screen.findByRole("heading", { name: "Metadata Rewrite" })).toBeInTheDocument();
    expect(screen.getByText(/CopyObject and MetadataDirective=REPLACE/u)).toBeInTheDocument();
    expect(screen.getByLabelText("Content type")).toHaveValue("application/json");
    expect(screen.getByLabelText("User metadata")).toHaveValue("owner=ops");
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
  });

  it("opens the tag edit flow from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.headObject).mockClear();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Edit Tags" }));

    expect(await screen.findByText(/Tags are written in place/u)).toBeInTheDocument();
    expect(screen.getByText(/does not rewrite the object or change the ETag/u)).toBeInTheDocument();
    expect(screen.getByLabelText("Tags")).toHaveValue("env=prod\nteam=platform");
    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    expect(inspectorView.getByText("Tags", { selector: "dt" })).toBeInTheDocument();
    expect(inspectorView.getByText("env=prod, team=platform")).toBeInTheDocument();
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        true,
      ),
    );
  });

  it("opens object previews from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.headObject).mockClear();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Preview Object" }));

    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: "example-backups",
          connectionId,
          key: "manifest.json",
          requestId: expect.stringMatching(/^preview-/u),
        }),
      ),
    );
    expectPreviewOverlay();
  });

  it("does not start object previews after active tab changes during detail preflight", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const detailsResult = deferred<Awaited<ReturnType<BuckyApi["headObject"]>>>();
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
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();
    vi.mocked(api.headObject).mockImplementationOnce(() => detailsResult.promise);

    await user.click(screen.getByRole("button", { name: "Preview object" }));
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      detailsResult.resolve(makeManifestDetails());
      await detailsResult.promise;
    });

    expect(
      await screen.findByText("Preview selection changed. Select the object again to preview it."),
    ).toBeInTheDocument();
    expect(api.preview).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Cancel preview" })).not.toBeInTheDocument();
  });

  it("does not render object preview results after active tab changes", async () => {
    type Preview = Awaited<ReturnType<BuckyApi["preview"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const previewResult = deferred<Preview>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        preview: vi.fn(() => previewResult.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));
    await waitFor(() => expect(api.preview).toHaveBeenCalled());
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      previewResult.resolve({
        kind: "text",
        title: "manifest.json",
        bytesFetched: 13,
        text: "stale preview",
      });
      await previewResult.promise;
    });

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Cancel preview" })).not.toBeInTheDocument(),
    );
    expect(screen.queryByText("stale preview")).not.toBeInTheDocument();
  });

  it("cancels an in-progress object preview", async () => {
    type Preview = Awaited<ReturnType<BuckyApi["preview"]>>;
    const previewResult = deferred<Preview>();
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn(() => previewResult.promise),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));
    await waitFor(() => expect(api.preview).toHaveBeenCalled());
    const requestId = vi.mocked(api.preview).mock.calls[0]?.[0].requestId;

    await user.click(await screen.findByRole("button", { name: "Cancel preview" }));

    expect(api.cancelPreviewRequest).toHaveBeenCalledWith(requestId);
    expect(await screen.findByText("Preview canceled.")).toBeInTheDocument();

    previewResult.resolve({
      kind: "text",
      title: "manifest.json",
      bytesFetched: 4,
      text: "late preview",
    });

    await waitFor(() => expect(screen.queryByText("late preview")).not.toBeInTheDocument());
  });

  it("cancels in-flight object previews when the overlay closes", async () => {
    type Preview = Awaited<ReturnType<BuckyApi["preview"]>>;
    const previewResult = deferred<Preview>();
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn(() => previewResult.promise),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));
    await waitFor(() => expect(api.preview).toHaveBeenCalled());
    const requestId = vi.mocked(api.preview).mock.calls[0]?.[0].requestId;

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Object preview" })).not.toBeInTheDocument(),
    );
    expect(api.cancelPreviewRequest).toHaveBeenCalledWith(requestId);

    await act(async () => {
      previewResult.resolve({
        kind: "text",
        title: "manifest.json",
        bytesFetched: 4,
        text: "late preview",
      });
      await previewResult.promise;
    });

    expect(screen.queryByText("late preview")).not.toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "manifest.json" }).closest("tr")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("surfaces preview cancellation delivery failures without unhandled rejection", async () => {
    type Preview = Awaited<ReturnType<BuckyApi["preview"]>>;
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const previewResult = deferred<Preview>();
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn(() => previewResult.promise),
        cancelPreviewRequest: vi.fn(async () => {
          throw new Error("Preview cancel unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);
      await user.click(screen.getByRole("button", { name: "Preview object" }));
      await waitFor(() => expect(api.preview).toHaveBeenCalled());
      const requestId = vi.mocked(api.preview).mock.calls[0]?.[0].requestId;

      await user.click(await screen.findByRole("button", { name: "Cancel preview" }));

      expect(api.cancelPreviewRequest).toHaveBeenCalledWith(requestId);
      expect(
        (await screen.findAllByText("Cancel preview failed: Preview cancel unavailable.")).length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("Preview canceled.")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);

      previewResult.resolve({
        kind: "text",
        title: "manifest.json",
        bytesFetched: 4,
        text: "late preview",
      });

      await waitFor(() => expect(screen.queryByText("late preview")).not.toBeInTheDocument());
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("ignores late object preview failures after cancellation", async () => {
    type Preview = Awaited<ReturnType<BuckyApi["preview"]>>;
    const previewResult = deferred<Preview>();
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn(() => previewResult.promise),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));
    await waitFor(() => expect(api.preview).toHaveBeenCalled());
    const requestId = vi.mocked(api.preview).mock.calls[0]?.[0].requestId;

    await user.click(await screen.findByRole("button", { name: "Cancel preview" }));

    expect(api.cancelPreviewRequest).toHaveBeenCalledWith(requestId);
    expect(await screen.findByText("Preview canceled.")).toBeInTheDocument();

    await act(async () => {
      previewResult.reject(new Error("Late preview failure."));
      await Promise.resolve();
    });

    expect(screen.queryByText("Late preview failure.")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Cancel preview" })).not.toBeInTheDocument(),
    );
  });

  it("stops object previews when the detail refresh fails", async () => {
    const detailsError: NormalizedError = {
      category: "access-denied",
      title: "Permission denied",
      message: "The provider denied head object.",
      hint: "Check that the credentials allow s3:GetObject for the object key.",
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.headObject).mockRejectedValueOnce(detailsError);
    vi.mocked(api.preview).mockClear();

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    expect(await screen.findByText("The provider denied head object.")).toBeInTheDocument();
    expect(api.preview).not.toHaveBeenCalled();
    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    expect(inspectorView.queryByText("Raw key", { selector: "dt" })).not.toBeInTheDocument();
    expect(inspectorView.getByText("s3://example-backups/manifest.json")).toBeInTheDocument();
  });

  it("offers download from unsupported preview fallbacks", async () => {
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn(async () => ({
          kind: "unsupported" as const,
          title: "manifest.json",
          contentType: "application/octet-stream",
          bytesFetched: 0,
          message: "Unsupported preview type. Download the object to inspect it.",
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    expect(
      await screen.findByText("Unsupported preview type. Download the object to inspect it."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Download object" }));

    expect(await screen.findByLabelText("Download destination")).toBeInTheDocument();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("renders empty text previews without falling back to the download panel", async () => {
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn(async () => ({
          kind: "text" as const,
          title: "empty.txt",
          contentType: "text/plain",
          bytesFetched: 0,
          text: "",
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    await waitFor(() => expect(api.preview).toHaveBeenCalled());
    const previewText = document.querySelector(".preview-text");
    expect(previewText).toBeInstanceOf(HTMLElement);
    expect(previewText).toHaveTextContent("");
    expect(screen.queryByText("Preview unavailable.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Download object" })).not.toBeInTheDocument();
  });

  it("renders image previews with descriptive alt text", async () => {
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn(async () => ({
          kind: "image" as const,
          title: "diagram.png",
          contentType: "image/png",
          bytesFetched: 68,
          dataUrl:
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFAgH+AyZ6DwAAAABJRU5ErkJggg==",
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    expect(await screen.findByRole("img", { name: "diagram.png" })).toHaveAttribute(
      "src",
      expect.stringContaining("data:image/png;base64,"),
    );
    expect(api.preview).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Download object" })).not.toBeInTheDocument();
  });

  it("falls back when image preview payloads contain non-image data URLs", async () => {
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn(async () => ({
          kind: "image" as const,
          title: "diagram.png",
          contentType: "image/png",
          bytesFetched: 42,
          dataUrl: "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    await waitFor(() => expect(api.preview).toHaveBeenCalled());
    expect(screen.queryByRole("img", { name: "diagram.png" })).not.toBeInTheDocument();
    expect(screen.getByText("Preview unavailable.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download object" })).toBeInTheDocument();
  });

  it("shows normalized provider errors from failed object previews", async () => {
    await renderWithMockApi({
      api: {
        preview: vi.fn(() =>
          Promise.reject({
            category: "access-denied",
            title: "Permission denied",
            message: "Preview denied by bucket policy.",
            hint: "Check that the credentials allow s3:GetObject for this key.",
          } satisfies NormalizedError),
        ),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    expect(await screen.findByText("Preview denied by bucket policy.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download object" })).toBeInTheDocument();
  });

  it("uses a generic fallback message for unstructured preview errors", async () => {
    await renderWithMockApi({
      api: {
        preview: vi.fn(() => Promise.reject("provider failed")),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    expect(await screen.findByText("Preview failed.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download object" })).toBeInTheDocument();
  });

  it("shows thrown preview error messages", async () => {
    await renderWithMockApi({
      api: {
        preview: vi.fn(() => Promise.reject(new Error("Preview stream timed out."))),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    expect(await screen.findByText("Preview stream timed out.")).toBeInTheDocument();
    expect(screen.queryByText("Preview failed.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download object" })).toBeInTheDocument();
  });

  it("pins a manual bucket from the sidebar and opens it", async () => {
    const listBuckets = vi
      .fn()
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      ])
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
        { name: "reports", status: "verified" as const, manuallyPinned: true },
      ]);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}/welcome.txt`,
          type: "object" as const,
          key: "welcome.txt",
          displayName: "welcome.txt",
          size: 18,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({ api: { listBuckets, listPrefix } });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("Add manual bucket"));
    await user.type(screen.getByLabelText("Manual bucket name"), "s3://reports/archive/2026.csv");
    await user.click(screen.getByRole("button", { name: "Save and open manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "reports"],
      }),
    );
    expect(await screen.findByLabelText("Open bucket reports")).toBeInTheDocument();
    await waitFor(() => expect(listBuckets).toHaveBeenLastCalledWith(connectionId));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "reports",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("welcome.txt")).toBeInTheDocument();
  });

  it("pins a manual bucket without opening it", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          { name: "logs", status: "unverified" as const, manuallyPinned: true },
        ]),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.listPrefix).mockClear();

    await user.click(await screen.findByLabelText("Add manual bucket"));
    expect(screen.getByRole("button", { name: "Save manual bucket" })).toBeDisabled();
    await user.type(screen.getByLabelText("Manual bucket name"), "logs/archive/");
    await user.click(screen.getByRole("button", { name: "Save manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "logs"],
      }),
    );
    expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("opens an already pinned manual bucket without rewriting connection config", async () => {
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const listBuckets = vi.fn(async () => [
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
    ]);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}/welcome.txt`,
          type: "object" as const,
          key: "welcome.txt",
          displayName: `${request.bucket}-welcome.txt`,
          size: 18,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            ...baseConnection,
            pinnedBuckets: ["example-backups", "logs"],
          },
        ],
      },
      api: { listBuckets, listPrefix },
    });
    const user = userEvent.setup();
    await screen.findByText("example-backups-welcome.txt");
    vi.mocked(api.updateConnection).mockClear();
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    await user.click(await screen.findByLabelText("Add manual bucket"));
    await user.type(screen.getByLabelText("Manual bucket name"), "logs");
    await user.click(screen.getByRole("button", { name: "Save and open manual bucket" }));

    expect(api.updateConnection).not.toHaveBeenCalled();
    expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "logs",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("logs-welcome.txt")).toBeInTheDocument();
  });

  it("opens a bucket context menu and deletes an empty bucket after typed confirmation", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });

    const menu = await screen.findByRole("menu", { name: "Bucket actions" });
    expect(within(menu).getByRole("menuitem", { name: "Open Bucket" })).toBeInTheDocument();
    await user.click(within(menu).getByRole("menuitem", { name: "Delete Bucket" }));

    const dialog = await screen.findByRole("dialog", { name: "Delete Bucket dialog" });
    expect(within(dialog).getByText(/The bucket must be empty/u)).toBeInTheDocument();
    const confirm = within(dialog).getByRole("button", { name: "Confirm delete bucket" });
    expect(confirm).toBeDisabled();

    await user.type(
      within(dialog).getByLabelText("Typed bucket delete confirmation"),
      "example-backups",
    );
    await user.click(confirm);

    await waitFor(() =>
      expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete Bucket dialog" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
    expect(
      screen.getAllByText("Deleted bucket example-backups. Choose a bucket.").length,
    ).toBeGreaterThan(0);
  });

  it("positions bucket context menus away from zero-coordinate events", async () => {
    await renderWithMockApi();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 0,
      clientY: 0,
    });

    const menu = await screen.findByRole("menu", { name: "Bucket actions" });
    expect(menu).toHaveStyle({ left: "24px", top: "24px" });
  });

  it("copies bucket names from the sidebar context menu", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });

    const menu = await screen.findByRole("menu", { name: "Bucket actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));

    expect(writeText).toHaveBeenCalledWith("example-backups");
    expect(screen.queryByRole("menu", { name: "Bucket actions" })).not.toBeInTheDocument();
  });

  it("copies inactive bucket names from the sidebar context menu", async () => {
    await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          {
            name: "example-backups",
            status: "verified" as const,
            manuallyPinned: false,
          },
          {
            name: "logs",
            status: "verified" as const,
            manuallyPinned: false,
          },
        ]),
      },
    });
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    fireEvent.contextMenu(await screen.findByLabelText("Open bucket logs"), {
      clientX: 96,
      clientY: 244,
    });

    const menu = await screen.findByRole("menu", { name: "Bucket actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));

    expect(writeText).toHaveBeenCalledWith("logs");
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(screen.queryByRole("menu", { name: "Bucket actions" })).not.toBeInTheDocument();
  });

  it("surfaces bucket context menu copy failures", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(
      new Error("Clipboard denied."),
    );

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });

    const menu = await screen.findByRole("menu", { name: "Bucket actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));

    expect(
      await screen.findByText("Copy bucket name failed: Clipboard denied."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("menu", { name: "Bucket actions" })).not.toBeInTheDocument();
  });

  it("suppresses stale bucket context menu copy failures after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const copyResult = deferred<void>();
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
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockReturnValueOnce(copyResult.promise);
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });
    const menu = await screen.findByRole("menu", { name: "Bucket actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("example-backups"));
    await waitFor(() => expect(pushSnapshot).toBeDefined());

    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      copyResult.reject(new Error("Clipboard denied."));
      await copyResult.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText("Copy context changed. Repeat the copy action to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Copy bucket name failed: Clipboard denied.")).toBeNull();
    expect(screen.queryByRole("menu", { name: "Bucket actions" })).not.toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
  });

  it("reports active bucket cleanup failures after bucket deletion", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });
    await user.click(
      within(await screen.findByRole("menu", { name: "Bucket actions" })).getByRole("menuitem", {
        name: "Delete Bucket",
      }),
    );

    const dialog = await screen.findByRole("dialog", { name: "Delete Bucket dialog" });
    await user.type(
      within(dialog).getByLabelText("Typed bucket delete confirmation"),
      "example-backups",
    );
    await user.click(within(dialog).getByRole("button", { name: "Confirm delete bucket" }));

    await waitFor(() =>
      expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: undefined,
          prefix: "",
          loaded: false,
        }),
      ),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete Bucket dialog" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
    expect(
      screen.getAllByText(
        "Bucket deleted, but clearing the active tab failed: State store unavailable.",
      ).length,
    ).toBeGreaterThan(0);
  });

  it("closes successful bucket deletes as stale when the active tab changes during deletion", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const deleteBucket = deferred<void>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        deleteBucket: vi.fn(() => deleteBucket.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });
    await user.click(
      within(await screen.findByRole("menu", { name: "Bucket actions" })).getByRole("menuitem", {
        name: "Delete Bucket",
      }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Delete Bucket dialog" });
    await user.type(
      within(dialog).getByLabelText("Typed bucket delete confirmation"),
      "example-backups",
    );
    await user.click(within(dialog).getByRole("button", { name: "Confirm delete bucket" }));

    await waitFor(() =>
      expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      deleteBucket.resolve();
      await deleteBucket.promise;
    });

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Delete Bucket dialog" })).toBeNull();
    expect(api.updateTab).not.toHaveBeenCalled();
  });

  it("suppresses stale bucket delete failures after the active tab changes during deletion", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const deleteBucket = deferred<void>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        deleteBucket: vi.fn(() => deleteBucket.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });
    await user.click(
      within(await screen.findByRole("menu", { name: "Bucket actions" })).getByRole("menuitem", {
        name: "Delete Bucket",
      }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Delete Bucket dialog" });
    await user.type(
      within(dialog).getByLabelText("Typed bucket delete confirmation"),
      "example-backups",
    );
    await user.click(within(dialog).getByRole("button", { name: "Confirm delete bucket" }));

    await waitFor(() =>
      expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      deleteBucket.reject(new Error("Bucket is not empty."));
      await deleteBucket.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Delete bucket failed: Bucket is not empty."),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Delete Bucket dialog" })).toBeNull();
  });

  it("deletes an inactive bucket without clearing the active tab", async () => {
    const listBuckets = vi.fn(async () => [
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      { name: "logs", status: "verified" as const, manuallyPinned: false },
    ]);
    const { api } = await renderWithMockApi({ api: { listBuckets } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket logs"), {
      clientX: 96,
      clientY: 220,
    });
    await user.click(
      within(await screen.findByRole("menu", { name: "Bucket actions" })).getByRole("menuitem", {
        name: "Delete Bucket",
      }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Delete Bucket dialog" });
    await user.type(within(dialog).getByLabelText("Typed bucket delete confirmation"), "logs");
    await user.click(within(dialog).getByRole("button", { name: "Confirm delete bucket" }));

    await waitFor(() => expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "logs"));
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Delete Bucket dialog" })).toBeNull();
    expect(screen.queryByLabelText("Open bucket logs")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(screen.getByText("Deleted bucket logs.")).toBeInTheDocument();
  });

  it("opens buckets from the sidebar context menu", async () => {
    const listBuckets = vi.fn(async () => [
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      { name: "logs", status: "verified" as const, manuallyPinned: false },
    ]);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}/item.json`,
          type: "object" as const,
          key: "item.json",
          displayName: `${request.bucket}-item.json`,
          size: 128,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({ api: { listBuckets, listPrefix } });
    const user = userEvent.setup();
    await screen.findByText("example-backups-item.json");
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket logs"), {
      clientX: 96,
      clientY: 220,
    });
    const menu = await screen.findByRole("menu", { name: "Bucket actions" });
    expect(within(menu).getByRole("menuitem", { name: "Open in New Tab" })).toBeInTheDocument();
    await user.click(within(menu).getByRole("menuitem", { name: "Open Bucket" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "logs",
          prefix: "",
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "logs",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("logs-item.json")).toBeInTheDocument();
    expect(screen.queryByRole("menu", { name: "Bucket actions" })).not.toBeInTheDocument();
  });

  it("opens sidebar buckets in new tabs from middle click and context menu", async () => {
    const listBuckets = vi.fn(async () => [
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      { name: "logs", status: "verified" as const, manuallyPinned: false },
    ]);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}/item.json`,
          type: "object" as const,
          key: "item.json",
          displayName: `${request.bucket}-item.json`,
          size: 128,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({ api: { listBuckets, listPrefix } });
    const user = userEvent.setup();
    await screen.findByText("example-backups-item.json");
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    fireEvent(
      await screen.findByLabelText("Open bucket logs"),
      new MouseEvent("auxclick", { bubbles: true, button: 2 }),
    );
    await nextTick();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(listPrefix).not.toHaveBeenCalled();

    fireEvent(
      await screen.findByLabelText("Open bucket logs"),
      new MouseEvent("auxclick", { bubbles: true, button: 1 }),
    );

    await waitFor(() =>
      expect(
        vi
          .mocked(api.updateTab)
          .mock.calls.some(
            ([tab]) =>
              tab.id !== tabId &&
              tab.connectionId === connectionId &&
              tab.bucket === "logs" &&
              tab.prefix === "" &&
              tab.loaded === false,
          ),
      ).toBe(true),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "logs",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("logs-item.json")).toBeInTheDocument();

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });
    await user.click(
      within(await screen.findByRole("menu", { name: "Bucket actions" })).getByRole("menuitem", {
        name: "Open in New Tab",
      }),
    );

    await waitFor(() =>
      expect(
        vi
          .mocked(api.updateTab)
          .mock.calls.some(
            ([tab]) =>
              tab.id !== tabId &&
              tab.connectionId === connectionId &&
              tab.bucket === "example-backups" &&
              tab.prefix === "" &&
              tab.loaded === false,
          ),
      ).toBe(true),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("example-backups-item.json")).toBeInTheDocument();
    expect(screen.queryByRole("menu", { name: "Bucket actions" })).not.toBeInTheDocument();
  });

  it("surfaces failed and stale sidebar bucket new-tab opens", async () => {
    const listBuckets = vi.fn(async () => [
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      { name: "logs", status: "verified" as const, manuallyPinned: false },
    ]);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}/item.json`,
          type: "object" as const,
          key: "item.json",
          displayName: `${request.bucket}-item.json`,
          size: 128,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({ api: { listBuckets, listPrefix } });
    const user = userEvent.setup();
    await screen.findByText("example-backups-item.json");
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    fireEvent.contextMenu(await screen.findByLabelText("Open bucket logs"), {
      clientX: 96,
      clientY: 220,
    });
    await user.click(
      within(await screen.findByRole("menu", { name: "Bucket actions" })).getByRole("menuitem", {
        name: "Open in New Tab",
      }),
    );

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: "logs",
          prefix: "",
          loaded: false,
        }),
      ),
    );
    expect(
      await screen.findByText("Open bucket in new tab failed: State store unavailable."),
    ).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockResolvedValueOnce(makeState());
    fireEvent.contextMenu(await screen.findByLabelText("Open bucket logs"), {
      clientX: 96,
      clientY: 220,
    });
    await user.click(
      within(await screen.findByRole("menu", { name: "Bucket actions" })).getByRole("menuitem", {
        name: "Open in New Tab",
      }),
    );

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: "logs",
          prefix: "",
          loaded: false,
        }),
      ),
    );
    expect(
      await screen.findByText("Tab activation changed. Select the tab again to load it."),
    ).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
  });

  it("closes bucket context menus with Escape and suppresses nested native menus", async () => {
    await renderWithMockApi();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });

    const menu = await screen.findByRole("menu", { name: "Bucket actions" });
    const nestedContextMenu = createEvent.contextMenu(menu);
    fireEvent(menu, nestedContextMenu);
    expect(nestedContextMenu.defaultPrevented).toBe(true);

    fireEvent.keyDown(window, { key: "Enter" });
    expect(screen.getByRole("menu", { name: "Bucket actions" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "Bucket actions" })).not.toBeInTheDocument(),
    );
  });

  it("does not run bucket context menu actions after active tab changes", async () => {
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
    await screen.findByLabelText("Open bucket example-backups");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });
    const menu = await screen.findByRole("menu", { name: "Bucket actions" });

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(menu).getByRole("menuitem", { name: "Open Bucket" }));

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu", { name: "Bucket actions" })).not.toBeInTheDocument();
  });

  it("ignores stale visible buckets after the active tab loses its connection", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const primaryTab = initialState.tabs[0]!;
    const disconnectedSnapshot = makeSnapshot({
      ...initialState,
      tabs: [
        {
          ...primaryTab,
          connectionId: undefined,
          bucket: undefined,
          prefix: "",
          selectedKeys: [],
          selectedRowIds: [],
          loaded: false,
          historyBack: [],
          historyForward: [],
        },
      ],
    });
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
    const bucketButton = await screen.findByLabelText("Open bucket example-backups");
    vi.mocked(api.updateTab).mockClear();

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(disconnectedSnapshot);
    });

    await user.click(bucketButton);
    fireEvent(bucketButton, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
    fireEvent.contextMenu(bucketButton, { clientX: 96, clientY: 180 });
    await nextTick();

    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu", { name: "Bucket actions" })).not.toBeInTheDocument();
    expect(bucketButton).not.toHaveAttribute("aria-current");
  });

  it("does not copy bucket names from stale context menus after active tab changes", async () => {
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
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByLabelText("Open bucket example-backups");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });
    const menu = await screen.findByRole("menu", { name: "Bucket actions" });

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(writeText).not.toHaveBeenCalled();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu", { name: "Bucket actions" })).not.toBeInTheDocument();
  });

  it("does not open bucket delete confirmations after active tab changes", async () => {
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
    await screen.findByLabelText("Open bucket example-backups");

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });
    const menu = await screen.findByRole("menu", { name: "Bucket actions" });

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(menu).getByRole("menuitem", { name: "Delete Bucket" }));

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Delete Bucket dialog" })).toBeNull();
    expect(api.deleteBucket).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu", { name: "Bucket actions" })).not.toBeInTheDocument();
  });

  it("closes stale bucket delete confirmations after active tab changes", async () => {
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
    await screen.findByLabelText("Open bucket example-backups");

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });
    await user.click(
      within(await screen.findByRole("menu", { name: "Bucket actions" })).getByRole("menuitem", {
        name: "Delete Bucket",
      }),
    );

    const dialog = await screen.findByRole("dialog", { name: "Delete Bucket dialog" });
    await user.type(
      within(dialog).getByLabelText("Typed bucket delete confirmation"),
      "example-backups",
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByRole("button", { name: "Confirm delete bucket" }));

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Delete Bucket dialog" })).toBeNull();
    expect(api.deleteBucket).not.toHaveBeenCalled();
  });

  it("submits and cancels the delete bucket dialog from keyboard paths", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });
    await user.click(
      within(await screen.findByRole("menu", { name: "Bucket actions" })).getByRole("menuitem", {
        name: "Delete Bucket",
      }),
    );
    await user.click(
      within(await screen.findByRole("dialog", { name: "Delete Bucket dialog" })).getByRole(
        "button",
        { name: "Cancel delete bucket" },
      ),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete Bucket dialog" }),
      ).not.toBeInTheDocument(),
    );
    expect(api.deleteBucket).not.toHaveBeenCalled();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });
    await user.click(
      within(await screen.findByRole("menu", { name: "Bucket actions" })).getByRole("menuitem", {
        name: "Delete Bucket",
      }),
    );

    const firstDialog = await screen.findByRole("dialog", { name: "Delete Bucket dialog" });
    const firstInput = within(firstDialog).getByLabelText("Typed bucket delete confirmation");
    await user.type(firstInput, "example-backups");
    fireEvent.keyDown(firstInput, { key: "Enter" });

    await waitFor(() =>
      expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete Bucket dialog" }),
      ).not.toBeInTheDocument(),
    );
    expect(api.deleteBucket).toHaveBeenCalledTimes(1);
  });

  it("keeps bucket deletion inert when Enter is pressed with partial confirmation text", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });
    await user.click(
      within(await screen.findByRole("menu", { name: "Bucket actions" })).getByRole("menuitem", {
        name: "Delete Bucket",
      }),
    );

    const dialog = await screen.findByRole("dialog", { name: "Delete Bucket dialog" });
    const input = within(dialog).getByLabelText("Typed bucket delete confirmation");
    await user.type(input, "example");
    fireEvent.keyDown(input, { key: "Enter" });

    await nextTick();

    expect(api.deleteBucket).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Delete Bucket dialog" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Confirm delete bucket" })).toBeDisabled();
  });

  it("keeps the delete bucket dialog open when the provider rejects deletion", async () => {
    const { api } = await renderWithMockApi({
      api: {
        deleteBucket: vi.fn(async () => {
          throw new Error("Bucket is not empty.");
        }),
      },
    });
    const user = userEvent.setup();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });
    await user.click(
      within(await screen.findByRole("menu", { name: "Bucket actions" })).getByRole("menuitem", {
        name: "Delete Bucket",
      }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Delete Bucket dialog" });
    await user.type(
      within(dialog).getByLabelText("Typed bucket delete confirmation"),
      "example-backups",
    );
    await user.click(within(dialog).getByRole("button", { name: "Confirm delete bucket" }));

    await waitFor(() =>
      expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    expect(screen.getByRole("dialog", { name: "Delete Bucket dialog" })).toBeInTheDocument();
    expect(screen.getByText("Delete bucket failed: Bucket is not empty.")).toBeInTheDocument();
  });

  it("removes a missing pinned bucket without calling provider delete", async () => {
    const connection = makeSnapshot(makeState()).config.connections[0]!;
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            ...connection,
            pinnedBuckets: ["example-backups", "missing-archive"],
          },
        ],
      },
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          {
            name: "missing-archive",
            status: "error" as const,
            manuallyPinned: true,
            error: {
              category: "not-found" as const,
              title: "Bucket not found",
              message: "Bucket missing-archive was not found.",
              hint: "Remove the pin or check the bucket name.",
            },
          },
        ]),
      },
    });
    const user = userEvent.setup();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket missing-archive"), {
      clientX: 96,
      clientY: 220,
    });

    const menu = await screen.findByRole("menu", { name: "Bucket actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Remove Pinned Bucket" }));

    const dialog = await screen.findByRole("dialog", { name: "Remove Pinned Bucket dialog" });
    expect(within(dialog).getByText(/This only removes the local pin/u)).toBeInTheDocument();
    await user.type(
      within(dialog).getByLabelText("Typed bucket delete confirmation"),
      "missing-archive",
    );
    await user.click(within(dialog).getByRole("button", { name: "Confirm remove pinned bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          pinnedBuckets: ["example-backups"],
        }),
      ),
    );
    expect(api.deleteBucket).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Open bucket missing-archive")).not.toBeInTheDocument();
    expect(screen.getByText("Removed pinned bucket missing-archive.")).toBeInTheDocument();
  });

  it("removes an active missing pinned bucket and clears the active tab", async () => {
    const connection = makeSnapshot(makeState()).config.connections[0]!;
    const { api } = await renderWithMockApi({
      state: {
        bucket: "missing-archive",
        loaded: false,
      },
      config: {
        connections: [
          {
            ...connection,
            pinnedBuckets: ["example-backups", "missing-archive"],
          },
        ],
      },
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          {
            name: "missing-archive",
            status: "error" as const,
            manuallyPinned: true,
            error: {
              category: "not-found" as const,
              title: "Bucket not found",
              message: "Bucket missing-archive was not found.",
              hint: "Remove the pin or check the bucket name.",
            },
          },
        ]),
        listPrefix: vi.fn(async () => {
          throw new Error("Bucket missing-archive was not found.");
        }),
      },
    });
    const user = userEvent.setup();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket missing-archive"), {
      clientX: 96,
      clientY: 220,
    });
    const menu = await screen.findByRole("menu", { name: "Bucket actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Remove Pinned Bucket" }));

    const dialog = await screen.findByRole("dialog", { name: "Remove Pinned Bucket dialog" });
    await user.type(
      within(dialog).getByLabelText("Typed bucket delete confirmation"),
      "missing-archive",
    );
    await user.click(within(dialog).getByRole("button", { name: "Confirm remove pinned bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          pinnedBuckets: ["example-backups"],
        }),
      ),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: undefined,
          loaded: false,
          prefix: "",
          selectedKeys: [],
        }),
      ),
    );
    expect(api.deleteBucket).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Open bucket missing-archive")).not.toBeInTheDocument();
    expect(
      screen.getAllByText("Removed pinned bucket missing-archive. Choose a bucket.").length,
    ).toBeGreaterThan(0);
  });

  it("keeps pinned bucket removal retryable when config persistence fails", async () => {
    const connection = makeSnapshot(makeState()).config.connections[0]!;
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            ...connection,
            pinnedBuckets: ["example-backups", "missing-archive"],
          },
        ],
      },
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          {
            name: "missing-archive",
            status: "error" as const,
            manuallyPinned: true,
            error: {
              category: "not-found" as const,
              title: "Bucket not found",
              message: "Bucket missing-archive was not found.",
              hint: "Remove the pin or check the bucket name.",
            },
          },
        ]),
        updateConnection: vi.fn(async () => {
          throw new Error("Config store unavailable.");
        }),
      },
    });
    const user = userEvent.setup();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket missing-archive"), {
      clientX: 96,
      clientY: 220,
    });
    await user.click(
      within(await screen.findByRole("menu", { name: "Bucket actions" })).getByRole("menuitem", {
        name: "Remove Pinned Bucket",
      }),
    );

    const dialog = await screen.findByRole("dialog", { name: "Remove Pinned Bucket dialog" });
    await user.type(
      within(dialog).getByLabelText("Typed bucket delete confirmation"),
      "missing-archive",
    );
    await user.click(within(dialog).getByRole("button", { name: "Confirm remove pinned bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          pinnedBuckets: ["example-backups"],
        }),
      ),
    );
    expect(api.deleteBucket).not.toHaveBeenCalled();
    expect(
      await screen.findByText("Remove pinned bucket failed: Config store unavailable."),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Remove Pinned Bucket dialog" })).toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket missing-archive")).toBeInTheDocument();
  });

  it("closes pinned bucket removal as stale when the connection disappears", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const connection = makeSnapshot(initialState).config.connections[0]!;
    const missingConnectionSnapshot = {
      ...makeSnapshot(initialState),
      config: {
        ...makeSnapshot(initialState).config,
        connections: [],
      },
    };
    const { api } = await renderWithMockApi({
      appState: initialState,
      config: {
        connections: [
          {
            ...connection,
            pinnedBuckets: ["example-backups", "missing-archive"],
          },
        ],
      },
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          {
            name: "missing-archive",
            status: "error" as const,
            manuallyPinned: true,
            error: {
              category: "not-found" as const,
              title: "Bucket not found",
              message: "Bucket missing-archive was not found.",
              hint: "Remove the pin or check the bucket name.",
            },
          },
        ]),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket missing-archive"), {
      clientX: 96,
      clientY: 220,
    });
    await user.click(
      within(await screen.findByRole("menu", { name: "Bucket actions" })).getByRole("menuitem", {
        name: "Remove Pinned Bucket",
      }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Remove Pinned Bucket dialog" });
    await user.type(
      within(dialog).getByLabelText("Typed bucket delete confirmation"),
      "missing-archive",
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(missingConnectionSnapshot);
    });

    await user.click(within(dialog).getByRole("button", { name: "Confirm remove pinned bucket" }));

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Remove Pinned Bucket dialog" })).toBeNull();
    expect(api.updateConnection).not.toHaveBeenCalled();
    expect(api.deleteBucket).not.toHaveBeenCalled();
  });

  it("does not open already pinned manual buckets after active tab changes during bucket refresh", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const bucketRefresh = deferred<Awaited<ReturnType<BuckyApi["listBuckets"]>>>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const baseConnection = makeSnapshot(initialState).config.connections[0]!;
    const listBuckets = vi
      .fn()
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      ])
      .mockImplementationOnce(() => bucketRefresh.promise);
    const { api } = await renderWithMockApi({
      appState: initialState,
      config: {
        connections: [
          {
            ...baseConnection,
            pinnedBuckets: ["example-backups", "logs"],
          },
        ],
      },
      api: {
        listBuckets,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
    vi.mocked(api.updateConnection).mockClear();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();
    listBuckets.mockClear();

    await user.click(await screen.findByLabelText("Add manual bucket"));
    await user.type(screen.getByLabelText("Manual bucket name"), "logs");
    await user.click(screen.getByRole("button", { name: "Save and open manual bucket" }));

    expect(api.updateConnection).not.toHaveBeenCalled();
    await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      bucketRefresh.resolve([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
        { name: "logs", status: "verified" as const, manuallyPinned: true },
      ]);
      await bucketRefresh.promise;
    });

    expect(
      await screen.findByText(
        "Manual bucket context changed. Open the bucket dialog again to continue.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Manual Bucket dialog" })).toBeNull();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("keeps manual bucket saves when save-and-open navigation persistence fails", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
        ]),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    vi.mocked(api.listPrefix).mockClear();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("Add manual bucket"));
      await user.type(screen.getByLabelText("Manual bucket name"), "logs");
      await user.click(screen.getByRole("button", { name: "Save and open manual bucket" }));

      await waitFor(() =>
        expect(api.updateConnection).toHaveBeenCalledWith({
          id: connectionId,
          pinnedBuckets: ["example-backups", "logs"],
        }),
      );
      await waitFor(() =>
        expect(
          screen.getAllByText("Bucket selection failed: State store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(
        screen.queryByRole("dialog", { name: "Manual Bucket dialog" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText("Manual bucket save failed: State store unavailable.")).toBeNull();
      expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(api.listPrefix).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not open manual buckets after active tab changes during save", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const updateConnection = deferred<RendererSnapshot>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        updateConnection: vi.fn(() => updateConnection.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.listBuckets).mockClear();

    await user.click(await screen.findByLabelText("Add manual bucket"));
    await user.type(screen.getByLabelText("Manual bucket name"), "logs");
    await user.click(screen.getByRole("button", { name: "Save and open manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "logs"],
      }),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      updateConnection.resolve(switchedSnapshot);
      await updateConnection.promise;
    });

    expect(
      await screen.findByText(
        "Manual bucket context changed. Open the bucket dialog again to continue.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Manual Bucket dialog" })).toBeNull();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
    expect(api.listBuckets).not.toHaveBeenCalled();
  });

  it("does not restore stale active tabs after manual bucket save snapshots", async () => {
    const initialState = makeState();
    const staleSnapshot = makeActiveTabSwitchSnapshot(initialState);
    staleSnapshot.config.connections = staleSnapshot.config.connections.map((connection) =>
      connection.id === connectionId
        ? { ...connection, pinnedBuckets: ["example-backups", "logs"] }
        : connection,
    );
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        updateConnection: vi.fn(async () => staleSnapshot),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.listBuckets).mockClear();

    await user.click(await screen.findByLabelText("Add manual bucket"));
    await user.type(screen.getByLabelText("Manual bucket name"), "logs");
    await user.click(screen.getByRole("button", { name: "Save manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "logs"],
      }),
    );
    expect(
      await screen.findByText(
        "Manual bucket context changed. Open the bucket dialog again to continue.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Manual Bucket dialog" })).toBeNull();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
    expect(api.listBuckets).not.toHaveBeenCalled();
  });

  it("opens an existing bucket from the sidebar switcher", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}/welcome.txt`,
          type: "object" as const,
          key: "welcome.txt",
          displayName: `${request.bucket}-welcome.txt`,
          size: 18,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          { name: "logs", status: "verified" as const, manuallyPinned: false },
        ]),
        listPrefix,
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();

    await user.click(screen.getByLabelText("Open bucket logs"));

    await waitFor(() =>
      expect(
        vi
          .mocked(api.updateTab)
          .mock.calls.some(
            ([tab]) =>
              tab.bucket === "logs" &&
              tab.prefix === "" &&
              tab.filterText === "" &&
              tab.sort === undefined &&
              tab.loaded === false &&
              tab.selectedKeys.length === 0 &&
              (tab.selectedRowIds?.length ?? 0) === 0 &&
              (tab.historyBack?.length ?? 0) === 0 &&
              (tab.historyForward?.length ?? 0) === 0,
          ),
      ).toBe(true),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "logs",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("logs-welcome.txt")).toBeInTheDocument();
  });

  it("does not load selected buckets after active tab changes during selection", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const bucketSelection = deferred<AppState>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}/welcome.txt`,
          type: "object" as const,
          key: "welcome.txt",
          displayName: `${request.bucket}-welcome.txt`,
          size: 18,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          { name: "logs", status: "verified" as const, manuallyPinned: false },
        ]),
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => bucketSelection.promise);
    listPrefix.mockClear();

    await user.click(screen.getByLabelText("Open bucket logs"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ bucket: "logs" })),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      bucketSelection.resolve(switchedSnapshot.state);
      await bucketSelection.promise;
    });

    expect(
      await screen.findByText("Bucket selection changed. Select the bucket again to open it."),
    ).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.queryByText("logs-welcome.txt")).not.toBeInTheDocument();
  });

  it("pins percent-encoded manual S3 URI bucket names", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          { name: "reports-archive", status: "unverified" as const, manuallyPinned: true },
        ]),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(await screen.findByLabelText("Add manual bucket"));
    await user.type(screen.getByLabelText("Manual bucket name"), "s3://reports%2Darchive/path");
    await user.click(screen.getByRole("button", { name: "Save manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "reports-archive"],
      }),
    );
    expect(await screen.findByLabelText("Open bucket reports-archive")).toBeInTheDocument();
  });

  it("pins manual S3 URI bucket names with case-insensitive schemes", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          { name: "reports", status: "unverified" as const, manuallyPinned: true },
        ]),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(await screen.findByLabelText("Add manual bucket"));
    await user.type(screen.getByLabelText("Manual bucket name"), "S3://reports/archive/2026.csv");
    await user.click(screen.getByRole("button", { name: "Save manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "reports"],
      }),
    );
    expect(await screen.findByLabelText("Open bucket reports")).toBeInTheDocument();
  });

  it("surfaces manual bucket save failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        updateConnection: vi.fn(async () => {
          throw new Error("Config file is read-only.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await screen.findByText("manifest.json");
      vi.mocked(api.listBuckets).mockClear();

      await user.click(await screen.findByLabelText("Add manual bucket"));
      await user.type(screen.getByLabelText("Manual bucket name"), "logs");
      await user.click(screen.getByRole("button", { name: "Save manual bucket" }));

      await waitFor(() =>
        expect(api.updateConnection).toHaveBeenCalledWith({
          id: connectionId,
          pinnedBuckets: ["example-backups", "logs"],
        }),
      );
      expect(
        await screen.findByText("Manual bucket save failed: Config file is read-only."),
      ).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Manual Bucket" })).toBeInTheDocument();
      expect(screen.getByLabelText("Manual bucket name")).toHaveValue("logs");
      expect(api.listBuckets).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("blocks manual bucket names that decode to path-shaped S3 URI segments", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(await screen.findByLabelText("Add manual bucket"));
    await user.type(screen.getByLabelText("Manual bucket name"), "s3://reports%2Farchive/path");

    expect(screen.getByRole("button", { name: "Save manual bucket" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save and open manual bucket" })).toBeDisabled();
    expect(api.updateConnection).not.toHaveBeenCalled();
  });

  it("closes manual bucket dialogs without saving", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateConnection).mockClear();

    await user.click(await screen.findByLabelText("Add manual bucket"));
    await user.type(screen.getByLabelText("Manual bucket name"), "logs");
    await user.click(screen.getByLabelText("Close dialog"));

    expect(screen.queryByRole("heading", { name: "Manual Bucket" })).not.toBeInTheDocument();
    expect(api.updateConnection).not.toHaveBeenCalled();
  });

  it("opens a manually pinned bucket from the keyboard", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}/readme.txt`,
          type: "object" as const,
          key: "readme.txt",
          displayName: "readme.txt",
          size: 6,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          { name: "datasets", status: "unverified" as const, manuallyPinned: true },
        ]),
        listPrefix,
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("Add manual bucket"));
    await user.type(screen.getByLabelText("Manual bucket name"), "s3://datasets/folder/file.txt");
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "datasets"],
      }),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "datasets",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("readme.txt")).toBeInTheDocument();
  });

  it("routes standard keyboard accelerators for path, refresh, copy, inspector, and download", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await selectManifest(user);

    await user.keyboard("{Control>}c{/Control}");
    expect(writeText).toHaveBeenLastCalledWith("manifest.json");

    await user.keyboard("{Control>}{Shift>}c{/Shift}{/Control}");
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/manifest.json");

    await user.keyboard("{Control>}l{/Control}");
    expect(screen.getByLabelText("Path or S3 URI")).toHaveFocus();

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    await user.keyboard("{Control>}f{/Control}");
    expect(screen.getByLabelText("Toolbar filter loaded rows")).toHaveFocus();

    await user.click(document.body);
    await user.keyboard("{Control>}i{/Control}");
    expect(api.setLayout).toHaveBeenLastCalledWith(
      expect.objectContaining({ inspectorOpen: false }),
    );

    await user.keyboard("{Control>}d{/Control}");
    expect(await screen.findByLabelText("Download destination")).toBeInTheDocument();

    vi.mocked(api.listPrefix).mockClear();
    await user.keyboard("{Control>}r{/Control}");

    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          prefix: "",
        }),
      ),
    );
  });

  it("routes Meta keyboard accelerators for path focus and selection copy", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await selectManifest(user);

    await user.keyboard("{Meta>}c{/Meta}");
    expect(writeText).toHaveBeenLastCalledWith("manifest.json");

    await user.keyboard("{Meta>}{Shift>}c{/Shift}{/Meta}");
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/manifest.json");

    await user.keyboard("{Meta>}l{/Meta}");
    expect(screen.getByLabelText("Path or S3 URI")).toHaveFocus();
  });

  it("routes Meta keyboard accelerators for refresh, inspector, download, select all, and close", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    vi.mocked(api.updateTab).mockClear();
    await user.keyboard("{Meta>}a{/Meta}");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "manifest.json", "README.md"],
          selectedRowIds: ["prefix:configs/", "object:manifest.json", "object:README.md"],
        }),
      ),
    );

    await user.keyboard("{Meta>}d{/Meta}");
    expect(await screen.findByLabelText("Download destination")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByLabelText("Download destination")).not.toBeInTheDocument(),
    );

    vi.mocked(api.listPrefix).mockClear();
    await user.keyboard("{Meta>}r{/Meta}");
    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          prefix: "",
        }),
      ),
    );

    await user.click(document.body);
    await user.keyboard("{Meta>}i{/Meta}");
    expect(api.setLayout).toHaveBeenLastCalledWith(
      expect.objectContaining({ inspectorOpen: false }),
    );

    await user.keyboard("{Meta>}w{/Meta}");
    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
  });

  it("toggles the inspector from the toolbar button", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const toggleButton = await screen.findByRole("button", { name: "Toggle inspector" });
    const inspectorPane = document.querySelector("aside.inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    expect(inspectorPane).not.toHaveAttribute("aria-hidden");
    expect(toggleButton).toHaveAttribute("aria-pressed", "true");

    await user.click(toggleButton);

    expect(api.setLayout).toHaveBeenLastCalledWith(
      expect.objectContaining({ inspectorOpen: false }),
    );
    await waitFor(() => expect(inspectorPane).toHaveAttribute("aria-hidden", "true"));
    expect(toggleButton).toHaveAttribute("aria-pressed", "false");
  });

  it("surfaces inspector toggle failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        setLayout: vi.fn(async () => {
          throw new Error("Layout store unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      const toggleButton = await screen.findByRole("button", { name: "Toggle inspector" });
      const inspectorPane = document.querySelector("aside.inspector");
      expect(inspectorPane).toBeInstanceOf(HTMLElement);
      expect(inspectorPane).not.toHaveAttribute("aria-hidden");
      expect(toggleButton).toHaveAttribute("aria-pressed", "true");

      await user.click(toggleButton);

      expect(api.setLayout).toHaveBeenCalledWith(expect.objectContaining({ inspectorOpen: false }));
      await waitFor(() =>
        expect(
          screen.getAllByText("Inspector layout update failed: Layout store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(inspectorPane).not.toHaveAttribute("aria-hidden");
      expect(toggleButton).toHaveAttribute("aria-pressed", "true");
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not restore stale active tabs after delayed layout persistence", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const layoutUpdate = deferred<AppState>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        setLayout: vi.fn(() => layoutUpdate.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Toggle inspector" }));

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ inspectorOpen: false }),
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      layoutUpdate.resolve({
        ...initialState,
        layout: {
          ...initialState.layout,
          inspectorOpen: false,
        },
      });
      await layoutUpdate.promise;
    });

    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(document.querySelector("aside.inspector")).toHaveAttribute("aria-hidden", "true");
  });

  it("restores the transfer drawer collapsed state", async () => {
    await renderWithMockApi({
      appState: makeState({}, { transferDrawerOpen: false }),
      transfers: [
        {
          id: "transfer_1" as TransferId,
          operationId: "op_1" as OperationId,
          kind: "download",
          status: "running",
          connectionId,
          bucket: "example-backups",
          key: "manual.json",
          bytesDone: 12,
          bytesTotal: 120,
          attempts: 1,
          message: "Downloading",
        },
      ],
    });

    expect(await screen.findByRole("button", { name: "Toggle transfers" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.queryByRole("region", { name: "Transfers" })).not.toBeInTheDocument();
    expect(screen.queryByText("manual.json")).not.toBeInTheDocument();
  });

  it("toggles the transfer drawer from the toolbar and drawer header", async () => {
    const { api } = await renderWithMockApi({
      transfers: [
        {
          id: "transfer_1" as TransferId,
          operationId: "op_1" as OperationId,
          kind: "download",
          status: "running",
          connectionId,
          bucket: "example-backups",
          key: "manual.json",
          bytesDone: 12,
          bytesTotal: 120,
          attempts: 1,
          message: "Downloading",
        },
      ],
    });
    const user = userEvent.setup();

    await screen.findByRole("region", { name: "Transfers" });
    expect(await screen.findByText("manual.json")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Toggle transfers" }));

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferDrawerOpen: false }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Transfers" })).not.toBeInTheDocument(),
    );
    expect(screen.queryByText("manual.json")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Toggle transfers" }));

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferDrawerOpen: true }),
      ),
    );
    expect(await screen.findByRole("region", { name: "Transfers" })).toBeInTheDocument();
    expect(await screen.findByText("manual.json")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Hide transfers" }));

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferDrawerOpen: false }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Transfers" })).not.toBeInTheDocument(),
    );
  });

  it("toggles the transfer drawer from the view palette", async () => {
    const { api } = await renderWithMockApi({
      transfers: [
        {
          id: "transfer_1" as TransferId,
          operationId: "op_1" as OperationId,
          kind: "download",
          status: "running",
          connectionId,
          bucket: "example-backups",
          key: "manual.json",
          bytesDone: 12,
          bytesTotal: 120,
          attempts: 1,
          message: "Downloading",
        },
      ],
    });
    await screen.findByRole("region", { name: "Transfers" });
    expect(await screen.findByText("manual.json")).toBeInTheDocument();

    await emitNativeMenuCommand(api, "toggle-transfers");

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferDrawerOpen: false }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Transfers" })).not.toBeInTheDocument(),
    );
    expect(screen.queryByText("manual.json")).not.toBeInTheDocument();

    await emitNativeMenuCommand(api, "toggle-transfers");

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferDrawerOpen: true }),
      ),
    );
    expect(await screen.findByRole("region", { name: "Transfers" })).toBeInTheDocument();
    expect(await screen.findByText("manual.json")).toBeInTheDocument();
  });

  it("surfaces transfer drawer toggle failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        setLayout: vi.fn(async () => {
          throw new Error("Layout store unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      const drawer = await screen.findByRole("region", { name: "Transfers" });
      expect(drawer).toBeVisible();

      await user.click(screen.getByRole("button", { name: "Toggle transfers" }));

      expect(api.setLayout).toHaveBeenCalledWith(
        expect.objectContaining({ transferDrawerOpen: false }),
      );
      await waitFor(() =>
        expect(
          screen.getAllByText("Transfer drawer layout update failed: Layout store unavailable.")
            .length,
        ).toBeGreaterThan(0),
      );
      expect(drawer).toBeVisible();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not hijack text-editing shortcuts inside editable controls", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    await selectManifest(user);
    const filterInput = screen.getByLabelText("Toolbar filter loaded rows");
    await user.type(filterInput, "manifest");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.setLayout).mockClear();
    vi.mocked(api.startDownload).mockClear();
    vi.mocked(api.closeTab).mockClear();

    fireEvent.keyDown(filterInput, { key: "c", ctrlKey: true });
    fireEvent.keyDown(filterInput, { key: "a", ctrlKey: true });
    fireEvent.keyDown(filterInput, { key: "i", ctrlKey: true });
    fireEvent.keyDown(filterInput, { key: "d", ctrlKey: true });
    fireEvent.keyDown(filterInput, { key: "w", ctrlKey: true });
    fireEvent.keyDown(filterInput, { key: "Delete" });
    fireEvent.keyDown(filterInput, { key: "F2" });

    expect(writeText).not.toHaveBeenCalled();
    expect(api.updateTab).not.toHaveBeenCalledWith(
      expect.objectContaining({
        selectedKeys: expect.arrayContaining(["configs/", "manifest.json", "README.md"]),
      }),
    );
    expect(api.setLayout).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
    expect(api.closeTab).not.toHaveBeenCalled();
    expect(api.startDelete).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Delete dialog" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Rename / Move dialog" })).not.toBeInTheDocument();
    expect(filterInput).toHaveFocus();
  });

  it("keeps browser tabs to one visible label line", async () => {
    await renderWithMockApi({ state: { prefix: "configs/" } });

    const tabButton = await screen.findByRole("button", {
      name: "Activate tab example-backups",
    });

    expect(tabButton).toHaveAttribute("title", "example-backups · configs/");
    expect(within(tabButton).getByText("example-backups")).toBeInTheDocument();
    expect(tabButton.querySelector("small")).toBeNull();
  });

  it("routes global shortcuts from non-element event targets", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");

    await waitFor(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "i", ctrlKey: true }));
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ inspectorOpen: false }),
      );
    });
  });

  it("clears the selected file rows with Escape", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.updateTab).mockClear();

    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: [], selectedRowIds: [] }),
      ),
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection"),
    );
    expect(screen.queryByText("s3://example-backups/manifest.json")).not.toBeInTheDocument();
  });

  it("supports keyboard row navigation and range selection in the object list", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    expect(objectList).toHaveFocus();

    await user.keyboard("{ArrowDown}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );
    const configsRow = within(objectList).getByRole("rowheader", { name: "configs" }).closest("tr");
    expect(configsRow).toHaveAttribute("aria-rowindex", "2");
    expect(configsRow).toHaveAttribute("aria-selected", "true");
    expect(within(configsRow as HTMLElement).getByRole("cell", { name: "Prefix" })).toHaveAttribute(
      "aria-colindex",
      "2",
    );
    expect(objectList).toHaveAttribute("aria-activedescendant", configsRow?.id);
    expect(await screen.findByRole("heading", { name: "configs/" })).toBeInTheDocument();

    await user.keyboard("{ArrowDown}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["manifest.json"] }),
      ),
    );
    const manifestRow = within(objectList)
      .getByRole("rowheader", { name: "manifest.json" })
      .closest("tr");
    expect(manifestRow).toHaveAttribute("aria-rowindex", "3");
    expect(manifestRow).toHaveAttribute("aria-selected", "true");
    expect(objectList).toHaveAttribute("aria-activedescendant", manifestRow?.id);
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    expect(await screen.findByText("s3://example-backups/manifest.json")).toBeInTheDocument();

    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["manifest.json", "README.md"] }),
      ),
    );
    expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();
    expect(screen.getByText("2 objects")).toBeInTheDocument();
    expect(api.headObject).toHaveBeenCalledTimes(1);
  });

  it("clears object selection with Escape", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    const objectList = screen.getByLabelText("Object list");
    expect(screen.getByText("1 selected")).toBeInTheDocument();
    expect(screen.getByText("s3://example-backups/manifest.json")).toBeInTheDocument();
    expect(
      within(objectList).getByRole("rowheader", { name: "manifest.json" }).closest("tr"),
    ).toHaveAttribute("aria-selected", "true");

    vi.mocked(api.updateTab).mockClear();
    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    expect(screen.getByText("No selection")).toBeInTheDocument();
    expect(screen.queryByText("s3://example-backups/manifest.json")).not.toBeInTheDocument();
    expect(
      within(objectList).getByRole("rowheader", { name: "manifest.json" }).closest("tr"),
    ).toHaveAttribute("aria-selected", "false");
  });

  it("keeps selected rows visible when Escape selection cleanup fails", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    const objectList = screen.getByLabelText("Object list");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    expect(
      await screen.findByText("Selection clear failed: State store unavailable."),
    ).toBeInTheDocument();
    expect(screen.getByText("1 selected")).toBeInTheDocument();
    expect(screen.getByText("s3://example-backups/manifest.json")).toBeInTheDocument();
    expect(
      within(objectList).getByRole("rowheader", { name: "manifest.json" }).closest("tr"),
    ).toHaveAttribute("aria-selected", "true");
  });

  it("leaves object list state untouched when Escape has no selected rows", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");
    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    vi.mocked(api.updateTab).mockClear();

    fireEvent.keyDown(objectList, { key: "Escape" });

    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
    expect(
      within(objectList).getByRole("rowheader", { name: "manifest.json" }).closest("tr"),
    ).toHaveAttribute("aria-selected", "false");
  });

  it("clears a focused-but-unselected row with Escape after selection persistence fails", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    const objectList = screen.getByLabelText("Object list");
    const manifestRow = within(objectList)
      .getByRole("rowheader", { name: "manifest.json" })
      .closest("tr");
    expect(manifestRow).toBeInstanceOf(HTMLElement);
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));

    await user.click(within(objectList).getByRole("rowheader", { name: "manifest.json" }));

    await screen.findByText("Selection update failed: State store unavailable.");
    expect(objectList).toHaveAttribute("aria-activedescendant", manifestRow?.id);
    expect(manifestRow).toHaveAttribute("aria-selected", "false");
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
    expect(api.updateTab).toHaveBeenCalledOnce();

    fireEvent.keyDown(objectList, { key: "Escape" });

    await waitFor(() => expect(objectList).not.toHaveAttribute("aria-activedescendant"));
    expect(api.updateTab).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
  });

  it("starts keyboard range selection from the first row when Shift-arrow has no anchor", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();

    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/"],
          selectedRowIds: ["prefix:configs/"],
        }),
      ),
    );
    const configsRow = within(objectList).getByRole("rowheader", { name: "configs" }).closest("tr");
    expect(objectList).toHaveAttribute("aria-activedescendant", configsRow?.id);
    expect(configsRow).toHaveAttribute("aria-selected", "true");
    expect(api.headObject).not.toHaveBeenCalled();
  });

  it("does not select a prefix when Space has no previewable row", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();

    await user.keyboard(" ");

    expect(api.updateTab).not.toHaveBeenCalled();
    const configsRow = within(objectList).getByRole("rowheader", { name: "configs" }).closest("tr");
    expect(objectList).not.toHaveAttribute("aria-activedescendant");
    expect(configsRow).toHaveAttribute("aria-selected", "false");
    expect(api.headObject).not.toHaveBeenCalled();
    expect(api.preview).not.toHaveBeenCalled();
  });

  it("does not intercept Space when the object list has no active preview target", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    const handled = fireEvent.keyDown(document.body, { key: " " });

    expect(handled).toBe(true);
    expect(api.headObject).not.toHaveBeenCalled();
    expect(api.preview).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
  });

  it("supports legacy Spacebar key values for object previews", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    fireEvent.keyDown(objectList, { key: "Spacebar" });

    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          requestId: expect.stringMatching(/^preview-/u),
        }),
      ),
    );
    expectPreviewOverlay();
  });

  it("uses the prior keyboard anchor after filtering hides the focused row", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    await user.keyboard("{ArrowDown}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/"],
          selectedRowIds: ["prefix:configs/"],
        }),
      ),
    );

    await user.type(screen.getByLabelText("Toolbar filter loaded rows"), "manifest");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ filterText: "manifest" }),
      ),
    );
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    objectList.focus();
    await user.keyboard(" ");

    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          requestId: expect.stringMatching(/^preview-/u),
        }),
      ),
    );
    const manifestRow = within(objectList)
      .getByRole("rowheader", { name: "manifest.json" })
      .closest("tr");
    expect(manifestRow).toHaveAttribute("aria-selected", "false");
    expect(api.updateTab).not.toHaveBeenCalled();
  });

  it("does not open a row when Enter has no keyboard anchor", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();

    await user.keyboard("{Enter}");
    await nextTick();

    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.headObject).not.toHaveBeenCalled();
    expect(objectList).not.toHaveAttribute("aria-activedescendant");
    expect(screen.getByText("No selection")).toBeInTheDocument();
  });

  it("supports pointer range and toggle selection in the object list", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    const objectList = screen.getByLabelText("Object list");

    fireEvent.click(within(objectList).getByText("configs"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );

    fireEvent.click(within(objectList).getByText("README.md"), { shiftKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/", "manifest.json", "README.md"] }),
      ),
    );
    expect(await screen.findByRole("heading", { name: "3 selected" })).toBeInTheDocument();
    expect(screen.getByText("2 objects")).toBeInTheDocument();
    expect(screen.getByText("1 prefix")).toBeInTheDocument();

    fireEvent.click(within(objectList).getByText("manifest.json"), { ctrlKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/", "README.md"] }),
      ),
    );

    fireEvent.click(within(objectList).getByText("manifest.json"), { ctrlKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/", "README.md", "manifest.json"] }),
      ),
    );
    expect(api.headObject).not.toHaveBeenCalled();
  });

  it("drops stale restored row ids when pointer selection is updated", async () => {
    const state = makeState();
    state.tabs[0] = {
      ...state.tabs[0]!,
      selectedKeys: ["missing.json"],
      selectedRowIds: ["object:missing.json"],
    };
    const { api } = await renderWithMockApi({ appState: state });

    await screen.findByText("manifest.json");
    const objectList = screen.getByLabelText("Object list");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.click(within(objectList).getByText("manifest.json"), { ctrlKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["manifest.json"],
          selectedRowIds: ["object:manifest.json"],
        }),
      ),
    );
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("1 selected");
  });

  it("surfaces row selection persistence failures without loading object details", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      fireEvent.click(screen.getByText("manifest.json"));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            selectedKeys: ["manifest.json"],
            selectedRowIds: ["object:manifest.json"],
          }),
        ),
      );
      expect(
        screen.getAllByText("Selection update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(screen.getByText("No selection")).toBeInTheDocument();
      await nextTick();
      expect(api.headObject).not.toHaveBeenCalled();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not load object details after active tab changes during row selection persistence", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const selectionUpdate = deferred<AppState>();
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

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => selectionUpdate.promise);

    fireEvent.click(screen.getByText("manifest.json"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["manifest.json"],
          selectedRowIds: ["object:manifest.json"],
        }),
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      selectionUpdate.resolve(
        makeState({
          selectedKeys: ["manifest.json"],
          selectedRowIds: ["object:manifest.json"],
        }),
      );
      await selectionUpdate.promise;
    });

    expect(
      await screen.findByText("View state changed. Repeat the action to continue."),
    ).toBeInTheDocument();
    expect(api.headObject).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("surfaces select-all persistence failures without replacing the listing", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.keyboard("{Control>}a{/Control}");

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            selectedKeys: ["configs/", "manifest.json", "README.md"],
            selectedRowIds: ["prefix:configs/", "object:manifest.json", "object:README.md"],
          }),
        ),
      );
      expect(
        screen.getAllByText("Selection update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(screen.getByText("No selection")).toBeInTheDocument();
      await nextTick();
      expect(api.headObject).not.toHaveBeenCalled();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("indicates when additional selected rows are hidden in the inspector", async () => {
    const rows = Array.from({ length: 9 }, (_item, index) => {
      const key = `item-${index + 1}.txt`;
      return {
        id: `object:${key}`,
        type: "object" as const,
        key,
        displayName: key,
        size: index + 1,
      };
    });
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows,
          isTruncated: false,
          loadedCount: rows.length,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("item-9.txt");
    vi.mocked(api.updateTab).mockClear();
    screen.getByLabelText("Object list").focus();

    await user.keyboard("{Control>}a{/Control}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: rows.map((row) => row.key) }),
      ),
    );
    expect(await screen.findByRole("heading", { name: "9 selected" })).toBeInTheDocument();
    const selectedRows = screen.getByLabelText("Selected rows");
    expect(within(selectedRows).getByText("item-8.txt")).toBeInTheDocument();
    expect(within(selectedRows).queryByText("item-9.txt")).not.toBeInTheDocument();
    expect(within(selectedRows).getByText("1 more selected")).toBeInTheDocument();
  });

  it("supports reverse row navigation, enter, and keyboard context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();

    await user.keyboard("{ArrowUp}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["README.md"] }),
      ),
    );
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "README.md",
        false,
      ),
    );

    vi.mocked(api.headObject).mockClear();
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "README.md",
        true,
      ),
    );

    objectList.focus();
    fireEvent.keyDown(objectList, { key: "ContextMenu" });

    expect(await screen.findByRole("menu", { name: "Selection actions" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Preview" })).toBeInTheDocument();
  });

  it("opens the object-list context menu with Shift-F10 when no row is selected", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    fireEvent.keyDown(objectList, { key: "F10", shiftKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );
    expect(await screen.findByRole("menu", { name: "Selection actions" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Copy S3 URIs" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Preview" })).not.toBeInTheDocument();

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument(),
    );
  });

  it("opens the keyboard context menu from restored row selection", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const { api } = await renderWithMockApi({
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    await waitFor(() => expect(pushSnapshot).toBeDefined());

    act(() => {
      pushSnapshot?.(
        makeSnapshot(
          makeState({
            loaded: true,
            selectedKeys: ["README.md"],
            selectedRowIds: ["object:README.md"],
          }),
        ),
      );
    });

    const objectList = screen.getByLabelText("Object list");
    await waitFor(() => {
      const readmeRow = within(objectList)
        .getByRole("rowheader", { name: "README.md" })
        .closest("tr");
      expect(readmeRow).toHaveAttribute("aria-selected", "true");
    });

    objectList.focus();
    fireEvent.keyDown(objectList, { key: "ContextMenu" });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Keys" }));

    expect(writeText).toHaveBeenLastCalledWith("README.md");
    expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument();
  });

  it("extends restored row selection from the restored row with Shift-arrow", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const { api } = await renderWithMockApi({
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    await waitFor(() => expect(pushSnapshot).toBeDefined());

    act(() => {
      pushSnapshot?.(
        makeSnapshot(
          makeState({
            loaded: true,
            selectedKeys: ["manifest.json"],
            selectedRowIds: ["object:manifest.json"],
          }),
        ),
      );
    });

    const objectList = screen.getByLabelText("Object list");
    await waitFor(() => {
      const manifestRow = within(objectList)
        .getByRole("rowheader", { name: "manifest.json" })
        .closest("tr");
      expect(manifestRow).toHaveAttribute("aria-selected", "true");
    });

    objectList.focus();
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["manifest.json", "README.md"],
          selectedRowIds: ["object:manifest.json", "object:README.md"],
        }),
      ),
    );
    const readmeRow = within(objectList)
      .getByRole("rowheader", { name: "README.md" })
      .closest("tr");
    expect(objectList).toHaveAttribute("aria-activedescendant", readmeRow?.id);
  });

  it("closes the active tab from the keyboard and loads the next tab", async () => {
    const secondTab: BrowseTabState = {
      id: "tab_second" as TabId,
      connectionId,
      bucket: "db-snapshots",
      prefix: "",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}.txt`,
          type: "object" as const,
          key: `${request.bucket}.txt`,
          displayName: `${request.bucket}.txt`,
          size: 10,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, secondTab];
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("example-backups.txt")).toBeInTheDocument();
    await user.keyboard("{Control>}w{/Control}");

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "db-snapshots",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("db-snapshots.txt")).toBeInTheDocument();
  });

  it("closes tabs from middle click on the tab strip", async () => {
    const secondTab: BrowseTabState = {
      id: "tab_second" as TabId,
      connectionId,
      bucket: "db-snapshots",
      prefix: "",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}.txt`,
          type: "object" as const,
          key: `${request.bucket}.txt`,
          displayName: `${request.bucket}.txt`,
          size: 10,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, secondTab];
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });

    const activeTabButton = await screen.findByRole("button", {
      name: "Activate tab example-backups",
    });
    fireEvent(activeTabButton, new MouseEvent("auxclick", { bubbles: true, button: 2 }));
    await nextTick();
    expect(api.closeTab).not.toHaveBeenCalled();

    fireEvent(activeTabButton, new MouseEvent("auxclick", { bubbles: true, button: 1 }));

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "db-snapshots",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("db-snapshots.txt")).toBeInTheDocument();
  });

  it("shows close controls on tabs and closes inactive tabs directly", async () => {
    const state = makeState();
    const active = state.tabs[0]!;
    const secondTab: BrowseTabState = {
      id: "tab_second" as TabId,
      connectionId,
      bucket: "db-snapshots",
      prefix: "daily/",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    state.tabs = [active, secondTab];
    const { api } = await renderWithMockApi({ appState: state });
    const user = userEvent.setup();

    expect(
      await screen.findByRole("button", { name: "Close tab example-backups" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close tab db-snapshots" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close tab db-snapshots" }));

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(secondTab.id));
    expect(
      screen.queryByRole("button", { name: "Close tab db-snapshots" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });

  it("surfaces failed tab close without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.closeTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.keyboard("{Control>}w{/Control}");

      await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
      expect(
        screen.getAllByText("Close tab failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not restore stale active tabs after delayed tab close responses", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const closeTab = deferred<AppState>();
    const secondTab: BrowseTabState = {
      id: "tab_second" as TabId,
      connectionId,
      bucket: "db-snapshots",
      prefix: "",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const thirdTab: BrowseTabState = {
      id: "tab_third" as TabId,
      connectionId,
      bucket: "logs",
      prefix: "archive/",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const initialState = makeState();
    const active = initialState.tabs[0]!;
    initialState.tabs = [active, secondTab];
    const staleCloseState: AppState = {
      ...initialState,
      activeTabId: secondTab.id,
      tabs: [secondTab],
    };
    const switchedSnapshot = makeSnapshot({
      ...initialState,
      activeTabId: thirdTab.id,
      tabs: [active, secondTab, thirdTab],
    });
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        closeTab: vi.fn(() => closeTab.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.listPrefix).mockClear();

    await user.keyboard("{Control>}w{/Control}");

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      closeTab.resolve(staleCloseState);
      await closeTab.promise;
    });

    expect(
      await screen.findByText("Tab context changed. Repeat the tab action to continue."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("ignores post-close bucket discovery after active tab snapshot changes", async () => {
    type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const postCloseBuckets = deferred<BucketListResult>();
    const secondTab: BrowseTabState = {
      id: "tab_second" as TabId,
      connectionId,
      prefix: "",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const thirdTab: BrowseTabState = {
      id: "tab_third" as TabId,
      connectionId,
      bucket: "logs",
      prefix: "archive/",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const initialState = makeState();
    const active = initialState.tabs[0]!;
    initialState.tabs = [active, secondTab];
    const switchedSnapshot = makeSnapshot({
      ...initialState,
      activeTabId: thirdTab.id,
      tabs: [secondTab, thirdTab],
    });
    const listBuckets = vi
      .fn()
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      ])
      .mockImplementationOnce(() => postCloseBuckets.promise);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        listBuckets,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await screen.findByLabelText("Open bucket example-backups");
    await user.keyboard("{Control>}w{/Control}");

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
    await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      postCloseBuckets.resolve([
        { name: "stale-after-close", status: "verified" as const, manuallyPinned: false },
      ]);
      await postCloseBuckets.promise;
    });

    await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
    expect(screen.queryByLabelText("Open bucket stale-after-close")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("closes into an empty shell tab without showing a refresh affordance", async () => {
    const shellTab: BrowseTabState = {
      id: "tab_shell" as TabId,
      prefix: "",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, shellTab];
    const { api } = await renderWithMockApi({ appState: state });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.listPrefix).mockClear();

    await user.keyboard("{Control>}w{/Control}");

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
    const objectList = screen.getByLabelText("Object list");
    expect(within(objectList).queryByText("manifest.json")).not.toBeInTheDocument();
    expect(within(objectList).getByText("Choose a connection.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh to load" })).not.toBeInTheDocument();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("closes into a connection shell tab without refreshing a prefix", async () => {
    const connectionShellTab: BrowseTabState = {
      id: "tab_connection_shell" as TabId,
      connectionId,
      prefix: "",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    };
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, connectionShellTab];
    const { api } = await renderWithMockApi({ appState: state });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.listBuckets).mockClear();

    await user.keyboard("{Control>}w{/Control}");

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
    const objectList = screen.getByLabelText("Object list");
    expect(within(objectList).getByText("Choose a bucket.")).toBeInTheDocument();
    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
    expect(api.listBuckets).toHaveBeenCalledWith(connectionId);
    expect(api.listPrefix).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Refresh to load" })).not.toBeInTheDocument();
  });

  it("closes the active no-connection shell tab without loading buckets or prefixes", async () => {
    const shellTab: BrowseTabState = {
      id: "tab_shell" as TabId,
      prefix: "",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    };
    const state = makeState();
    state.activeTabId = shellTab.id;
    state.tabs = [shellTab];
    const { api } = await renderWithMockApi({ appState: state });

    await screen.findByLabelText("Close tab New tab");
    vi.mocked(api.closeTab).mockClear();
    vi.mocked(api.listBuckets).mockClear();
    vi.mocked(api.listPrefix).mockClear();

    await emitNativeMenuCommand(api, "close-tab");

    expect(api.closeTab).toHaveBeenCalledWith(shellTab.id);
    expect(api.listBuckets).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Close tab New tab")).toBeInTheDocument();
    expect(screen.getByLabelText("Select connection AWS")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh to load" })).not.toBeInTheDocument();
  });

  it("opens a new tab without showing stale rows from the previous tab", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();

    await user.click(screen.getByLabelText("New tab"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "",
          selectedKeys: [],
          loaded: false,
          historyBack: [],
          historyForward: [],
        }),
      ),
    );
    const newTab = vi.mocked(api.updateTab).mock.lastCall?.[0];
    expect(newTab).not.toHaveProperty("connectionId");
    expect(newTab).not.toHaveProperty("bucket");
    const objectList = screen.getByLabelText("Object list");
    expect(within(objectList).queryByText("manifest.json")).not.toBeInTheDocument();
    expect(within(objectList).getByText("Choose a connection.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Activate tab New tab" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    expect(screen.getByLabelText("Back")).toBeDisabled();
    expect(screen.getByLabelText("Forward")).toBeDisabled();
    expect(screen.getByLabelText("Up")).toBeDisabled();
  });

  it("recovers connection selection when restored active tab state is missing", async () => {
    const restoredState = makeState();
    restoredState.activeTabId = "tab_missing" as TabId;
    const { api } = await renderWithMockApi({ appState: restoredState });
    const user = userEvent.setup();

    await screen.findByLabelText("Select connection AWS");
    expect(api.listPrefix).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText("Select connection AWS"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: undefined,
          prefix: "",
          filterText: "",
          selectedKeys: [],
          selectedRowIds: [],
          loaded: false,
          historyBack: [],
          historyForward: [],
        }),
      ),
    );
    const objectList = screen.getByLabelText("Object list");
    expect(within(objectList).getByText("Choose a bucket.")).toBeInTheDocument();
    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("surfaces failed new tab creation without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByLabelText("New tab"));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            prefix: "",
            selectedKeys: [],
            loaded: false,
            historyBack: [],
            historyForward: [],
          }),
        ),
      );
      expect(
        screen.getAllByText("New tab failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not restore stale active tabs after delayed new tab responses", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const newTabPersistence = deferred<AppState>();
    const initialState = makeState();
    const staleNewTab: BrowseTabState = {
      id: "tab_stale_new" as TabId,
      prefix: "",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
    };
    const staleNewTabState: AppState = {
      ...initialState,
      activeTabId: staleNewTab.id,
      tabs: [...initialState.tabs, staleNewTab],
    };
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

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => newTabPersistence.promise);

    await user.click(screen.getByLabelText("New tab"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "",
          selectedKeys: [],
          loaded: false,
        }),
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      newTabPersistence.resolve(staleNewTabState);
      await newTabPersistence.promise;
    });

    expect(
      await screen.findByText("Tab context changed. Repeat the tab action to continue."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(screen.queryByText("Choose a connection.")).not.toBeInTheDocument();
  });

  it("surfaces connection switch persistence failures without replacing the current listing", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const backupConnectionId = "conn_archive" as ConnectionId;
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const connections: RendererSnapshot["config"]["connections"] = [
      baseConnection,
      {
        ...baseConnection,
        id: backupConnectionId,
        displayName: "Archive Account",
        provider: "custom",
        endpoint: "https://objects.example.test",
        region: "us-west-2",
        maskedAccessKeyId: "ARCH...TEST",
      },
    ];
    const listBuckets = vi.fn(async (id: ConnectionId) =>
      id === backupConnectionId
        ? [{ name: "archive", status: "verified" as const, manuallyPinned: false }]
        : [{ name: "example-backups", status: "verified" as const, manuallyPinned: false }],
    );
    const { api } = await renderWithMockApi({
      config: { connections },
      api: { listBuckets },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    listBuckets.mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByRole("button", { name: "Select connection Archive Account" }));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            connectionId: backupConnectionId,
            bucket: undefined,
            prefix: "",
          }),
        ),
      );
      expect(
        screen.getAllByText("Connection switch failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
      expect(listBuckets).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("surfaces bucket selection persistence failures without loading the new bucket", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const listBuckets = vi.fn(async () => [
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      { name: "reports", status: "verified" as const, manuallyPinned: false },
    ]);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}.json`,
          type: "object" as const,
          key: `${request.bucket}.json`,
          displayName: `${request.bucket}.json`,
          size: 10,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            ...baseConnection,
            pinnedBuckets: ["example-backups", "reports"],
          },
        ],
      },
      api: { listBuckets, listPrefix },
    });
    const user = userEvent.setup();
    await screen.findByText("example-backups.json");
    await screen.findByLabelText("Open bucket reports");
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByLabelText("Open bucket reports"));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            bucket: "reports",
            prefix: "",
          }),
        ),
      );
      expect(
        screen.getAllByText("Bucket selection failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("example-backups.json")).toBeInTheDocument();
      expect(screen.queryByText("reports.json")).not.toBeInTheDocument();
      expect(listPrefix).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("ignores stale bucket discovery after switching connections", async () => {
    type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;
    const backupConnectionId = "conn_archive" as ConnectionId;
    const stalePrimaryBuckets = deferred<BucketListResult>();
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const connections: RendererSnapshot["config"]["connections"] = [
      baseConnection,
      {
        ...baseConnection,
        id: backupConnectionId,
        displayName: "Archive Account",
        provider: "custom",
        endpoint: "https://objects.example.test",
        region: "us-west-2",
        maskedAccessKeyId: "ARCH...TEST",
      },
    ];
    let primaryBucketCalls = 0;
    const listBuckets = vi.fn((id: ConnectionId) => {
      if (id === backupConnectionId) {
        return Promise.resolve([
          { name: "archive", status: "verified" as const, manuallyPinned: false },
        ]);
      }
      primaryBucketCalls += 1;
      if (primaryBucketCalls === 1) {
        return Promise.resolve([
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
        ]);
      }
      return stalePrimaryBuckets.promise;
    });
    const { api } = await renderWithMockApi({
      config: { connections },
      api: { listBuckets },
    });
    const user = userEvent.setup();

    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Refresh buckets"));
    await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByRole("button", { name: "Select connection Archive Account" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId: backupConnectionId,
          bucket: undefined,
          prefix: "",
          filterText: "",
          sort: undefined,
          selectedKeys: [],
          selectedRowIds: [],
          loaded: false,
          historyBack: [],
          historyForward: [],
        }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument(),
    );
    expect(await screen.findByLabelText("Open bucket archive")).toBeInTheDocument();
    await waitFor(() => expect(api.listBuckets).toHaveBeenLastCalledWith(backupConnectionId));

    stalePrimaryBuckets.resolve([
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
    ]);

    await waitFor(() =>
      expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText("Open bucket archive")).toBeInTheDocument();
  });

  it("does not load selected connection buckets after active tab changes during selection", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const connectionSelection = deferred<AppState>();
    const backupConnectionId = "conn_archive" as ConnectionId;
    const initialState = makeState();
    const baseConnection = makeSnapshot(initialState).config.connections[0]!;
    const connections: RendererSnapshot["config"]["connections"] = [
      baseConnection,
      {
        ...baseConnection,
        id: backupConnectionId,
        displayName: "Archive Account",
        provider: "custom",
        endpoint: "https://objects.example.test",
        region: "us-west-2",
        maskedAccessKeyId: "ARCH...TEST",
      },
    ];
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    switchedSnapshot.config = {
      ...switchedSnapshot.config,
      connections,
    };
    const selectedState: AppState = {
      ...initialState,
      tabs: [
        {
          ...initialState.tabs[0]!,
          connectionId: backupConnectionId,
          bucket: undefined,
          prefix: "",
          filterText: "",
          sort: undefined,
          selectedKeys: [],
          selectedRowIds: [],
          loaded: false,
          historyBack: [],
          historyForward: [],
        },
      ],
    };
    const listBuckets = vi.fn(async (id: ConnectionId) =>
      id === backupConnectionId
        ? [{ name: "archive", status: "verified" as const, manuallyPinned: false }]
        : [{ name: "example-backups", status: "verified" as const, manuallyPinned: false }],
    );
    const { api } = await renderWithMockApi({
      appState: initialState,
      config: { connections },
      api: {
        listBuckets,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await screen.findByLabelText("Open bucket example-backups");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => connectionSelection.promise);
    listBuckets.mockClear();

    await user.click(screen.getByRole("button", { name: "Select connection Archive Account" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId: backupConnectionId,
          bucket: undefined,
          prefix: "",
        }),
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      connectionSelection.resolve(selectedState);
      await connectionSelection.promise;
    });

    expect(
      await screen.findByText(
        "Connection selection changed. Select the connection again to open it.",
      ),
    ).toBeInTheDocument();
    expect(listBuckets).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Open bucket archive")).not.toBeInTheDocument();
  });

  it("selects all loaded rows and starts batch downloads with prefixes", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    await user.keyboard("{Control>}a{/Control}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "manifest.json", "README.md"],
        }),
      ),
    );
    await user.click(screen.getByLabelText("Download"));
    expect(
      await screen.findByText(/the total is still being discovered until enumeration finishes/u),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Choose exact download file")).not.toBeInTheDocument();
    await user.click(await screen.findByLabelText("Choose download destination"));
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json", "README.md"],
        prefixes: ["configs/"],
        destination: "/tmp/bucky-downloads",
        destinationKind: "directory",
        conflictPolicy: "rename",
      }),
    );
    expect(api.chooseSavePath).not.toHaveBeenCalled();
  });

  it("opens a row context menu and copies the selected prefix S3 URI", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(screen.getByText("configs"), { clientX: 96, clientY: 128 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    const nestedContextMenu = createEvent.contextMenu(menu);
    fireEvent(menu, nestedContextMenu);
    expect(nestedContextMenu.defaultPrevented).toBe(true);
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );
    expect(within(menu).queryByRole("menuitem", { name: "Create Presigned URL" })).toBeNull();

    await user.click(within(menu).getByRole("menuitem", { name: "Copy S3 URIs" }));

    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/configs/");
    expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument();
  });

  it("positions row context menus away from zero-coordinate events", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(screen.getByText("configs"), { clientX: 0, clientY: 0 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    expect(menu).toHaveStyle({ left: "24px", top: "24px" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/"],
          selectedRowIds: ["prefix:configs/"],
        }),
      ),
    );
  });

  it("does not run context menu actions after active tab changes", async () => {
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
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(screen.getByText("configs"), { clientX: 96, clientY: 128 });
    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(menu).getByRole("menuitem", { name: "Copy S3 URIs" }));

    expect(
      await screen.findByText(
        "Context menu selection changed. Open the menu again to act on items.",
      ),
    ).toBeInTheDocument();
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument();
  });

  it("surfaces context-menu selection persistence failures without opening the menu", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      fireEvent.contextMenu(screen.getByText("configs"), { clientX: 96, clientY: 128 });

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            selectedKeys: ["configs/"],
            selectedRowIds: ["prefix:configs/"],
          }),
        ),
      );
      expect(
        screen.getAllByText("Selection update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("copies keys and starts deletes from the row context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    const objectList = screen.getByLabelText("Object list");
    const manifestRow = () => within(objectList).getByText("manifest.json");

    fireEvent.contextMenu(manifestRow(), { clientX: 140, clientY: 150 });

    let menu = await screen.findByRole("menu", { name: "Selection actions" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["manifest.json"] }),
      ),
    );
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Keys" }));

    expect(writeText).toHaveBeenLastCalledWith("manifest.json");
    expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument();

    fireEvent.contextMenu(manifestRow(), { clientX: 140, clientY: 150 });

    menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Delete" }));
    expect(await screen.findByText("Delete manifest.json?")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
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

      await user.click(screen.getByLabelText("Delete"));
      expect(await screen.findByText("Delete manifest.json?")).toBeInTheDocument();
      await user.click(screen.getByLabelText("Confirm delete"));

      await waitFor(() =>
        expect(api.startDelete).toHaveBeenCalledWith({
          connectionId,
          bucket: "example-backups",
          keys: ["manifest.json"],
          prefixes: [],
        }),
      );
      expect(
        await screen.findByText("Delete start failed: Delete queue unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Delete dialog" })).toBeInTheDocument();
      expect(screen.getByLabelText("Confirm delete")).toBeEnabled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not open delete confirmations after active tab changes during versioning checks", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const versioning = deferred<string | undefined>();
    const initialState = makeState();
    const primaryTab = initialState.tabs[0]!;
    const secondTab: BrowseTabState = {
      ...primaryTab,
      id: "tab_second" as TabId,
      prefix: "archive/",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
    };
    const switchedSnapshot = makeSnapshot({
      ...initialState,
      activeTabId: secondTab.id,
      tabs: [primaryTab, secondTab],
    });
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

    await user.click(screen.getByLabelText("Delete"));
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
    expect(screen.queryByRole("dialog", { name: "Delete dialog" })).toBeNull();
    expect(api.startDelete).not.toHaveBeenCalled();
  });

  it("does not start deletes from stale confirmations after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const primaryTab = initialState.tabs[0]!;
    const secondTab: BrowseTabState = {
      ...primaryTab,
      id: "tab_second" as TabId,
      prefix: "archive/",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
    };
    const switchedSnapshot = makeSnapshot({
      ...initialState,
      activeTabId: secondTab.id,
      tabs: [primaryTab, secondTab],
    });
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

    await user.click(screen.getByLabelText("Delete"));
    const dialog = await screen.findByRole("dialog", { name: "Delete dialog" });
    expect(within(dialog).getByText("Delete manifest.json?")).toBeInTheDocument();

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByLabelText("Confirm delete"));

    expect(
      await screen.findByText("Delete selection changed. Select the items again to delete."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Delete dialog" })).toBeNull();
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

    await user.click(screen.getByLabelText("Delete"));
    const dialog = await screen.findByRole("dialog", { name: "Delete dialog" });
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
    expect(screen.queryByRole("dialog", { name: "Delete dialog" })).toBeNull();
  });

  it("starts downloads and opens download options from the row context menu", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    const objectList = screen.getByLabelText("Object list");
    const manifestRow = () => within(objectList).getByText("manifest.json");

    fireEvent.contextMenu(manifestRow(), { clientX: 140, clientY: 150 });

    let menu = await screen.findByRole("menu", { name: "Selection actions" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["manifest.json"] }),
      ),
    );
    await user.click(within(menu).getByRole("menuitem", { name: "Download" }));

    await waitFor(() =>
      expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
    );
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/default-downloads",
        destinationKind: "directory",
        conflictPolicy: "ask",
      }),
    );
    expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument();

    vi.mocked(api.localPathExists).mockClear();
    vi.mocked(api.startDownload).mockClear();

    fireEvent.contextMenu(manifestRow(), { clientX: 140, clientY: 150 });

    menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Download Options" }));

    expect(await screen.findByLabelText("Download destination")).toHaveValue(
      "/tmp/default-downloads",
    );
    expect(screen.getByLabelText("Local conflict policy")).toHaveValue("rename");
    expect(api.localPathExists).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("starts recursive prefix rename plans from the row context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(screen.getByText("configs"), { clientX: 96, clientY: 128 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );
    await user.click(within(menu).getByRole("menuitem", { name: "Rename or Move" }));

    expect(await screen.findByRole("heading", { name: "Rename / Move" })).toBeInTheDocument();
    expect(screen.getByText(/This is not atomic/u)).toBeInTheDocument();
    expect(screen.getByText(/partial failure may leave data in both/u)).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");
    expect(
      screen.getByText(/Overwrite policy may replace existing destination objects/u),
    ).toBeInTheDocument();
    expect(screen.getByText("prefix archive/")).toBeInTheDocument();
    expect(
      screen.getByText(/Recursive prefix moves enumerate objects as the operation runs/u),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Typed rename confirmation")).toHaveValue("");
    expect(screen.getByLabelText("Start rename or move")).toBeDisabled();
    await user.type(screen.getByLabelText("Typed rename confirmation"), "wrong/");
    expect(screen.getByLabelText("Start rename or move")).toBeDisabled();
    await user.keyboard("{Enter}");
    expect(api.startRename).not.toHaveBeenCalled();
    await user.clear(screen.getByLabelText("Typed rename confirmation"));
    await user.type(screen.getByLabelText("Typed rename confirmation"), "configs/");
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          sourcePrefix: "configs/",
          destinationPrefix: "archive/",
          remoteConflictPolicy: "overwrite",
          items: [],
          prefixItems: [{ sourcePrefix: "configs/", destinationPrefix: "archive/" }],
        }),
      ),
    );
  });

  it("starts copy-to-prefix plans from the row context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    const objectList = screen.getByLabelText("Object list");

    fireEvent.contextMenu(within(objectList).getByText("manifest.json"), {
      clientX: 140,
      clientY: 150,
    });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["manifest.json"] }),
      ),
    );
    await user.click(within(menu).getByRole("menuitem", { name: "Copy to Prefix" }));

    expect(await screen.findByRole("heading", { name: "Copy" })).toBeInTheDocument();
    expect(screen.getByText(/S3 copy leaves originals in place/u)).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "skip");
    await user.click(screen.getByLabelText("Start copy"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          operation: "copy",
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          destinationPrefix: "archive/",
          remoteConflictPolicy: "skip",
          items: [
            expect.objectContaining({
              sourceKey: "manifest.json",
              destinationKey: "archive/manifest.json",
              deleteOriginalAfterCopy: false,
            }),
          ],
          prefixItems: [],
        }),
      ),
    );
  });

  it("starts recursive prefix copy plans from the row context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(screen.getByText("configs"), { clientX: 96, clientY: 128 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );
    await user.click(within(menu).getByRole("menuitem", { name: "Copy to Prefix" }));

    expect(await screen.findByRole("heading", { name: "Copy" })).toBeInTheDocument();
    expect(screen.getByText(/S3 copy leaves originals in place/u)).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    expect(
      screen.getByText(/Recursive prefix copies enumerate objects as the operation runs/u),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Typed rename confirmation")).toHaveValue("");
    expect(screen.getByLabelText("Start copy")).toBeDisabled();
    await user.type(screen.getByLabelText("Typed rename confirmation"), "configs/");
    expect(screen.getByLabelText("Start copy")).toBeEnabled();
    await user.click(screen.getByLabelText("Start copy"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          operation: "copy",
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          sourcePrefix: "configs/",
          destinationPrefix: "archive/",
          items: [],
          prefixItems: [{ sourcePrefix: "configs/", destinationPrefix: "archive/" }],
        }),
      ),
    );
  });

  it("requires an empty typed bucket confirmation for multi-prefix rename plans", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "prefix:configs/",
              type: "prefix" as const,
              key: "configs/",
              displayName: "configs",
            },
            {
              id: "prefix:database/",
              type: "prefix" as const,
              key: "database/",
              displayName: "database",
            },
            {
              id: "object:manifest.json",
              type: "object" as const,
              key: "manifest.json",
              displayName: "manifest.json",
              size: 3481,
            },
          ],
          isTruncated: false,
          loadedCount: 3,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("database");
    const objectList = screen.getByLabelText("Object list");
    fireEvent.click(within(objectList).getByText("configs"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );

    fireEvent.click(within(objectList).getByText("database"), { ctrlKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/", "database/"] }),
      ),
    );

    fireEvent.contextMenu(within(objectList).getByText("database"), { clientX: 96, clientY: 128 });
    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Rename or Move" }));

    expect(await screen.findByRole("heading", { name: "Rename / Move" })).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    expect(screen.getByText(/Type the bucket name before starting/u)).toBeInTheDocument();
    const typedConfirmation = screen.getByLabelText("Typed rename confirmation");
    expect(typedConfirmation).toHaveValue("");
    expect(screen.getByLabelText("Start rename or move")).toBeDisabled();

    await user.type(typedConfirmation, "configs/");
    expect(screen.getByLabelText("Start rename or move")).toBeDisabled();
    await user.clear(typedConfirmation);
    await user.type(typedConfirmation, "example-backups");
    expect(screen.getByLabelText("Start rename or move")).toBeEnabled();
    await user.click(screen.getByLabelText("Start rename or move"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          sourcePrefix: "configs/",
          destinationPrefix: "archive/",
          remoteConflictPolicy: "cancel",
          items: [],
          prefixItems: [
            { sourcePrefix: "configs/", destinationPrefix: "archive/" },
            { sourcePrefix: "database/", destinationPrefix: "archive/" },
          ],
        }),
      ),
    );
  });

  it("opens the presign flow from a single-object context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.headObject).mockClear();

    fireEvent.contextMenu(screen.getByText("manifest.json"), { clientX: 140, clientY: 150 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Create Presigned URL" }));

    expect(await screen.findByRole("heading", { name: "Presigned GET" })).toBeInTheDocument();
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    await user.click(screen.getByLabelText("Generate presigned URL"));

    await waitFor(() =>
      expect(api.presign).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        expiresInSeconds: 3600,
        filename: undefined,
      }),
    );
  });

  it("opens the metadata rewrite flow from a single-object context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.headObject).mockClear();

    fireEvent.contextMenu(screen.getByText("manifest.json"), { clientX: 140, clientY: 150 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Edit Metadata" }));

    expect(await screen.findByRole("heading", { name: "Metadata Rewrite" })).toBeInTheDocument();
    expect(screen.getByText(/CopyObject and MetadataDirective=REPLACE/u)).toBeInTheDocument();
    expect(screen.getByLabelText("Content type")).toHaveValue("application/json");
    expect(screen.getByLabelText("User metadata")).toHaveValue("owner=ops");
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
  });

  it("opens object previews from a single-object context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.headObject).mockClear();

    fireEvent.contextMenu(screen.getByText("manifest.json"), { clientX: 140, clientY: 150 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Preview" }));

    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          requestId: expect.stringMatching(/^preview-/u),
        }),
      ),
    );
    expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument();
    expectPreviewOverlay();
  });

  it("shows previews in an overlay without opening the inspector from a single-object context menu", async () => {
    const { api } = await renderWithMockApi({
      appState: makeState({}, { inspectorOpen: false }),
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.setLayout).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    const inspectorPane = document.querySelector("aside.inspector");
    expect(inspectorPane).toHaveAttribute("aria-hidden", "true");

    fireEvent.contextMenu(screen.getByText("manifest.json"), { clientX: 140, clientY: 150 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Preview" }));

    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          requestId: expect.stringMatching(/^preview-/u),
        }),
      ),
    );
    expect(api.setLayout).not.toHaveBeenCalled();
    expect(inspectorPane).toHaveAttribute("aria-hidden", "true");
    expectPreviewOverlay();
  });

  it("opens tag edits from a single-object context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.headObject).mockClear();

    fireEvent.contextMenu(screen.getByText("manifest.json"), { clientX: 140, clientY: 150 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Edit Tags" }));

    expect(await screen.findByText(/Tags are written in place/u)).toBeInTheDocument();
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        true,
      ),
    );
    expect(screen.getByLabelText("Tags")).toHaveValue("env=prod\nteam=platform");

    await user.clear(screen.getByLabelText("Tags"));
    await user.type(screen.getByLabelText("Tags"), "env=dev");
    await user.click(screen.getByLabelText("Save Tags"));

    await waitFor(() =>
      expect(api.startTagEdit).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        tags: { env: "dev" },
      }),
    );
  });

  it("starts tag edits from an empty dialog when object details omit tags", async () => {
    const { api } = await renderWithMockApi({
      api: {
        headObject: vi.fn(async () => ({
          bucket: "example-backups",
          key: "manifest.json",
          escapedKey: "manifest.json",
          s3Uri: "s3://example-backups/manifest.json",
          size: 3481,
          contentType: "application/json",
          metadata: { owner: "ops" },
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.headObject).mockClear();

    await user.click(screen.getByLabelText("Edit tags"));

    expect(await screen.findByText(/Tags are written in place/u)).toBeInTheDocument();
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        true,
      ),
    );
    expect(screen.getByLabelText("Tags")).toHaveValue("");

    await user.type(screen.getByLabelText("Tags"), "team=platform");
    await user.click(screen.getByLabelText("Save Tags"));

    await waitFor(() =>
      expect(api.startTagEdit).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        tags: { team: "platform" },
      }),
    );
  });

  it("submits an empty tag set when clearing existing object tags", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Edit tags"));
    expect(await screen.findByText(/Tags are written in place/u)).toBeInTheDocument();
    expect(screen.getByLabelText("Tags")).toHaveValue("env=prod\nteam=platform");

    await user.clear(screen.getByLabelText("Tags"));
    await user.click(screen.getByLabelText("Save Tags"));

    await waitFor(() =>
      expect(api.startTagEdit).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        tags: {},
      }),
    );
  });

  it("surfaces tag edit start failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        startTagEdit: vi.fn(async () => {
          throw new Error("Tag queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await user.click(screen.getByLabelText("Edit tags"));
      expect(await screen.findByText(/Tags are written in place/u)).toBeInTheDocument();
      await user.clear(screen.getByLabelText("Tags"));
      await user.type(screen.getByLabelText("Tags"), "env=stage");
      await user.click(screen.getByLabelText("Save Tags"));

      await waitFor(() =>
        expect(api.startTagEdit).toHaveBeenCalledWith({
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          tags: { env: "stage" },
        }),
      );
      expect(
        await screen.findByText("Tag edit start failed: Tag queue unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Tags dialog" })).toBeInTheDocument();
      expect(screen.getByLabelText("Tags")).toHaveValue("env=stage");
      expect(screen.getByLabelText("Save Tags")).toBeEnabled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not open tag edits after active tab changes during detail preflight", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const detailsResult = deferred<Awaited<ReturnType<BuckyApi["headObject"]>>>();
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
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.startTagEdit).mockClear();
    vi.mocked(api.headObject).mockImplementationOnce(() => detailsResult.promise);

    await user.click(screen.getByLabelText("Edit tags"));
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        true,
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      detailsResult.resolve(makeManifestDetails());
      await detailsResult.promise;
    });

    expect(
      await screen.findByText("Tag edit selection changed. Select the object again to edit tags."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Tags dialog" })).toBeNull();
    expect(api.startTagEdit).not.toHaveBeenCalled();
  });

  it("does not start tag edits from stale dialogs after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const primaryTab = initialState.tabs[0]!;
    const secondTab: BrowseTabState = {
      ...primaryTab,
      id: "tab_second" as TabId,
      prefix: "archive/",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
    };
    const switchedSnapshot = makeSnapshot({
      ...initialState,
      activeTabId: secondTab.id,
      tabs: [primaryTab, secondTab],
    });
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

    await user.click(screen.getByLabelText("Edit tags"));
    const dialog = await screen.findByRole("dialog", { name: "Tags dialog" });
    await user.clear(within(dialog).getByLabelText("Tags"));
    await user.type(within(dialog).getByLabelText("Tags"), "env=stage");

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByLabelText("Save Tags"));

    expect(
      await screen.findByText("Tag edit selection changed. Select the object again to edit tags."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Tags dialog" })).toBeNull();
    expect(api.startTagEdit).not.toHaveBeenCalled();
  });

  it("does not surface tag edit start failures after active tab changes during start", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const tagStart = deferred<Awaited<ReturnType<BuckyApi["startTagEdit"]>>>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        startTagEdit: vi.fn(() => tagStart.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Edit tags"));
    const dialog = await screen.findByRole("dialog", { name: "Tags dialog" });
    await user.clear(within(dialog).getByLabelText("Tags"));
    await user.type(within(dialog).getByLabelText("Tags"), "env=stage");
    await user.click(within(dialog).getByLabelText("Save Tags"));

    await waitFor(() =>
      expect(api.startTagEdit).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        tags: { env: "stage" },
      }),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      tagStart.reject(new Error("Tag queue unavailable."));
      await tagStart.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText("Tag edit selection changed. Select the object again to edit tags."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Tag edit start failed: Tag queue unavailable.")).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Tags dialog" })).toBeNull();
  });

  it("confirms object deletes from the inspector", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Delete"));
    expect(await screen.findByText("Delete manifest.json?")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
  });

  it("opens the delete confirmation from the Delete key", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.startDelete).mockClear();

    await user.keyboard("{Delete}");

    const dialog = await screen.findByRole("dialog", { name: "Delete dialog" });
    expect(within(dialog).getByText("Delete manifest.json?")).toBeInTheDocument();
    expect(api.startDelete).not.toHaveBeenCalled();

    await user.click(within(dialog).getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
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
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Delete dialog" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Rename / Move dialog" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Rename File dialog" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
  });

  it("opens a focused single-file rename flow from F2", async () => {
    const row = makeObjectRow({
      key: "api/meta.json",
      prefix: "api/",
      type: "object",
      size: 42,
      contentType: "application/json",
    });
    const { api } = await renderWithMockApi({
      state: { prefix: "api/" },
      api: {
        listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows: [row],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    await user.click(within(objectList).getByRole("rowheader", { name: "meta.json" }));
    vi.mocked(api.startRename).mockClear();

    await user.keyboard("{F2}");

    const dialog = await screen.findByRole("dialog", { name: "Rename File dialog" });
    expect(within(dialog).getByRole("heading", { name: "Rename File" })).toBeInTheDocument();
    expect(within(dialog).getByText("api/meta.json")).toBeInTheDocument();
    expect(within(dialog).getByText("api/")).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Destination bucket")).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Destination prefix")).not.toBeInTheDocument();

    const nameInput = within(dialog).getByLabelText("New file name");
    expect(nameInput).toHaveFocus();
    expect(nameInput).toHaveValue("meta.json");
    expect(within(dialog).getByLabelText("Rename file")).toBeDisabled();

    await user.clear(nameInput);
    await user.type(nameInput, "schema.json");
    await user.click(within(dialog).getByLabelText("Rename file"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          operation: "move",
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          destinationPrefix: "api/",
          remoteConflictPolicy: "cancel",
          items: [
            expect.objectContaining({
              sourceKey: "api/meta.json",
              destinationKey: "api/schema.json",
              deleteOriginalAfterCopy: true,
            }),
          ],
        }),
      ),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["api/schema.json"],
          selectedRowIds: ["object:api/schema.json"],
        }),
      ),
    );
    expect(
      await within(objectList).findByRole("rowheader", { name: "schema.json" }),
    ).toBeInTheDocument();
    expect(
      within(objectList).queryByRole("rowheader", { name: "meta.json" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Rename queued; updated loaded row.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Rename File dialog" })).not.toBeInTheDocument();
  });

  it("warns before single-file renames with overwrite conflict policy", async () => {
    const row = makeObjectRow({
      key: "api/meta.json",
      prefix: "api/",
      type: "object",
      size: 42,
      contentType: "application/json",
    });
    const { api } = await renderWithMockApi({
      state: { prefix: "api/" },
      api: {
        listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows: [row],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    await user.click(within(objectList).getByRole("rowheader", { name: "meta.json" }));
    vi.mocked(api.startRename).mockClear();

    await user.keyboard("{F2}");
    const dialog = await screen.findByRole("dialog", { name: "Rename File dialog" });
    const nameInput = within(dialog).getByLabelText("New file name");
    await user.clear(nameInput);
    await user.type(nameInput, "schema.json");
    await user.selectOptions(within(dialog).getByLabelText("Remote conflict policy"), "overwrite");

    const warning = within(dialog)
      .getByText(/Overwrite policy may replace this object/u)
      .closest(".danger");
    expect(warning).toBeInstanceOf(HTMLElement);
    expect(within(warning as HTMLElement).getByText("api/schema.json")).toBeInTheDocument();

    await user.click(nameInput);
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          remoteConflictPolicy: "overwrite",
          items: [
            expect.objectContaining({
              sourceKey: "api/meta.json",
              destinationKey: "api/schema.json",
            }),
          ],
        }),
      ),
    );
  });

  it("does not optimistically replace a single-file rename when the destination is loaded", async () => {
    const sourceRow = makeObjectRow({
      key: "api/meta.json",
      prefix: "api/",
      type: "object",
      size: 42,
      contentType: "application/json",
    });
    const destinationRow = makeObjectRow({
      key: "api/schema.json",
      prefix: "api/",
      type: "object",
      size: 84,
      contentType: "application/json",
    });
    const { api } = await renderWithMockApi({
      state: { prefix: "api/" },
      api: {
        listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows: [sourceRow, destinationRow],
          isTruncated: false,
          loadedCount: 2,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    await user.click(within(objectList).getByRole("rowheader", { name: "meta.json" }));
    vi.mocked(api.startRename).mockClear();
    vi.mocked(api.updateTab).mockClear();

    await user.keyboard("{F2}");
    const dialog = await screen.findByRole("dialog", { name: "Rename File dialog" });
    const nameInput = within(dialog).getByLabelText("New file name");
    await user.clear(nameInput);
    await user.type(nameInput, "schema.json");
    await user.click(within(dialog).getByLabelText("Rename file"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          remoteConflictPolicy: "cancel",
          items: [
            expect.objectContaining({
              sourceKey: "api/meta.json",
              destinationKey: "api/schema.json",
            }),
          ],
        }),
      ),
    );
    expect(within(objectList).getByRole("rowheader", { name: "meta.json" })).toBeInTheDocument();
    expect(within(objectList).getByRole("rowheader", { name: "schema.json" })).toBeInTheDocument();
    expect(screen.getByText("Rename queued; destination already loaded.")).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Rename File dialog" })).not.toBeInTheDocument();
  });

  it("optimistically replaces a loaded destination for overwrite single-file renames", async () => {
    const sourceRow = makeObjectRow({
      key: "api/meta.json",
      prefix: "api/",
      type: "object",
      size: 42,
      contentType: "application/json",
    });
    const destinationRow = makeObjectRow({
      key: "api/schema.json",
      prefix: "api/",
      type: "object",
      size: 84,
      contentType: "application/json",
    });
    const { api } = await renderWithMockApi({
      state: { prefix: "api/" },
      api: {
        listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows: [sourceRow, destinationRow],
          isTruncated: false,
          loadedCount: 2,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    await user.click(within(objectList).getByRole("rowheader", { name: "meta.json" }));
    vi.mocked(api.startRename).mockClear();
    vi.mocked(api.updateTab).mockClear();

    await user.keyboard("{F2}");
    const dialog = await screen.findByRole("dialog", { name: "Rename File dialog" });
    const nameInput = within(dialog).getByLabelText("New file name");
    await user.clear(nameInput);
    await user.type(nameInput, "schema.json");
    await user.selectOptions(within(dialog).getByLabelText("Remote conflict policy"), "overwrite");
    await user.click(within(dialog).getByLabelText("Rename file"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          remoteConflictPolicy: "overwrite",
          items: [
            expect.objectContaining({
              sourceKey: "api/meta.json",
              destinationKey: "api/schema.json",
            }),
          ],
        }),
      ),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["api/schema.json"],
          selectedRowIds: ["object:api/schema.json"],
        }),
      ),
    );
    expect(within(objectList).getAllByRole("rowheader", { name: "schema.json" })).toHaveLength(1);
    expect(
      within(objectList).queryByRole("rowheader", { name: "meta.json" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Rename queued; updated loaded row.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Rename File dialog" })).not.toBeInTheDocument();
  });

  it("keeps renamed rows visible when single-file selection cleanup persistence fails", async () => {
    const row = makeObjectRow({
      key: "api/meta.json",
      prefix: "api/",
      type: "object",
      size: 42,
      contentType: "application/json",
    });
    const { api } = await renderWithMockApi({
      state: { prefix: "api/" },
      api: {
        listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows: [row],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    await user.click(within(objectList).getByRole("rowheader", { name: "meta.json" }));
    vi.mocked(api.startRename).mockClear();
    vi.mocked(api.updateTab).mockClear();

    await user.keyboard("{F2}");
    const dialog = await screen.findByRole("dialog", { name: "Rename File dialog" });
    const nameInput = within(dialog).getByLabelText("New file name");
    await user.clear(nameInput);
    await user.type(nameInput, "schema.json");
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    await user.click(within(dialog).getByLabelText("Rename file"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          items: [
            expect.objectContaining({
              sourceKey: "api/meta.json",
              destinationKey: "api/schema.json",
            }),
          ],
        }),
      ),
    );
    expect(
      await within(objectList).findByRole("rowheader", { name: "schema.json" }),
    ).toBeInTheDocument();
    expect(
      within(objectList).queryByRole("rowheader", { name: "meta.json" }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText(
        "Rename queued, but selection cleanup failed: State store unavailable.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Rename File dialog" })).not.toBeInTheDocument();
  });

  it("updates open inspector details after an optimistic single-file rename", async () => {
    const row = makeObjectRow({
      key: "api/meta.json",
      prefix: "api/",
      type: "object",
      size: 42,
      contentType: "application/json",
    });
    const { api } = await renderWithMockApi({
      state: { prefix: "api/" },
      api: {
        listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows: [row],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
        headObject: vi.fn(async (_connectionId, bucket, key) => ({
          bucket,
          key,
          escapedKey: key,
          s3Uri: `s3://${bucket}/${key}`,
          size: 42,
          lastModified: "2026-06-05T03:15:00.000Z",
          etag: "etag-meta",
          checksum: {},
          storageClass: "STANDARD",
          contentType: "application/json",
          contentDisposition: "",
          contentEncoding: "",
          cacheControl: "",
          metadata: {},
          detectedRegion: "us-east-1",
        })),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    await user.click(within(objectList).getByRole("rowheader", { name: "meta.json" }));
    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    expect(
      await inspectorView.findByText("s3://example-backups/api/meta.json"),
    ).toBeInTheDocument();
    vi.mocked(api.startRename).mockClear();

    await user.keyboard("{F2}");
    const dialog = await screen.findByRole("dialog", { name: "Rename File dialog" });
    const nameInput = within(dialog).getByLabelText("New file name");
    await user.clear(nameInput);
    await user.type(nameInput, "schema.json");
    await user.click(within(dialog).getByLabelText("Rename file"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          items: [
            expect.objectContaining({
              sourceKey: "api/meta.json",
              destinationKey: "api/schema.json",
            }),
          ],
        }),
      ),
    );
    expect(
      await inspectorView.findByText("s3://example-backups/api/schema.json"),
    ).toBeInTheDocument();
    expect(inspectorView.queryByText("s3://example-backups/api/meta.json")).not.toBeInTheDocument();
    expect(inspectorView.getAllByText("api/schema.json").length).toBeGreaterThan(1);
  });

  it("uses the visible file name when a single-file rename row is outside the current prefix", async () => {
    const row = makeObjectRow({
      key: "external/meta.json",
      prefix: "api/",
      type: "object",
      size: 42,
      contentType: "application/json",
    });
    const { api } = await renderWithMockApi({
      state: { prefix: "api/" },
      api: {
        listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows: [row],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    await user.click(within(objectList).getByRole("rowheader", { name: "meta.json" }));
    vi.mocked(api.startRename).mockClear();

    await user.keyboard("{F2}");
    const dialog = await screen.findByRole("dialog", { name: "Rename File dialog" });
    const nameInput = within(dialog).getByLabelText("New file name");

    expect(nameInput).toHaveValue("meta.json");

    await user.clear(nameInput);
    await user.type(nameInput, "renamed.json");
    await user.click(within(dialog).getByLabelText("Rename file"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          destinationPrefix: "api/",
          items: [
            expect.objectContaining({
              sourceKey: "external/meta.json",
              destinationKey: "api/renamed.json",
            }),
          ],
        }),
      ),
    );
  });

  it("opens the selected object preview from Space", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    await user.keyboard(" ");

    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          requestId: expect.stringMatching(/^preview-/u),
        }),
      ),
    );
    expectPreviewOverlay();
  });

  it("focuses preview find from Ctrl-F while the preview overlay is open", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard(" ");
    const dialog = expectPreviewOverlay();

    await user.keyboard("{Control>}f{/Control}");

    const findInput = within(dialog).getByRole("textbox", { name: "Find in preview" });
    expect(findInput).toHaveFocus();
    expect(screen.getByLabelText("Toolbar filter loaded rows")).not.toHaveFocus();

    await user.type(findInput, "ok");

    expect(within(dialog).getByText("1 match")).toBeInTheDocument();
    expect(dialog.querySelector(".preview-find-match")).toHaveTextContent("ok");

    await user.clear(findInput);
    await user.type(findInput, "missing?");

    expect(within(dialog).getByText("0 matches")).toBeInTheDocument();
    expect(dialog.querySelector(".preview-find-match")).toBeNull();
  });

  it("highlights preview find matches that span the whole text", async () => {
    await renderWithMockApi({
      api: {
        preview: vi.fn(async () => ({
          kind: "text" as const,
          title: "manifest.json",
          contentType: "application/json",
          bytesFetched: 2,
          text: "ok",
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard(" ");
    const dialog = expectPreviewOverlay("ok");
    await user.type(within(dialog).getByRole("textbox", { name: "Find in preview" }), "ok");

    expect(within(dialog).getByText("1 match")).toBeInTheDocument();
    expect(dialog.querySelector(".preview-text")).toHaveTextContent("ok");
    expect(dialog.querySelector(".preview-find-match")).toHaveTextContent("ok");
  });

  it("counts and highlights multiple preview find matches", async () => {
    await renderWithMockApi({
      api: {
        preview: vi.fn(async () => ({
          kind: "text" as const,
          title: "manifest.json",
          contentType: "application/json",
          bytesFetched: 18,
          text: "ok\nnot ok\nOK",
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard(" ");
    const dialog = expectPreviewOverlay("ok not ok OK");
    await user.type(within(dialog).getByRole("textbox", { name: "Find in preview" }), "ok");

    expect(within(dialog).getByText("3 matches")).toBeInTheDocument();
    expect(dialog.querySelectorAll(".preview-find-match")).toHaveLength(3);
  });

  it("scrolls the first preview search match into view", async () => {
    const originalScrollIntoView = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      "scrollIntoView",
    );
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });
    try {
      await renderWithMockApi();
      const user = userEvent.setup();
      await selectManifest(user);

      await user.keyboard(" ");
      const dialog = expectPreviewOverlay();
      const findInput = within(dialog).getByRole("textbox", { name: "Find in preview" });
      await user.type(findInput, "ok");

      await waitFor(() => expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" }));
    } finally {
      if (originalScrollIntoView) {
        Object.defineProperty(HTMLElement.prototype, "scrollIntoView", originalScrollIntoView);
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
      }
    }
  });

  it("closes the preview overlay with Escape without clearing selection", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard(" ");
    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: "Object preview" })).toBeInTheDocument(),
    );

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Object preview" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("rowheader", { name: "manifest.json" }).closest("tr")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("s3://example-backups/manifest.json")).toBeInTheDocument();
  });

  it("closes the preview overlay from the backdrop without clearing selection", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard(" ");
    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: "Object preview" })).toBeInTheDocument(),
    );
    const backdrop = document.querySelector(".preview-backdrop");
    expect(backdrop).toBeInstanceOf(HTMLElement);

    fireEvent.mouseDown(backdrop as HTMLElement);

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Object preview" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("rowheader", { name: "manifest.json" }).closest("tr")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("s3://example-backups/manifest.json")).toBeInTheDocument();
  });

  it("shows the selected object preview in an overlay without opening the inspector from Space", async () => {
    const { api } = await renderWithMockApi({
      appState: makeState({}, { inspectorOpen: false }),
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    await user.click(screen.getByText("manifest.json"));
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    vi.mocked(api.setLayout).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    const inspectorPane = document.querySelector("aside.inspector");
    expect(inspectorPane).toHaveAttribute("aria-hidden", "true");

    await user.keyboard(" ");

    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          requestId: expect.stringMatching(/^preview-/u),
        }),
      ),
    );
    expect(api.setLayout).not.toHaveBeenCalled();
    expect(inspectorPane).toHaveAttribute("aria-hidden", "true");
    expectPreviewOverlay();
  });

  it("exposes app dialogs as modal dialogs and closes them with Escape", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Delete"));

    const dialog = await screen.findByRole("dialog", { name: "Delete dialog" });
    expect(within(dialog).getByText("Delete manifest.json?")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Confirm delete")).toBeInTheDocument();

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete dialog" })).not.toBeInTheDocument(),
    );
  });

  it("closes app dialogs from backdrop clicks without closing on inside clicks", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Delete"));

    const dialog = await screen.findByRole("dialog", { name: "Delete dialog" });
    const backdrop = dialog.closest(".modal-backdrop");
    expect(backdrop).toBeInstanceOf(HTMLElement);

    fireEvent.mouseDown(dialog);
    expect(screen.getByRole("dialog", { name: "Delete dialog" })).toBeInTheDocument();

    fireEvent.mouseDown(backdrop as HTMLElement);

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete dialog" })).not.toBeInTheDocument(),
    );
  });

  it("shows delete-marker warnings for versioned single-object deletes", async () => {
    const { api } = await renderWithMockApi({
      api: { bucketVersioning: vi.fn(async () => "Enabled") },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Delete"));

    expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups");
    expect(await screen.findByText(/Delete creates a delete marker/u)).toBeInTheDocument();
    expect(screen.queryByLabelText("Typed delete confirmation")).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
  });

  it("confirms versioned multi-object deletes with a visible sample", async () => {
    const { api } = await renderWithMockApi({
      api: { bucketVersioning: vi.fn(async () => "Enabled") },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();

    await user.click(screen.getByLabelText("Delete"));

    expect(await screen.findByText(/Delete creates a delete marker/u)).toBeInTheDocument();
    const deleteDialog = screen.getByRole("heading", { name: "Delete" }).closest(".dialog-stack");
    expect(deleteDialog).toBeInstanceOf(HTMLElement);
    const deleteDialogView = within(deleteDialog as HTMLElement);
    expect(deleteDialogView.getByText("Delete 2 selected objects?")).toBeInTheDocument();
    expect(deleteDialogView.getByText("manifest.json")).toBeInTheDocument();
    expect(deleteDialogView.getByText("README.md")).toBeInTheDocument();
    expect(screen.queryByLabelText("Typed delete confirmation")).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json", "README.md"],
        prefixes: [],
      }),
    );
  });

  it("removes queued multi-object deletes from the loaded rows immediately", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();

    await user.click(screen.getByLabelText("Delete"));
    expect(await screen.findByText("Delete 2 selected objects?")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json", "README.md"],
        prefixes: [],
      }),
    );
    await waitFor(() =>
      expect(
        within(objectList).queryByRole("rowheader", { name: "manifest.json" }),
      ).not.toBeInTheDocument(),
    );
    expect(within(objectList).queryByRole("rowheader", { name: "README.md" })).toBeNull();
    expect(within(objectList).getByRole("rowheader", { name: "configs" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "2 selected" })).not.toBeInTheDocument();
    expect(screen.queryByText("s3://example-backups/manifest.json")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
  });

  it("keeps non-deleted selected rows after optimistic delete cleanup", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState({ loaded: true });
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
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    await selectManifest(user);
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByLabelText("Delete"));
    const dialog = await screen.findByRole("dialog", { name: "Delete dialog" });
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(
        makeSnapshot({
          ...initialState,
          tabs: [
            {
              ...initialState.tabs[0]!,
              loaded: true,
              selectedKeys: ["manifest.json", "README.md"],
              selectedRowIds: ["object:manifest.json", "object:README.md"],
            },
          ],
        }),
      );
    });
    expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();

    await user.click(within(dialog).getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
    await waitFor(() =>
      expect(
        within(objectList).queryByRole("rowheader", { name: "manifest.json" }),
      ).not.toBeInTheDocument(),
    );
    expect(within(objectList).getByRole("rowheader", { name: "README.md" })).toBeInTheDocument();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["README.md"],
          selectedRowIds: ["object:README.md"],
        }),
      ),
    );
    expect(await screen.findByRole("heading", { name: "README.md" })).toBeInTheDocument();
  });

  it("does not report optimistic delete row removal when refresh already removed the row", async () => {
    const refreshedRows = [
      makeObjectRow({ key: "README.md", prefix: "", type: "object", size: 1200 }),
    ];
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "",
        rows: [
          makeObjectRow({ key: "manifest.json", prefix: "", type: "object", size: 3481 }),
          ...refreshedRows,
        ],
        isTruncated: false,
        loadedCount: 2,
        statusMessage: "End of prefix.",
      })
      .mockResolvedValue({
        bucket: "example-backups",
        prefix: "",
        rows: refreshedRows,
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      });
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });

    await selectManifest(user);
    await user.click(screen.getByLabelText("Delete"));
    const dialog = await screen.findByRole("dialog", { name: "Delete dialog" });

    await emitNativeMenuCommand(api, "refresh");
    await waitFor(() =>
      expect(
        within(objectList).queryByRole("rowheader", { name: "manifest.json" }),
      ).not.toBeInTheDocument(),
    );
    expect(within(objectList).getByRole("rowheader", { name: "README.md" })).toBeInTheDocument();
    expect(within(dialog).getByText("Delete manifest.json?")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();

    await user.click(within(dialog).getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
    expect(screen.queryByText(/Delete queued; removed/u)).not.toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(within(objectList).getByRole("rowheader", { name: "README.md" })).toBeInTheDocument();
  });

  it("cleans restored legacy selected-key deletes without selected row ids", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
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
    const objectList = await screen.findByRole("grid", { name: "Object list" });

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(
        makeSnapshot({
          ...initialState,
          tabs: [
            {
              ...initialState.tabs[0]!,
              loaded: true,
              selectedKeys: ["manifest.json", "README.md"],
              selectedRowIds: undefined,
            },
          ],
        }),
      );
    });
    expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByLabelText("Delete"));
    expect(await screen.findByText("Delete 2 selected objects?")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json", "README.md"],
        prefixes: [],
      }),
    );
    await waitFor(() =>
      expect(
        within(objectList).queryByRole("rowheader", { name: "manifest.json" }),
      ).not.toBeInTheDocument(),
    );
    expect(within(objectList).queryByRole("rowheader", { name: "README.md" })).toBeNull();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
  });

  it("keeps optimistic delete rows removed when selection cleanup persistence fails", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();

    await user.click(screen.getByLabelText("Delete"));
    expect(await screen.findByText("Delete 2 selected objects?")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json", "README.md"],
        prefixes: [],
      }),
    );
    await waitFor(() =>
      expect(
        within(objectList).queryByRole("rowheader", { name: "manifest.json" }),
      ).not.toBeInTheDocument(),
    );
    expect(within(objectList).queryByRole("rowheader", { name: "README.md" })).toBeNull();
    expect(
      await screen.findByText(
        "Delete queued, but selection cleanup failed: State store unavailable.",
      ),
    ).toBeInTheDocument();
  });

  it("cancels in-flight previews for objects removed by optimistic delete cleanup", async () => {
    type Preview = Awaited<ReturnType<BuckyApi["preview"]>>;
    const previewResult = deferred<Preview>();
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn(() => previewResult.promise),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByRole("button", { name: "Preview object" }));
    await waitFor(() => expect(api.preview).toHaveBeenCalled());
    const requestId = vi.mocked(api.preview).mock.calls[0]?.[0].requestId;
    expect(await screen.findByRole("dialog", { name: "Object preview" })).toBeInTheDocument();

    await user.click(screen.getByLabelText("Delete"));
    expect(await screen.findByText("Delete manifest.json?")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
    expect(api.cancelPreviewRequest).toHaveBeenCalledWith(requestId);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Object preview" })).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole("button", { name: "Cancel preview" })).not.toBeInTheDocument();
    expect(screen.queryByText("s3://example-backups/manifest.json")).not.toBeInTheDocument();

    await act(async () => {
      previewResult.resolve({
        kind: "text",
        title: "manifest.json",
        bytesFetched: 20,
        text: "late deleted preview",
      });
      await previewResult.promise;
    });

    expect(screen.queryByText("late deleted preview")).not.toBeInTheDocument();
    const objectList = screen.getByRole("grid", { name: "Object list" });
    expect(within(objectList).queryByRole("rowheader", { name: "manifest.json" })).toBeNull();
  });

  it("clears completed previews for objects removed by optimistic delete cleanup", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByRole("button", { name: "Preview object" }));
    const previewDialog = await screen.findByRole("dialog", { name: "Object preview" });
    expect(within(previewDialog).getByText(/"ok": true/u)).toBeInTheDocument();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Delete Selection" }));
    const deleteDialog = await screen.findByRole("dialog", { name: "Delete dialog" });
    await user.click(within(deleteDialog).getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Object preview" })).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(/"ok": true/u)).not.toBeInTheDocument();
    expect(api.cancelPreviewRequest).not.toHaveBeenCalled();
    expect(screen.queryByText("s3://example-backups/manifest.json")).not.toBeInTheDocument();
    const objectList = screen.getByRole("grid", { name: "Object list" });
    expect(within(objectList).queryByRole("rowheader", { name: "manifest.json" })).toBeNull();
  });

  it("deletes selected folder-marker rows as object keys when an implied prefix shares the key", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({ key: "logs/", prefix: "", type: "prefix" }),
            makeObjectRow({ key: "logs/", prefix: "", type: "folder-marker", size: 0 }),
            makeObjectRow({ key: "report.txt", prefix: "", type: "object", size: 512 }),
          ],
          isTruncated: false,
          loadedCount: 3,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("report.txt");
    const objectList = screen.getByLabelText("Object list");

    const prefixRow = within(objectList).getByText("Prefix").closest("tr");
    const markerRow = within(objectList).getByText("Folder marker").closest("tr");
    expect(prefixRow).toBeInstanceOf(HTMLElement);
    expect(markerRow).toBeInstanceOf(HTMLElement);

    fireEvent.click(markerRow as HTMLElement);

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["logs/"],
          selectedRowIds: ["folder-marker:logs/"],
        }),
      ),
    );
    expect(prefixRow).toHaveAttribute("aria-selected", "false");
    expect(markerRow).toHaveAttribute("aria-selected", "true");

    await user.click(screen.getByLabelText("Delete"));

    expect(await screen.findByText("Delete logs/?")).toBeInTheDocument();
    expect(screen.queryByLabelText("Typed delete confirmation")).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["logs/"],
        prefixes: [],
      }),
    );
    await waitFor(() =>
      expect(within(objectList).queryByText("Folder marker")).not.toBeInTheDocument(),
    );
    expect(within(objectList).getByText("Prefix")).toBeInTheDocument();
  });

  it("clears descendant inspector details after optimistic prefix delete cleanup", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState({ loaded: true });
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        headObject: vi.fn(async (_connection, bucket, key) =>
          objectDetailsToInspector({
            bucket,
            key,
            size: 128,
            contentType: "application/json",
          }),
        ),
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({ key: "configs/", prefix: "", type: "prefix" }),
            makeObjectRow({
              key: "configs/app.json",
              prefix: "",
              type: "object",
              size: 128,
              contentType: "application/json",
            }),
            makeObjectRow({ key: "README.md", prefix: "", type: "object", size: 1200 }),
          ],
          isTruncated: false,
          loadedCount: 3,
          statusMessage: "End of prefix.",
        })),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });

    await user.click(within(objectList).getByRole("rowheader", { name: "app.json" }));
    expect(await screen.findByText("s3://example-backups/configs/app.json")).toBeInTheDocument();
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    vi.mocked(api.updateTab).mockClear();
    act(() => {
      pushSnapshot?.(
        makeSnapshot({
          ...initialState,
          tabs: [
            {
              ...initialState.tabs[0]!,
              loaded: true,
              selectedKeys: ["configs/"],
              selectedRowIds: ["prefix:configs/"],
            },
          ],
        }),
      );
    });
    await waitFor(() =>
      expect(
        within(objectList).getByRole("rowheader", { name: "configs" }).closest("tr"),
      ).toHaveAttribute("aria-selected", "true"),
    );

    await user.click(screen.getByLabelText("Delete"));
    await user.type(await screen.findByLabelText("Typed delete confirmation"), "configs/");
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: [],
        prefixes: ["configs/"],
      }),
    );
    await waitFor(() =>
      expect(within(objectList).queryByRole("rowheader", { name: "configs" })).toBeNull(),
    );
    expect(within(objectList).queryByRole("rowheader", { name: "app.json" })).toBeNull();
    expect(screen.queryByText("s3://example-backups/configs/app.json")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
  });

  it("moves selected folder-marker rows as object keys when an implied prefix shares the key", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({ key: "logs/", prefix: "", type: "prefix" }),
            makeObjectRow({ key: "logs/", prefix: "", type: "folder-marker", size: 0 }),
            makeObjectRow({ key: "report.txt", prefix: "", type: "object", size: 512 }),
          ],
          isTruncated: false,
          loadedCount: 3,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("report.txt");
    const objectList = screen.getByLabelText("Object list");
    const markerRow = within(objectList).getByText("Folder marker").closest("tr");
    expect(markerRow).toBeInstanceOf(HTMLElement);

    fireEvent.contextMenu(markerRow as HTMLElement, { clientX: 140, clientY: 150 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["logs/"],
          selectedRowIds: ["folder-marker:logs/"],
        }),
      ),
    );
    await user.click(within(menu).getByRole("menuitem", { name: "Rename or Move" }));

    expect(screen.queryByLabelText("Typed rename confirmation")).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");
    expect(screen.getByText("archive/logs/")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Start rename or move"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          destinationPrefix: "archive/",
          items: [
            expect.objectContaining({
              sourceKey: "logs/",
              destinationKey: "archive/logs/",
            }),
          ],
          prefixItems: [],
        }),
      ),
    );
  });

  it.each(["Enabled", "Suspended"])(
    "shows delete-marker warnings for %s bucket prefix deletes",
    async (versioningStatus) => {
      const { api } = await renderWithMockApi({
        api: { bucketVersioning: vi.fn(async () => versioningStatus) },
      });
      const user = userEvent.setup();

      await user.click(await screen.findByText("configs"));
      await user.click(screen.getByLabelText("Delete"));

      expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups");
      expect(await screen.findByText(/Delete creates a delete marker/u)).toBeInTheDocument();
      expect(screen.getByText(/the total is still being discovered/u)).toBeInTheDocument();
      expect(screen.getByLabelText("Confirm delete")).toBeDisabled();
      await user.type(screen.getByLabelText("Typed delete confirmation"), "wrong/");
      expect(screen.getByLabelText("Confirm delete")).toBeDisabled();
      await user.clear(screen.getByLabelText("Typed delete confirmation"));
      await user.type(screen.getByLabelText("Typed delete confirmation"), "configs/");
      expect(screen.getByLabelText("Confirm delete")).toBeEnabled();
      await user.click(screen.getByLabelText("Confirm delete"));

      await waitFor(() =>
        expect(api.startDelete).toHaveBeenCalledWith({
          connectionId,
          bucket: "example-backups",
          keys: [],
          prefixes: ["configs/"],
        }),
      );
    },
  );

  it("keeps recursive delete typed confirmation empty when versioning detection fails", async () => {
    const { api } = await renderWithMockApi({
      api: { bucketVersioning: vi.fn(async () => Promise.reject(new Error("Versioning denied"))) },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByText("configs"));
    await user.click(screen.getByLabelText("Delete"));

    expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups");
    expect(await screen.findByText(/Type the exact prefix before deleting/u)).toBeInTheDocument();
    expect(screen.queryByText(/Delete creates a delete marker/u)).not.toBeInTheDocument();
    const typedConfirmation = screen.getByLabelText("Typed delete confirmation");
    expect(typedConfirmation).toHaveValue("");
    expect(screen.getByLabelText("Confirm delete")).toBeDisabled();

    await user.type(typedConfirmation, "configs/");
    expect(screen.getByLabelText("Confirm delete")).toBeEnabled();
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: [],
        prefixes: ["configs/"],
      }),
    );
  });

  it("requires an empty typed bucket confirmation for multi-prefix deletes", async () => {
    const { api } = await renderWithMockApi({
      api: {
        bucketVersioning: vi.fn(async () => undefined),
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "prefix:configs/",
              type: "prefix" as const,
              key: "configs/",
              displayName: "configs",
            },
            {
              id: "prefix:database/",
              type: "prefix" as const,
              key: "database/",
              displayName: "database",
            },
            {
              id: "object:manifest.json",
              type: "object" as const,
              key: "manifest.json",
              displayName: "manifest.json",
              size: 3481,
            },
          ],
          isTruncated: false,
          loadedCount: 3,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("database");
    const objectList = screen.getByLabelText("Object list");
    fireEvent.click(within(objectList).getByText("configs"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );

    fireEvent.click(within(objectList).getByText("database"), { ctrlKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/", "database/"] }),
      ),
    );

    await user.click(screen.getByLabelText("Delete"));

    expect(await screen.findByText(/Type the bucket name before deleting/u)).toBeInTheDocument();
    const typedConfirmation = screen.getByLabelText("Typed delete confirmation");
    expect(typedConfirmation).toHaveValue("");
    expect(screen.getByLabelText("Confirm delete")).toBeDisabled();

    await user.type(typedConfirmation, "configs/");
    expect(screen.getByLabelText("Confirm delete")).toBeDisabled();
    await user.keyboard("{Enter}");
    expect(api.startDelete).not.toHaveBeenCalled();
    await user.clear(typedConfirmation);
    await user.type(typedConfirmation, "example-backups");
    expect(screen.getByLabelText("Confirm delete")).toBeEnabled();
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: [],
        prefixes: ["configs/", "database/"],
      }),
    );
  });

  it("inspects prefix selections and copies bucket, key, and S3 URI fields", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    await user.click(await screen.findByText("configs"));

    expect(await screen.findByRole("heading", { name: "configs/" })).toBeInTheDocument();
    expect(screen.getByText("s3://example-backups/configs/")).toBeInTheDocument();
    expect(screen.getByText("1 prefix")).toBeInTheDocument();
    expect(screen.getByText("0 objects")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Copy bucket name" }));
    expect(writeText).toHaveBeenLastCalledWith("example-backups");

    await user.click(screen.getByRole("button", { name: "Copy selected keys" }));
    expect(writeText).toHaveBeenLastCalledWith("configs/");

    await user.click(screen.getByRole("button", { name: "Copy selected S3 URIs" }));
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/configs/");
  });

  it("summarizes mixed batch selections and copies multi-line identity fields", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByText("manifest.json");
    vi.mocked(api.headObject).mockClear();

    await user.keyboard("{Control>}a{/Control}");

    expect(await screen.findByRole("heading", { name: "3 selected" })).toBeInTheDocument();
    expect(screen.getByText("2 objects")).toBeInTheDocument();
    expect(screen.getByText("1 prefix")).toBeInTheDocument();
    expect(screen.getByText("configs/")).toBeInTheDocument();
    expect(api.headObject).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Copy selected keys" }));
    expect(writeText).toHaveBeenLastCalledWith("configs/\nmanifest.json\nREADME.md");

    await user.click(screen.getByRole("button", { name: "Copy selected S3 URIs" }));
    expect(writeText).toHaveBeenLastCalledWith(
      "s3://example-backups/configs/\ns3://example-backups/manifest.json\ns3://example-backups/README.md",
    );
  });

  it("summarizes folder markers separately from object counts", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({ key: "configs/", prefix: "", type: "prefix" }),
            makeObjectRow({ key: "logs/", prefix: "", type: "folder-marker", size: 0 }),
            makeObjectRow({ key: "manifest.json", prefix: "", type: "object", size: 3481 }),
          ],
          isTruncated: false,
          loadedCount: 3,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await user.keyboard("{Control>}a{/Control}");

    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    expect(inspectorView.getByRole("heading", { name: "3 selected" })).toBeInTheDocument();
    expect(inspectorView.getByText("1 object")).toBeInTheDocument();
    expect(inspectorView.getByText("1 prefix")).toBeInTheDocument();
    expect(inspectorView.getByText("1 marker")).toBeInTheDocument();
    expect(inspectorView.getByText("logs/")).toBeInTheDocument();
    expect(inspectorView.getByText("Folder marker")).toBeInTheDocument();
  });

  it("generates presigned URLs from the inspector", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    vi.mocked(api.presign).mockResolvedValueOnce({
      url: "https://signed.example.test",
      expiresInSeconds: 120,
      warnings: [
        "This connection uses temporary credentials; the URL expires when the session token expires.",
      ],
    });
    await selectManifest(user);

    await user.click(screen.getByLabelText("Create presigned URL"));
    await user.clear(screen.getByLabelText("Expiration seconds"));
    await user.type(screen.getByLabelText("Expiration seconds"), "900");
    await user.type(screen.getByLabelText("Download filename"), "manifest.json");
    await user.click(screen.getByLabelText("Generate presigned URL"));

    await waitFor(() =>
      expect(api.presign).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        expiresInSeconds: 900,
        filename: "manifest.json",
      }),
    );
    expect(await screen.findByLabelText("Presigned URL")).toHaveValue(
      "https://signed.example.test",
    );
    expect(await screen.findByText("Effective expiry")).toBeInTheDocument();
    expect(screen.getByText("120 seconds")).toBeInTheDocument();
    expect(
      screen.getByText(
        "This connection uses temporary credentials; the URL expires when the session token expires.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByLabelText("Copy presigned URL"));

    expect(writeText).toHaveBeenCalledWith("https://signed.example.test");

    writeText.mockRejectedValueOnce(new Error("Clipboard locked."));
    await user.click(screen.getByLabelText("Copy presigned URL"));
    expect(
      await screen.findByText("Copy presigned URL failed: Clipboard locked."),
    ).toBeInTheDocument();
  });

  it("keeps presign closed when the detail refresh fails", async () => {
    const detailsError: NormalizedError = {
      category: "access-denied",
      title: "Permission denied",
      message: "The provider denied head object.",
      hint: "Check that the credentials allow s3:GetObject for the object key.",
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.headObject).mockRejectedValueOnce(detailsError);

    await user.click(screen.getByLabelText("Create presigned URL"));

    expect(await screen.findByText("The provider denied head object.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Presigned GET" })).not.toBeInTheDocument();
    expect(api.presign).not.toHaveBeenCalled();
  });

  it("does not open presign after active tab changes during detail preflight", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const detailsResult = deferred<Awaited<ReturnType<BuckyApi["headObject"]>>>();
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
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.presign).mockClear();
    vi.mocked(api.headObject).mockImplementationOnce(() => detailsResult.promise);

    await user.click(screen.getByLabelText("Create presigned URL"));
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      detailsResult.resolve(makeManifestDetails());
      await detailsResult.promise;
    });

    expect(
      await screen.findByText(
        "Presign selection changed. Select the object again to create a presigned URL.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Presigned GET dialog" })).toBeNull();
    expect(api.presign).not.toHaveBeenCalled();
  });

  it("surfaces presigned URL generation failures without closing the dialog", async () => {
    const presignError: NormalizedError = {
      category: "session-expired",
      title: "Session expired",
      message: "The session token is expired.",
      hint: "Refresh credentials and try again.",
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.presign).mockRejectedValueOnce(presignError);
    await selectManifest(user);

    await user.click(screen.getByLabelText("Create presigned URL"));
    await user.clear(screen.getByLabelText("Expiration seconds"));
    await user.type(screen.getByLabelText("Expiration seconds"), "0");
    await user.click(screen.getByLabelText("Generate presigned URL"));

    await waitFor(() =>
      expect(api.presign).toHaveBeenCalledWith(
        expect.objectContaining({
          expiresInSeconds: 1,
        }),
      ),
    );
    expect(await screen.findByText("The session token is expired.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Presigned GET" })).toBeInTheDocument();
    expect(screen.getByLabelText("Expiration seconds")).toHaveValue(1);
    expect(screen.queryByLabelText("Presigned URL")).not.toBeInTheDocument();
  });

  it("surfaces generic presigned URL generation failures without leaking raw errors", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.presign).mockRejectedValueOnce("signer closed unexpectedly");
    await selectManifest(user);

    await user.click(screen.getByLabelText("Create presigned URL"));
    await user.click(screen.getByLabelText("Generate presigned URL"));

    expect(await screen.findByText("Presigned URL generation failed.")).toBeInTheDocument();
    expect(screen.queryByText("signer closed unexpectedly")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Presigned GET" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Presigned URL")).not.toBeInTheDocument();
  });

  it("surfaces Error presigned URL generation failures without closing the dialog", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.presign).mockRejectedValueOnce(new Error("Signing key unavailable."));
    await selectManifest(user);

    await user.click(screen.getByLabelText("Create presigned URL"));
    await user.click(screen.getByLabelText("Generate presigned URL"));

    expect(await screen.findByText("Signing key unavailable.")).toBeInTheDocument();
    expect(screen.queryByText("Presigned URL generation failed.")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Presigned GET" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Presigned URL")).not.toBeInTheDocument();
  });

  it("does not generate presigned URLs from stale dialogs after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const primaryTab = initialState.tabs[0]!;
    const secondTab: BrowseTabState = {
      ...primaryTab,
      id: "tab_second" as TabId,
      prefix: "archive/",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
    };
    const switchedSnapshot = makeSnapshot({
      ...initialState,
      activeTabId: secondTab.id,
      tabs: [primaryTab, secondTab],
    });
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

    await user.click(screen.getByLabelText("Create presigned URL"));
    const dialog = await screen.findByRole("dialog", { name: "Presigned GET dialog" });
    await user.clear(within(dialog).getByLabelText("Expiration seconds"));
    await user.type(within(dialog).getByLabelText("Expiration seconds"), "900");

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByLabelText("Generate presigned URL"));

    expect(
      await screen.findByText(
        "Presign selection changed. Select the object again to create a presigned URL.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Presigned GET dialog" })).toBeNull();
    expect(api.presign).not.toHaveBeenCalled();
  });

  it("does not apply presigned URL results after active tab changes during generation", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const presignResult = deferred<Awaited<ReturnType<BuckyApi["presign"]>>>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        presign: vi.fn(() => presignResult.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Create presigned URL"));
    const dialog = await screen.findByRole("dialog", { name: "Presigned GET dialog" });
    await user.click(within(dialog).getByLabelText("Generate presigned URL"));

    await waitFor(() => expect(api.presign).toHaveBeenCalled());
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      presignResult.resolve({
        url: "https://signed.example.test",
        expiresInSeconds: 120,
        warnings: [],
      });
      await presignResult.promise;
    });

    expect(
      await screen.findByText(
        "Presign selection changed. Select the object again to create a presigned URL.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Presigned GET dialog" })).toBeNull();
    expect(screen.queryByLabelText("Presigned URL")).not.toBeInTheDocument();
  });

  it("bounds presigned URL expiration before submitting to IPC", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Create presigned URL"));
    const expirationInput = await screen.findByLabelText("Expiration seconds");
    expect(expirationInput).toHaveAttribute("min", "1");
    expect(expirationInput).toHaveAttribute("max", String(MAX_SIGV4_PRESIGN_SECONDS));
    await user.clear(expirationInput);
    await user.type(expirationInput, String(MAX_SIGV4_PRESIGN_SECONDS + 120));
    await user.click(screen.getByLabelText("Generate presigned URL"));

    await waitFor(() =>
      expect(api.presign).toHaveBeenCalledWith(
        expect.objectContaining({
          expiresInSeconds: MAX_SIGV4_PRESIGN_SECONDS,
        }),
      ),
    );
  });

  it("defaults empty presigned URL expiration before submitting to IPC", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Create presigned URL"));
    const expirationInput = await screen.findByLabelText("Expiration seconds");
    await user.clear(expirationInput);
    await user.click(screen.getByLabelText("Generate presigned URL"));

    await waitFor(() =>
      expect(api.presign).toHaveBeenCalledWith(
        expect.objectContaining({
          expiresInSeconds: DEFAULT_PRESIGN_SECONDS,
        }),
      ),
    );
    expect(expirationInput).toHaveValue(DEFAULT_PRESIGN_SECONDS);
  });

  it("submits new connections through the connection dialog", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "New connection" }));
    expect(await screen.findByRole("heading", { name: "New Connection" })).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Display name"));
    await user.type(screen.getByLabelText("Display name"), "Local MinIO");
    await user.clear(screen.getByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "HTTP://127.0.0.1:9000");
    await user.clear(screen.getByLabelText("Region"));
    await user.type(screen.getByLabelText("Region"), "us-east-1");
    await user.type(screen.getByLabelText("Access key ID"), "minioadmin");
    await user.type(screen.getByLabelText("Secret access key"), "minioadmin");

    expect(
      await screen.findByText("Credentials will be sent over unencrypted HTTP."),
    ).toBeInTheDocument();
    await user.click(screen.getByLabelText("Save connection"));
    expect(api.createConnection).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText("Accept HTTP credential warning"));
    await user.click(screen.getByLabelText("Save connection"));

    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          displayName: "Local MinIO",
          endpoint: "HTTP://127.0.0.1:9000",
          region: "us-east-1",
          acceptedHttpWarning: true,
          secret: {
            accessKeyId: "minioadmin",
            secretAccessKey: "minioadmin",
            sessionToken: undefined,
          },
        }),
      ),
    );
    expect(await screen.findByLabelText("Select connection AWS")).toBeInTheDocument();
    const createdConnection = await screen.findByLabelText("Select connection Local MinIO");
    expect(createdConnection).toBeInTheDocument();
    expect(screen.getByText("2 connections")).toBeInTheDocument();
    expect(within(createdConnection).getByText("mini...dmin · unverified")).toBeInTheDocument();
  });

  it("does not restore stale active tabs after connection save snapshots", async () => {
    const initialState = makeState();
    const staleSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const baseConnection = staleSnapshot.config.connections[0]!;
    staleSnapshot.config.connections = [
      ...staleSnapshot.config.connections,
      {
        ...baseConnection,
        id: "conn_local" as ConnectionId,
        displayName: "Local Lab",
        provider: "minio",
        endpoint: "https://minio.local.test",
        region: "us-east-1",
        addressing: "path",
        maskedAccessKeyId: "MINI...TEST",
        pinnedBuckets: [],
        status: "unverified",
      },
    ];
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        createConnection: vi.fn(async () => staleSnapshot),
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "New connection" }));
    await user.selectOptions(screen.getByLabelText("Provider"), "minio");
    await user.clear(screen.getByLabelText("Display name"));
    await user.type(screen.getByLabelText("Display name"), "Local Lab");
    await user.clear(screen.getByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "https://minio.local.test");
    await user.type(screen.getByLabelText("Access key ID"), "MINI_ACCESS");
    await user.type(screen.getByLabelText("Secret access key"), "mini-secret");
    await user.click(screen.getByLabelText("Save connection"));

    await waitFor(() => expect(api.createConnection).toHaveBeenCalledOnce());
    expect(await screen.findByLabelText("Select connection Local Lab")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });

  it("surfaces new connection save failures without closing the form", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        createConnection: vi.fn(async () => {
          throw new Error("Keyring is locked.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByRole("button", { name: "New connection" }));
      await user.clear(screen.getByLabelText("Display name"));
      await user.type(screen.getByLabelText("Display name"), "Locked account");
      await user.clear(screen.getByLabelText("Endpoint URL"));
      await user.type(screen.getByLabelText("Endpoint URL"), "https://objects.example.test");
      await user.clear(screen.getByLabelText("Region"));
      await user.type(screen.getByLabelText("Region"), "us-east-1");
      await user.type(screen.getByLabelText("Access key ID"), "LOCKED_ACCESS");
      await user.type(screen.getByLabelText("Secret access key"), "locked-secret");

      await user.click(screen.getByLabelText("Save connection"));

      await waitFor(() => expect(api.createConnection).toHaveBeenCalledOnce());
      expect(
        await screen.findByText("Connection save failed: Keyring is locked."),
      ).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "New Connection" })).toBeInTheDocument();
      expect(screen.getByLabelText("Display name")).toHaveValue("Locked account");
      expect(screen.queryByLabelText("Select connection Locked account")).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("warns inline when skip TLS verification is enabled", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "New connection" }));
    await user.clear(screen.getByLabelText("Display name"));
    await user.type(screen.getByLabelText("Display name"), "Internal endpoint");
    await user.clear(screen.getByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "https://objects.internal.test");
    await user.clear(screen.getByLabelText("Region"));
    await user.type(screen.getByLabelText("Region"), "us-east-1");
    await user.type(screen.getByLabelText("Access key ID"), "access-key");
    await user.type(screen.getByLabelText("Secret access key"), "secret-key");

    expect(
      screen.queryByText(
        "TLS certificate verification is disabled. Prefer a custom CA bundle whenever possible.",
      ),
    ).not.toBeInTheDocument();

    await user.click(screen.getByLabelText("Skip TLS verification"));

    expect(
      await screen.findByText(
        "TLS certificate verification is disabled. Prefer a custom CA bundle whenever possible.",
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByLabelText("Save connection"));

    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          endpoint: "https://objects.internal.test",
          skipTlsVerify: true,
        }),
      ),
    );
  });

  it("saves custom CA bundle paths while leaving skip TLS verification off", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "New connection" }));
    await user.selectOptions(screen.getByLabelText("Provider"), "minio");
    await user.clear(screen.getByLabelText("Display name"));
    await user.type(screen.getByLabelText("Display name"), "MinIO Lab");
    await user.clear(screen.getByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "https://minio.internal.test");
    await user.type(screen.getByLabelText("Access key ID"), "MINIO_ACCESS");
    await user.type(screen.getByLabelText("Secret access key"), "MINIO_SECRET");
    await user.type(screen.getByLabelText("Custom CA bundle path"), "/etc/ssl/minio-ca.pem");
    await user.type(screen.getByLabelText("Pinned buckets"), "backups\nmedia");

    expect(screen.getByLabelText("Skip TLS verification")).not.toBeChecked();
    await user.click(screen.getByLabelText("Save connection"));

    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          displayName: "MinIO Lab",
          provider: "minio",
          endpoint: "https://minio.internal.test",
          region: "us-east-1",
          addressing: "path",
          customCaBundlePath: "/etc/ssl/minio-ca.pem",
          skipTlsVerify: false,
          pinnedBuckets: ["backups", "media"],
          secret: expect.objectContaining({
            accessKeyId: "MINIO_ACCESS",
            secretAccessKey: "MINIO_SECRET",
          }),
        }),
      ),
    );
  });

  it("renders only active-risk warnings on the shell", async () => {
    const connection = makeSnapshot(makeState()).config.connections[0]!;
    const user = userEvent.setup();

    await renderWithMockApi({
      capabilities: {
        warnings: [
          "Desktop integration fallback active.",
          "Secret Service keyring is unavailable; new secrets use disclosed plaintext fallback.",
          "AWS CLI import files are unreadable or absent.",
          "rclone import file is unreadable or absent.",
        ],
      },
      config: {
        connections: [
          {
            ...connection,
            endpoint: "http://127.0.0.1:9000",
            acceptedHttpWarning: false,
            skipTlsVerify: true,
            secretStorage: "plaintext",
          },
        ],
      },
    });

    expect(await screen.findByText("Desktop integration fallback active.")).toBeInTheDocument();
    expect(
      screen.queryByText(
        "Secret Service keyring is unavailable; new secrets use disclosed plaintext fallback.",
      ),
    ).toBeNull();
    expect(screen.queryByText("AWS CLI import files are unreadable or absent.")).toBeNull();
    expect(screen.queryByText("rclone import file is unreadable or absent.")).toBeNull();
    expect(
      screen.getByText("TLS verification is disabled for this connection."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("This endpoint sends credentials over unencrypted HTTP."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("This connection stores its secret unencrypted in the local config file."),
    ).toBeNull();

    await user.click(
      screen.getByRole("button", {
        name: "Dismiss warning: TLS verification is disabled for this connection.",
      }),
    );

    expect(
      screen.queryByText("TLS verification is disabled for this connection."),
    ).not.toBeInTheDocument();
  });

  it("does not warn for HTTP metadata-only connections without stored credential material", async () => {
    const connection = makeSnapshot(makeState()).config.connections[0]!;
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            ...connection,
            endpoint: "http://127.0.0.1:9000",
            acceptedHttpWarning: false,
            maskedAccessKeyId: "",
            secretStorage: "keyring",
          },
        ],
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    expect(
      screen.queryByText("This endpoint sends credentials over unencrypted HTTP."),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit active connection" }));

    expect(
      screen.queryByText("Credentials will be sent over unencrypted HTTP."),
    ).not.toBeInTheDocument();

    await user.click(screen.getByLabelText("Save connection"));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          endpoint: "http://127.0.0.1:9000",
          acceptedHttpWarning: false,
        }),
      ),
    );
  });

  it("labels runtime capability badges with their meaning", async () => {
    await renderWithMockApi({
      capabilities: {
        desktopIntegration: "portal",
        keyringAvailable: false,
      },
    });

    await screen.findByText("portal");
    const sidebar = document.querySelector(".sidebar");
    expect(sidebar).toBeInstanceOf(HTMLElement);
    const capabilities = within(sidebar as HTMLElement).getByLabelText("Runtime capabilities");
    expect(within(capabilities).getByText("portal")).toHaveAttribute(
      "title",
      "Desktop integration: portal",
    );
    expect(within(capabilities).getByText("plaintext fallback")).toHaveAttribute(
      "title",
      "Secret storage: plaintext fallback",
    );
  });

  it("submits temporary credential expiration for presign clamping", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "New connection" }));
    await user.clear(screen.getByLabelText("Display name"));
    await user.type(screen.getByLabelText("Display name"), "Temporary credentials");
    await user.clear(screen.getByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "https://objects.example.test");
    await user.clear(screen.getByLabelText("Region"));
    await user.type(screen.getByLabelText("Region"), "us-east-1");
    await user.type(screen.getByLabelText("Access key ID"), "AKIA_TEMP");
    await user.type(screen.getByLabelText("Secret access key"), "secret-temp");
    await user.type(screen.getByLabelText("Session token"), "session-token");
    await user.type(screen.getByLabelText("Session expires at"), "2026-06-06T12:30:00.000Z");

    await user.click(screen.getByLabelText("Save connection"));

    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          displayName: "Temporary credentials",
          endpoint: "https://objects.example.test",
          secret: expect.objectContaining({
            accessKeyId: "AKIA_TEMP",
            secretAccessKey: "secret-temp",
            sessionToken: "session-token",
            sessionExpiresAt: "2026-06-06T12:30:00.000Z",
          }),
        }),
      ),
    );
  });

  it("tests an existing connection from the connection editor", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
    expect(await screen.findByRole("heading", { name: "Connection" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    await waitFor(() => expect(api.testConnection).toHaveBeenCalledWith(connectionId));
    expect(await screen.findByText("Verified")).toBeInTheDocument();
    expect(
      await screen.findByText("Connected. 1 bucket(s) visible or pinned."),
    ).toBeInTheDocument();
    await waitFor(() => expect(api.snapshot).toHaveBeenCalled());
    await waitFor(() => expect(api.listBuckets).toHaveBeenLastCalledWith(connectionId));
  });

  it("removes the active connection from the editor and switches to the remaining connection", async () => {
    const backupConnectionId = "conn_archive" as ConnectionId;
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const connections: RendererSnapshot["config"]["connections"] = [
      baseConnection,
      {
        ...baseConnection,
        id: backupConnectionId,
        displayName: "Archive Account",
        provider: "backblaze-b2",
        endpoint: "https://s3.us-west-004.backblazeb2.com",
        region: "us-west-004",
        maskedAccessKeyId: "B2...TEST",
      },
    ];
    const listBuckets = vi.fn(async (id: ConnectionId) =>
      id === backupConnectionId
        ? [{ name: "archive", status: "verified" as const, manuallyPinned: false }]
        : [{ name: "example-backups", status: "verified" as const, manuallyPinned: false }],
    );
    const { api } = await renderWithMockApi({
      config: { connections },
      api: { listBuckets },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    listBuckets.mockClear();

    await user.click(screen.getByRole("button", { name: "Edit active connection" }));
    await user.click(screen.getByRole("button", { name: "Remove connection" }));

    const dialog = await screen.findByRole("dialog", { name: "Remove Connection dialog" });
    expect(within(dialog).getByText(/Remove AWS/u)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Confirm remove connection" }));

    await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId: backupConnectionId,
          bucket: undefined,
          prefix: "",
          filterText: "",
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    expect(screen.queryByLabelText("Select connection AWS")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Select connection Archive Account")).toBeInTheDocument();
    expect(await screen.findByLabelText("Open bucket archive")).toBeInTheDocument();
    expect(listBuckets).toHaveBeenCalledWith(backupConnectionId);
  });

  it("does not switch tabs when a stale dialog removes an inactive connection", async () => {
    const backupConnectionId = "conn_archive" as ConnectionId;
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const archiveConnection: RendererSnapshot["config"]["connections"][number] = {
      ...baseConnection,
      id: backupConnectionId,
      displayName: "Archive Account",
      provider: "backblaze-b2",
      endpoint: "https://s3.us-west-004.backblazeb2.com",
      region: "us-west-004",
      maskedAccessKeyId: "B2...TEST",
    };
    const connections: RendererSnapshot["config"]["connections"] = [
      baseConnection,
      archiveConnection,
    ];
    const archiveState = makeState({
      connectionId: backupConnectionId,
      bucket: "archive",
      prefix: "archive/",
      loaded: false,
    });
    const activeArchiveSnapshot = makeSnapshot(archiveState);
    activeArchiveSnapshot.config.connections = connections;
    const afterRemovalSnapshot = makeSnapshot(makeState());
    afterRemovalSnapshot.config.connections = [archiveConnection];
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const { api } = await renderWithMockApi({
      config: { connections },
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
        removeConnection: vi.fn(async () => afterRemovalSnapshot),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(screen.getByRole("button", { name: "Edit active connection" }));
    await user.click(screen.getByRole("button", { name: "Remove connection" }));
    const dialog = await screen.findByRole("dialog", { name: "Remove Connection dialog" });

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(activeArchiveSnapshot);
    });
    vi.mocked(api.updateTab).mockClear();

    await user.click(within(dialog).getByRole("button", { name: "Confirm remove connection" }));

    await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Remove Connection dialog" })).toBeNull();
    expect(screen.queryByLabelText("Select connection AWS")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Select connection Archive Account")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("cancels connection removal from the confirmation dialog", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
    await user.click(screen.getByRole("button", { name: "Remove connection" }));

    const dialog = await screen.findByRole("dialog", { name: "Remove Connection dialog" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel remove connection" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Remove Connection dialog" }),
      ).not.toBeInTheDocument(),
    );
    expect(api.removeConnection).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Select connection AWS")).toBeInTheDocument();
  });

  it("surfaces connection removal failures without closing the confirmation", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        removeConnection: vi.fn(async () => {
          throw new Error("Secret deletion failed.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
      await user.click(screen.getByRole("button", { name: "Remove connection" }));
      await user.click(
        screen.getByRole("button", {
          name: "Confirm remove connection",
        }),
      );

      await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
      expect(
        await screen.findByText("Connection removal failed: Secret deletion failed."),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Remove Connection dialog" })).toBeInTheDocument();
      expect(screen.getByLabelText("Select connection AWS")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("clears the active shell when removing the last connection", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByRole("button", { name: "Edit active connection" }));
    await user.click(screen.getByRole("button", { name: "Remove connection" }));
    await user.click(screen.getByRole("button", { name: "Confirm remove connection" }));

    await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId: undefined,
          bucket: undefined,
          prefix: "",
          filterText: "",
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    expect(screen.queryByLabelText("Select connection AWS")).not.toBeInTheDocument();
    expect(screen.getByText("0 connections")).toBeInTheDocument();
    expect(await screen.findAllByText("Choose a connection.")).not.toHaveLength(0);
    expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
  });

  it("clears stale rows when last-connection cleanup persistence fails", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByRole("button", { name: "Edit active connection" }));
      await user.click(screen.getByRole("button", { name: "Remove connection" }));
      await user.click(screen.getByRole("button", { name: "Confirm remove connection" }));

      await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
      await waitFor(() =>
        expect(
          screen.getAllByText("Connection removal cleanup failed: State store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(screen.queryByLabelText("Select connection AWS")).not.toBeInTheDocument();
      expect(screen.getByText("0 connections")).toBeInTheDocument();
      expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
      expect(screen.queryByRole("dialog", { name: "Remove Connection dialog" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Retry refresh" })).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not clear a newer active tab when last-connection cleanup fails late", async () => {
    type UpdateTabResult = Awaited<ReturnType<BuckyApi["updateTab"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const cleanupUpdate = deferred<UpdateTabResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    switchedSnapshot.config.connections = [];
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
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => cleanupUpdate.promise);

    await user.click(screen.getByRole("button", { name: "Edit active connection" }));
    await user.click(screen.getByRole("button", { name: "Remove connection" }));
    await user.click(screen.getByRole("button", { name: "Confirm remove connection" }));

    await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
    await waitFor(() => expect(api.updateTab).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      cleanupUpdate.reject(new Error("State store unavailable."));
      await cleanupUpdate.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText("Tab context changed. Repeat the tab action to continue."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Connection removal cleanup failed: State store unavailable."),
    ).not.toBeInTheDocument();
    expect(screen.getByText("0 connections")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(screen.queryByText("manifest.json")).toBeInTheDocument();
  });

  it("does not clear rows when last-connection cleanup resolves for a stale tab", async () => {
    const initialState = makeState();
    const staleState = makeActiveTabSwitchSnapshot(initialState).state;
    const { api } = await renderWithMockApi({ appState: initialState });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockResolvedValueOnce(staleState);

    await user.click(screen.getByRole("button", { name: "Edit active connection" }));
    await user.click(screen.getByRole("button", { name: "Remove connection" }));
    await user.click(screen.getByRole("button", { name: "Confirm remove connection" }));

    await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId: undefined,
          bucket: undefined,
          prefix: "",
          loaded: false,
        }),
      ),
    );
    expect(
      await screen.findByText("View state changed. Repeat the action to continue."),
    ).toBeInTheDocument();
    expect(screen.getByText("0 connections")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Remove Connection dialog" })).toBeNull();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    expect(screen.queryByText("manifest.json")).toBeInTheDocument();
  });

  it("surfaces snapshot refresh failures after successful connection tests", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const snapshot = makeSnapshot(makeState());
    const snapshotRequest = vi
      .fn()
      .mockResolvedValueOnce(snapshot)
      .mockRejectedValueOnce(new Error("Snapshot refresh failed."));
    const testConnection = vi.fn(async () => ({
      ok: true,
      checkedAt: "2026-06-06T00:00:00.000Z",
      message: "Connected.",
    }));
    process.on("unhandledRejection", onUnhandled);
    try {
      const { api } = await renderWithMockApi({
        api: {
          snapshot: snapshotRequest,
          testConnection,
        },
      });
      const user = userEvent.setup();

      await screen.findByText("manifest.json");
      vi.mocked(api.listBuckets).mockClear();
      await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
      await user.click(screen.getByRole("button", { name: "Test connection" }));

      await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
      expect(await screen.findByText("Verified")).toBeInTheDocument();
      expect(screen.getByText("Connected.")).toBeInTheDocument();
      expect(
        screen.getByText("Connection snapshot refresh failed: Snapshot refresh failed."),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Test connection" })).toBeEnabled();
      const connectionRow = screen.getByRole("button", { name: "Select connection AWS" });
      expect(within(connectionRow).queryByText("AKIA...TEST · loading")).not.toBeInTheDocument();
      expect(api.listBuckets).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not refresh tested-connection buckets after validation switches to another active tab", async () => {
    const backupConnectionId = "conn_archive" as ConnectionId;
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const archiveConnection: RendererSnapshot["config"]["connections"][number] = {
      ...baseConnection,
      id: backupConnectionId,
      displayName: "Archive Account",
      provider: "backblaze-b2",
      endpoint: "https://s3.us-west-004.backblazeb2.com",
      region: "us-west-004",
      maskedAccessKeyId: "B2...TEST",
    };
    const connections: RendererSnapshot["config"]["connections"] = [
      baseConnection,
      archiveConnection,
    ];
    const initialSnapshot = makeSnapshot(makeState());
    initialSnapshot.config.connections = connections;
    const archiveSnapshot = makeSnapshot(
      makeState({
        connectionId: backupConnectionId,
        bucket: "archive",
        prefix: "archive/",
        loaded: false,
      }),
    );
    archiveSnapshot.config.connections = connections;
    const snapshotRequest = vi
      .fn()
      .mockResolvedValueOnce(initialSnapshot)
      .mockResolvedValueOnce(archiveSnapshot);
    const testConnection = vi.fn(async () => ({
      ok: true,
      checkedAt: "2026-06-06T00:00:00.000Z",
      message: "Connected.",
    }));
    const listBuckets = vi.fn(async (id: ConnectionId) =>
      id === backupConnectionId
        ? [{ name: "archive", status: "verified" as const, manuallyPinned: false }]
        : [{ name: "example-backups", status: "verified" as const, manuallyPinned: false }],
    );
    const { api } = await renderWithMockApi({
      api: {
        snapshot: snapshotRequest,
        testConnection,
        listBuckets,
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.listBuckets).mockClear();
    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
    expect(await screen.findByText("Verified")).toBeInTheDocument();
    expect(screen.getByText("Connected.")).toBeInTheDocument();
    await nextTick();
    expect(api.listBuckets).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Select connection Archive Account")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });

  it("does not refresh tested-connection buckets after live active tab changes during validation", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const snapshotRefresh = deferred<RendererSnapshot>();
    const initialState = makeState();
    const initialSnapshot = makeSnapshot(initialState);
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const snapshotRequest = vi
      .fn()
      .mockResolvedValueOnce(initialSnapshot)
      .mockImplementationOnce(() => snapshotRefresh.promise);
    const testConnection = vi.fn(async () => ({
      ok: true,
      checkedAt: "2026-06-06T00:00:00.000Z",
      message: "Connected.",
    }));
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        snapshot: snapshotRequest,
        testConnection,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.listBuckets).mockClear();
    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
    await waitFor(() => expect(snapshotRequest).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      snapshotRefresh.resolve(initialSnapshot);
      await snapshotRefresh.promise;
    });

    expect(await screen.findByText("Verified")).toBeInTheDocument();
    expect(screen.getByText("Connected.")).toBeInTheDocument();
    await nextTick();
    expect(api.listBuckets).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("shows the active connection row as loading while validation is running", async () => {
    type Validation = Awaited<ReturnType<BuckyApi["testConnection"]>>;
    const validation = deferred<Validation>();
    const testConnection = vi.fn(async () => validation.promise);
    await renderWithMockApi({ api: { testConnection } });
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
    const connectionRow = screen.getByRole("button", { name: "Select connection AWS" });
    expect(within(connectionRow).getByText("AKIA...TEST · loading")).toBeInTheDocument();

    validation.resolve({
      ok: true,
      checkedAt: "2026-06-06T00:00:00.000Z",
      message: "Connected.",
    });

    expect(await screen.findByText("Verified")).toBeInTheDocument();
    await waitFor(() =>
      expect(within(connectionRow).getByText("AKIA...TEST · verified")).toBeInTheDocument(),
    );
  });

  it("surfaces failed connection tests from the editor without leaving loading state", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const testError: NormalizedError = {
      category: "tls",
      title: "TLS validation failed",
      message: "Certificate rejected.",
      hint: "Check the custom CA bundle path.",
    };
    const testConnection = vi.fn(async () => {
      throw testError;
    });
    process.on("unhandledRejection", onUnhandled);
    try {
      const { api } = await renderWithMockApi({ api: { testConnection } });
      const user = userEvent.setup();

      await screen.findByText("manifest.json");
      vi.mocked(api.snapshot).mockClear();
      vi.mocked(api.listBuckets).mockClear();

      await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
      await user.click(screen.getByRole("button", { name: "Test connection" }));

      await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
      expect(await screen.findByText("Error")).toBeInTheDocument();
      expect(screen.getByText("Certificate rejected.")).toBeInTheDocument();
      expect(screen.getByText("Connection test failed: Certificate rejected.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Test connection" })).toBeEnabled();
      const connectionRow = screen.getByRole("button", { name: "Select connection AWS" });
      expect(within(connectionRow).queryByText("AKIA...TEST · loading")).not.toBeInTheDocument();
      expect(within(connectionRow).getByText("AKIA...TEST · verified")).toBeInTheDocument();
      expect(api.snapshot).not.toHaveBeenCalled();
      expect(api.listBuckets).not.toHaveBeenCalled();
      expect(api.createConnection).not.toHaveBeenCalled();
      expect(api.updateConnection).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("preserves existing credentials when saving connection edits with blank credential fields", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
    await user.clear(await screen.findByLabelText("Display name"));
    await user.type(screen.getByLabelText("Display name"), "AWS Work");
    await user.clear(screen.getByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "https://s3.us-east-1.amazonaws.com");
    await user.click(screen.getByLabelText("Save connection"));

    await waitFor(() => expect(api.updateConnection).toHaveBeenCalled());
    const update = vi.mocked(api.updateConnection).mock.calls[0]?.[0];
    expect(update).toEqual(
      expect.objectContaining({
        id: connectionId,
        displayName: "AWS Work",
        endpoint: "https://s3.us-east-1.amazonaws.com",
      }),
    );
    expect(update).not.toHaveProperty("secret");
  });

  it("clears custom CA and updates pinned buckets when editing a connection", async () => {
    const base = makeSnapshot(makeState()).config.connections[0]!;
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            ...base,
            customCaBundlePath: "/etc/ssl/minio-ca.pem",
            pinnedBuckets: ["example-backups", "media"],
          },
        ],
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
    await user.clear(await screen.findByLabelText("Custom CA bundle path"));
    await user.clear(screen.getByLabelText("Pinned buckets"));
    await user.type(screen.getByLabelText("Pinned buckets"), "logs\nreports");
    await user.click(screen.getByLabelText("Save connection"));

    await waitFor(() => expect(api.updateConnection).toHaveBeenCalled());
    const update = vi.mocked(api.updateConnection).mock.calls[0]?.[0];
    expect(update).toEqual(
      expect.objectContaining({
        id: connectionId,
        customCaBundlePath: undefined,
        pinnedBuckets: ["logs", "reports"],
      }),
    );
    expect(update).not.toHaveProperty("secret");
  });

  it("requires HTTP warning acceptance when editing a stored-credential connection to HTTP", async () => {
    const base = makeSnapshot(makeState()).config.connections[0]!;
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            ...base,
            endpoint: "https://objects.example.test",
            acceptedHttpWarning: false,
            secretStorage: "keyring",
          },
        ],
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
    await user.clear(await screen.findByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "http://127.0.0.1:9000");

    expect(
      await screen.findByText("Credentials will be sent over unencrypted HTTP."),
    ).toBeInTheDocument();

    await user.click(screen.getByLabelText("Save connection"));
    expect(api.updateConnection).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText("Accept HTTP credential warning"));
    await user.click(screen.getByLabelText("Save connection"));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          endpoint: "http://127.0.0.1:9000",
          acceptedHttpWarning: true,
        }),
      ),
    );
  });

  it("allows existing connections to disable skip TLS verification", async () => {
    const base = makeSnapshot(makeState()).config.connections[0]!;
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            ...base,
            skipTlsVerify: true,
          },
        ],
      },
    });
    const user = userEvent.setup();

    expect(
      await screen.findByText("TLS verification is disabled for this connection."),
    ).toBeInTheDocument();

    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
    expect(screen.getByLabelText("Skip TLS verification")).toBeChecked();
    expect(
      await screen.findByText(
        "TLS certificate verification is disabled. Prefer a custom CA bundle whenever possible.",
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByLabelText("Skip TLS verification"));
    await user.click(screen.getByLabelText("Save connection"));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          skipTlsVerify: false,
        }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByText("TLS verification is disabled for this connection.")).toBeNull(),
    );
  });

  it("blocks partial replacement credentials in the connection editor", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
    await user.type(screen.getByLabelText("Access key ID"), "AKIA_PARTIAL");

    expect(
      await screen.findByText(
        "Enter both access key ID and secret access key to replace stored credentials.",
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByLabelText("Save connection"));

    expect(api.updateConnection).not.toHaveBeenCalled();
  });

  it("sends replacement credentials when credential fields are filled in the editor", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
    await user.type(screen.getByLabelText("Access key ID"), "AKIA_REPLACED");
    await user.type(screen.getByLabelText("Secret access key"), "replacement-secret");
    await user.click(screen.getByLabelText("Save connection"));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          secret: {
            accessKeyId: "AKIA_REPLACED",
            secretAccessKey: "replacement-secret",
            sessionToken: undefined,
            sessionExpiresAt: undefined,
          },
        }),
      ),
    );
  });

  it("applies provider template hints without overwriting edited endpoint values", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "New connection" }));

    await user.selectOptions(screen.getByLabelText("Provider"), "cloudflare-r2");
    expect(screen.getByLabelText("Endpoint URL")).toHaveValue(
      "https://<account-id>.r2.cloudflarestorage.com",
    );
    expect(screen.getByLabelText("Region")).toHaveValue("auto");
    expect(screen.getByLabelText("Addressing style")).toHaveValue("path");

    await user.clear(screen.getByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "https://objects.example.test");
    await user.selectOptions(screen.getByLabelText("Provider"), "aws-s3");

    expect(screen.getByLabelText("Endpoint URL")).toHaveValue("https://objects.example.test");
    expect(screen.getByLabelText("Region")).toHaveValue("us-east-1");
    expect(screen.getByLabelText("Addressing style")).toHaveValue("virtual");
  });

  it("does not overwrite edited region or addressing values when provider changes", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "New connection" }));
    await user.selectOptions(screen.getByLabelText("Provider"), "cloudflare-r2");
    await user.clear(screen.getByLabelText("Region"));
    await user.type(screen.getByLabelText("Region"), "eu-custom-1");
    await user.selectOptions(screen.getByLabelText("Addressing style"), "virtual");

    await user.selectOptions(screen.getByLabelText("Provider"), "minio");

    expect(screen.getByLabelText("Endpoint URL")).toHaveValue("https://minio.example.local");
    expect(screen.getByLabelText("Region")).toHaveValue("eu-custom-1");
    expect(screen.getByLabelText("Addressing style")).toHaveValue("virtual");
  });

  it("starts downloads and rename plans from the inspector", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    expect(await screen.findByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
    await user.click(screen.getByLabelText("Choose download destination"));
    await user.selectOptions(screen.getByLabelText("Local conflict policy"), "overwrite");
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.setDownloadPreferences).toHaveBeenCalledWith("/tmp/bucky-downloads", false),
    );
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/bucky-downloads",
        destinationKind: "directory",
        conflictPolicy: "overwrite",
      }),
    );

    await user.click(screen.getByLabelText("Rename or move"));
    expect(screen.queryByLabelText("Typed rename confirmation")).not.toBeInTheDocument();
    expect(screen.getByText(/This is not atomic/u)).toBeInTheDocument();
    expect(screen.getByText(/partial failure may leave data in both/u)).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");
    expect(
      screen.getByText(/Overwrite policy may replace existing destination objects/u),
    ).toBeInTheDocument();
    expect(screen.getByText("archive/manifest.json")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "skip");
    expect(
      screen.queryByText(/Overwrite policy may replace existing destination objects/u),
    ).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Start rename or move"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          destinationBucket: "example-backups",
          destinationPrefix: "archive/",
          remoteConflictPolicy: "skip",
          items: [
            expect.objectContaining({
              sourceKey: "manifest.json",
              destinationKey: "archive/manifest.json",
            }),
          ],
        }),
      ),
    );
  });

  it("starts cross-bucket rename plans from the inspector", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Rename or move"));
    await user.clear(screen.getByLabelText("Destination bucket"));
    await user.type(screen.getByLabelText("Destination bucket"), "archive-bucket");
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");

    expect(screen.getByText(/archive-bucket/u)).toBeInTheDocument();
    expect(screen.getByText("archive/manifest.json")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Start rename or move"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "archive-bucket",
          destinationPrefix: "archive/",
          remoteConflictPolicy: "overwrite",
          items: [
            expect.objectContaining({
              sourceKey: "manifest.json",
              destinationKey: "archive/manifest.json",
            }),
          ],
        }),
      ),
    );
  });

  it("starts remote copy plans without deleting originals from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Copy Selection to Prefix" }));
    expect(await screen.findByRole("heading", { name: "Copy" })).toBeInTheDocument();
    expect(screen.getByText(/S3 copy leaves originals in place/u)).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "skip");
    await user.click(screen.getByLabelText("Start copy"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          operation: "copy",
          destinationBucket: "example-backups",
          destinationPrefix: "archive/",
          remoteConflictPolicy: "skip",
          items: [
            expect.objectContaining({
              sourceKey: "manifest.json",
              destinationKey: "archive/manifest.json",
              deleteOriginalAfterCopy: false,
            }),
          ],
        }),
      ),
    );
  });

  it("treats a blank rename destination bucket as the current bucket", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Rename or move"));
    await user.clear(screen.getByLabelText("Destination bucket"));
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");

    expect(
      screen.getByText(
        /Overwrite policy may replace existing destination objects in the current bucket/u,
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByLabelText("Start rename or move"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          destinationPrefix: "archive/",
          remoteConflictPolicy: "overwrite",
          items: [
            expect.objectContaining({
              sourceKey: "manifest.json",
              destinationKey: "archive/manifest.json",
            }),
          ],
        }),
      ),
    );
  });

  it("collapses extra overwrite rename targets in the preview", async () => {
    const rows = Array.from({ length: 4 }, (_item, index) => {
      const key = `object-${index + 1}.txt`;
      return makeObjectRow({ key, prefix: "", type: "object", size: index + 1 });
    });
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows,
          isTruncated: false,
          loadedCount: rows.length,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("object-4.txt");
    vi.mocked(api.updateTab).mockClear();
    screen.getByLabelText("Object list").focus();
    await user.keyboard("{Control>}a{/Control}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: rows.map((row) => row.key),
          selectedRowIds: rows.map((row) => row.id),
        }),
      ),
    );
    expect(await screen.findByRole("heading", { name: "4 selected" })).toBeInTheDocument();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Rename or Move Selection" }));
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");

    const warning = screen
      .getByText(/Overwrite policy may replace existing destination objects/u)
      .closest(".danger");
    expect(warning).toBeInstanceOf(HTMLElement);
    const warningView = within(warning as HTMLElement);
    expect(warningView.getByText("archive/object-1.txt")).toBeInTheDocument();
    expect(warningView.getByText("archive/object-2.txt")).toBeInTheDocument();
    expect(warningView.getByText("archive/object-3.txt")).toBeInTheDocument();
    expect(warningView.getByText("1 more target(s)")).toBeInTheDocument();
    expect(warningView.queryByText("archive/object-4.txt")).not.toBeInTheDocument();
  });

  it("surfaces rename start failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        startRename: vi.fn(async () => {
          throw new Error("Rename queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await user.click(screen.getByLabelText("Rename or move"));
      await user.clear(screen.getByLabelText("Destination prefix"));
      await user.type(screen.getByLabelText("Destination prefix"), "archive/");
      await user.click(screen.getByLabelText("Start rename or move"));

      await waitFor(() =>
        expect(api.startRename).toHaveBeenCalledWith(
          connectionId,
          expect.objectContaining({
            destinationBucket: "example-backups",
            destinationPrefix: "archive/",
            items: [
              expect.objectContaining({
                sourceKey: "manifest.json",
                destinationKey: "archive/manifest.json",
              }),
            ],
          }),
        ),
      );
      expect(
        await screen.findByText("Rename start failed: Rename queue unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Rename / Move dialog" })).toBeInTheDocument();
      expect(screen.getByLabelText("Start rename or move")).toBeEnabled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("surfaces copy start failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        startRename: vi.fn(async () => {
          throw new Error("Copy queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await user.keyboard("{Control>}k{/Control}");
      await user.click(screen.getByRole("button", { name: "Copy Selection to Prefix" }));
      await user.clear(screen.getByLabelText("Destination prefix"));
      await user.type(screen.getByLabelText("Destination prefix"), "archive/");
      await user.click(screen.getByLabelText("Start copy"));

      await waitFor(() =>
        expect(api.startRename).toHaveBeenCalledWith(
          connectionId,
          expect.objectContaining({
            operation: "copy",
            destinationBucket: "example-backups",
            destinationPrefix: "archive/",
            items: [
              expect.objectContaining({
                sourceKey: "manifest.json",
                destinationKey: "archive/manifest.json",
                deleteOriginalAfterCopy: false,
              }),
            ],
          }),
        ),
      );
      expect(
        await screen.findByText("Copy start failed: Copy queue unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Copy dialog" })).toBeInTheDocument();
      expect(screen.getByLabelText("Start copy")).toBeEnabled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not start rename plans from stale dialogs after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const primaryTab = initialState.tabs[0]!;
    const secondTab: BrowseTabState = {
      ...primaryTab,
      id: "tab_second" as TabId,
      prefix: "archive/",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
    };
    const switchedSnapshot = makeSnapshot({
      ...initialState,
      activeTabId: secondTab.id,
      tabs: [primaryTab, secondTab],
    });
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

    await user.click(screen.getByLabelText("Rename or move"));
    const dialog = await screen.findByRole("dialog", { name: "Rename / Move dialog" });
    await user.clear(within(dialog).getByLabelText("Destination prefix"));
    await user.type(within(dialog).getByLabelText("Destination prefix"), "archive/");

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByLabelText("Start rename or move"));

    expect(
      await screen.findByText(
        "Rename selection changed. Select the items again to rename or move.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Rename / Move dialog" })).toBeNull();
    expect(api.startRename).not.toHaveBeenCalled();
  });

  it("does not start copy plans from stale dialogs after active tab changes", async () => {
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

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("button", { name: "Copy Selection to Prefix" }));
    const dialog = await screen.findByRole("dialog", { name: "Copy dialog" });
    await user.clear(within(dialog).getByLabelText("Destination prefix"));
    await user.type(within(dialog).getByLabelText("Destination prefix"), "archive/");

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByLabelText("Start copy"));

    expect(
      await screen.findByText("Copy selection changed. Select the items again to copy."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Copy dialog" })).toBeNull();
    expect(api.startRename).not.toHaveBeenCalled();
  });

  it("does not surface rename start failures after active tab changes during start", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const renameStart = deferred<Awaited<ReturnType<BuckyApi["startRename"]>>>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        startRename: vi.fn(() => renameStart.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Rename or move"));
    const dialog = await screen.findByRole("dialog", { name: "Rename / Move dialog" });
    await user.clear(within(dialog).getByLabelText("Destination prefix"));
    await user.type(within(dialog).getByLabelText("Destination prefix"), "archive/");
    await user.click(within(dialog).getByLabelText("Start rename or move"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          destinationBucket: "example-backups",
          destinationPrefix: "archive/",
          items: [
            expect.objectContaining({
              sourceKey: "manifest.json",
              destinationKey: "archive/manifest.json",
            }),
          ],
        }),
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      renameStart.reject(new Error("Rename queue unavailable."));
      await renameStart.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText(
        "Rename selection changed. Select the items again to rename or move.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Rename start failed: Rename queue unavailable.")).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Rename / Move dialog" })).toBeNull();
  });

  it("starts single-object downloads to an exact file path", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Choose exact download file"));
    expect(api.chooseSavePath).toHaveBeenCalledWith("manifest.json");
    expect(screen.getByLabelText("Download destination")).toHaveValue(
      "/tmp/bucky-downloads/custom-manifest.json",
    );
    expect(screen.getByText("Exact file path selected.")).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Remember as default download directory"),
    ).not.toBeInTheDocument();

    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/bucky-downloads/custom-manifest.json",
        destinationKind: "file",
        conflictPolicy: "rename",
      }),
    );
    expect(api.setDownloadPreferences).not.toHaveBeenCalled();
  });

  it("opens an upload dialog from the toolbar and starts an upload", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const chooseUploadPaths = vi.fn(async () => ["/tmp/README.md"]);
    const { api } = await renderWithMockApi({
      api: {
        chooseUploadPaths,
        startUpload,
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(screen.getByLabelText("Upload files or folders"));
    const dialog = await screen.findByRole("dialog", { name: "Upload dialog" });
    expect(within(dialog).getByText(/1 local item/u)).toBeInTheDocument();
    expect(within(dialog).getByText("/tmp/README.md")).toBeInTheDocument();
    await user.selectOptions(within(dialog).getByLabelText("Remote conflict policy"), "skip");
    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "",
        paths: ["/tmp/README.md"],
        conflictPolicy: "skip",
      }),
    );
    expect(api.chooseUploadPaths).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).not.toBeInTheDocument();
    expect(screen.getByText("Upload queued.")).toBeInTheDocument();
  });

  it("adds picker uploads to loaded rows optimistically after queueing", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const chooseUploadPaths = vi.fn(async () => [
      "/tmp/uploads/new-upload.json",
      "/tmp/uploads/second-upload.json",
      "/tmp/README.md",
      "/tmp/uploads/new-upload.json",
    ]);
    try {
      await renderWithMockApi({
        api: {
          chooseUploadPaths,
          startUpload,
        },
      });
      const user = userEvent.setup();
      const objectList = await screen.findByRole("grid", { name: "Object list" });
      expect(within(objectList).queryByText("new-upload.json")).not.toBeInTheDocument();
      expect(within(objectList).queryByText("second-upload.json")).not.toBeInTheDocument();

      await user.click(screen.getByLabelText("Upload files or folders"));
      const dialog = await screen.findByRole("dialog", { name: "Upload dialog" });
      await user.click(within(dialog).getByLabelText("Start upload"));

      await waitFor(() =>
        expect(startUpload).toHaveBeenCalledWith({
          connectionId,
          bucket: "example-backups",
          prefix: "",
          paths: [
            "/tmp/uploads/new-upload.json",
            "/tmp/uploads/second-upload.json",
            "/tmp/README.md",
            "/tmp/uploads/new-upload.json",
          ],
          conflictPolicy: "overwrite",
        }),
      );
      expect(within(objectList).getByText("new-upload.json")).toBeInTheDocument();
      expect(within(objectList).getByText("second-upload.json")).toBeInTheDocument();
      expect(within(objectList).getAllByText("JSON file").length).toBeGreaterThan(0);
      expect(screen.getByText("Upload queued; added 2 loaded rows.")).toBeInTheDocument();
      expect(consoleError.mock.calls.flat().join("\n")).not.toContain(
        "Encountered two children with the same key",
      );
    } finally {
      consoleError.mockRestore();
    }
  });

  it("deduplicates optimistic upload rows with the same remote key", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const chooseUploadPaths = vi.fn(async () => [
      "/tmp/uploads/site-a/report.json",
      "/tmp/uploads/site-b/report.json",
    ]);
    await renderWithMockApi({
      api: {
        chooseUploadPaths,
        startUpload,
      },
    });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });

    try {
      await user.click(screen.getByLabelText("Upload files or folders"));
      const dialog = await screen.findByRole("dialog", { name: "Upload dialog" });
      await user.click(within(dialog).getByLabelText("Start upload"));

      await waitFor(() =>
        expect(startUpload).toHaveBeenCalledWith({
          connectionId,
          bucket: "example-backups",
          prefix: "",
          paths: ["/tmp/uploads/site-a/report.json", "/tmp/uploads/site-b/report.json"],
          conflictPolicy: "overwrite",
        }),
      );
      expect(within(objectList).getAllByText("report.json")).toHaveLength(1);
      expect(screen.getByText("Upload queued; added 1 loaded row.")).toBeInTheDocument();
      expect(consoleError.mock.calls.flat().join("\n")).not.toContain(
        "Encountered two children with the same key",
      );
    } finally {
      consoleError.mockRestore();
    }
  });

  it("adds picker uploads under slash-terminated prefixes optimistically", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const chooseUploadPaths = vi.fn(async () => ["/tmp/uploads/site/"]);
    await renderWithMockApi({
      state: { prefix: "configs/" },
      api: {
        chooseUploadPaths,
        startUpload,
        listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows: [
            makeObjectRow({
              key: "configs/app.json",
              prefix: request.prefix,
              type: "object",
              size: 100,
              contentType: "application/json",
            }),
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    expect(within(objectList).queryByRole("rowheader", { name: "site" })).not.toBeInTheDocument();

    await user.click(screen.getByLabelText("Upload files or folders"));
    const dialog = await screen.findByRole("dialog", { name: "Upload dialog" });
    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "configs/",
        paths: ["/tmp/uploads/site/"],
        conflictPolicy: "overwrite",
      }),
    );
    expect(within(objectList).getByRole("rowheader", { name: "site" })).toBeInTheDocument();
    expect(screen.getByText("Upload queued; added 1 loaded row.")).toBeInTheDocument();
  });

  it("queues uploads without adding rows when no local basename is available", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const chooseUploadPaths = vi.fn(async () => ["/"]);
    await renderWithMockApi({
      api: {
        chooseUploadPaths,
        startUpload,
      },
    });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });

    await user.click(screen.getByLabelText("Upload files or folders"));
    const dialog = await screen.findByRole("dialog", { name: "Upload dialog" });
    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "",
        paths: ["/"],
        conflictPolicy: "overwrite",
      }),
    );
    expect(within(objectList).queryByRole("rowheader", { name: "/" })).not.toBeInTheDocument();
    expect(screen.getByText("Upload queued.")).toBeInTheDocument();
  });

  it("opens upload dialogs from keyboard, native menu, and command palette commands", async () => {
    const chooseUploadPaths = vi.fn(async () => ["/tmp/site"]);
    const { api } = await renderWithMockApi({
      api: {
        chooseUploadPaths,
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.keyboard("{Control>}u{/Control}");
    expect(await screen.findByRole("dialog", { name: "Upload dialog" })).toBeInTheDocument();
    await user.click(screen.getByLabelText("Close dialog"));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Upload dialog" })).not.toBeInTheDocument(),
    );

    await emitNativeMenuCommand(api, "upload");
    expect(await screen.findByRole("dialog", { name: "Upload dialog" })).toBeInTheDocument();
    await user.click(screen.getByLabelText("Close dialog"));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Upload dialog" })).not.toBeInTheDocument(),
    );

    await runPaletteCommand(user, "Upload Files or Folders", "upload");
    const dialog = await screen.findByRole("dialog", { name: "Upload dialog" });
    expect(within(dialog).getByText("/tmp/site")).toBeInTheDocument();
    expect(chooseUploadPaths).toHaveBeenCalledTimes(3);
  });

  it("does not open upload dialogs from Ctrl+U while editing text", async () => {
    const chooseUploadPaths = vi.fn(async () => ["/tmp/site"]);
    await renderWithMockApi({
      api: {
        chooseUploadPaths,
      },
    });
    const user = userEvent.setup();
    const pathInput = await screen.findByRole("textbox", { name: "Path or S3 URI" });

    await user.click(pathInput);
    await user.keyboard("{Control>}u{/Control}");

    expect(pathInput).toHaveFocus();
    expect(chooseUploadPaths).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).not.toBeInTheDocument();
  });

  it("ignores upload commands when the active tab has no bucket target", async () => {
    const chooseUploadPaths = vi.fn(async () => ["/tmp/site"]);
    const { api } = await renderWithMockApi({
      state: {
        connectionId: undefined,
        bucket: undefined,
        loaded: false,
      },
      api: {
        chooseUploadPaths,
      },
    });

    await screen.findByLabelText("Activate tab New tab");
    await emitNativeMenuCommand(api, "upload");

    expect(chooseUploadPaths).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).not.toBeInTheDocument();
  });

  it("ignores upload picker selections with no usable local paths", async () => {
    const chooseUploadPaths = vi.fn(async () => ["", " ", "\t"]);
    const { api } = await renderWithMockApi({
      api: {
        chooseUploadPaths,
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(screen.getByLabelText("Upload files or folders"));

    await waitFor(() => expect(chooseUploadPaths).toHaveBeenCalledOnce());
    expect(api.startUpload).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).not.toBeInTheDocument();
    expect(screen.queryByText("Upload queued.")).not.toBeInTheDocument();
  });

  it("closes stale upload picker results after the active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const picker = deferred<string[]>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        chooseUploadPaths: vi.fn(() => picker.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(screen.getByLabelText("Upload files or folders"));
    await waitFor(() => expect(api.chooseUploadPaths).toHaveBeenCalledOnce());
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      picker.resolve(["/tmp/site"]);
      await picker.promise;
    });

    expect(api.startUpload).not.toHaveBeenCalled();
    expect(
      await screen.findByText(
        "Upload target changed. Choose the files or folders again to upload.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).toBeNull();
  });

  it("suppresses stale upload picker failures after the active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const picker = deferred<string[]>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        chooseUploadPaths: vi.fn(() => picker.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(screen.getByLabelText("Upload files or folders"));
    await waitFor(() => expect(api.chooseUploadPaths).toHaveBeenCalledOnce());
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      picker.reject(new Error("Portal picker closed unexpectedly."));
      await picker.promise.catch(() => undefined);
    });

    expect(api.startUpload).not.toHaveBeenCalled();
    expect(
      await screen.findByText(
        "Upload target changed. Choose the files or folders again to upload.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Upload file selection failed/u)).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).toBeNull();
  });

  it("suppresses stale upload start failures after the active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const uploadStart = deferred<Awaited<ReturnType<BuckyApi["startUpload"]>>>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        chooseUploadPaths: vi.fn(async () => ["/tmp/site"]),
        startUpload: vi.fn(() => uploadStart.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(screen.getByLabelText("Upload files or folders"));
    const dialog = await screen.findByRole("dialog", { name: "Upload dialog" });
    await user.click(within(dialog).getByLabelText("Start upload"));
    await waitFor(() => expect(api.startUpload).toHaveBeenCalledOnce());
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      uploadStart.reject(new Error("Upload queue unavailable."));
      await uploadStart.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText(
        "Upload target changed. Choose the files or folders again to upload.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Upload start failed/u)).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).toBeNull();
  });

  it("does not add optimistic rows when upload queueing finishes after the active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const uploadStart = deferred<Awaited<ReturnType<BuckyApi["startUpload"]>>>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        chooseUploadPaths: vi.fn(async () => ["/tmp/stale-upload.json"]),
        startUpload: vi.fn(() => uploadStart.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });

    await user.click(screen.getByLabelText("Upload files or folders"));
    const dialog = await screen.findByRole("dialog", { name: "Upload dialog" });
    await user.click(within(dialog).getByLabelText("Start upload"));
    await waitFor(() => expect(api.startUpload).toHaveBeenCalledOnce());
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      uploadStart.resolve(makeOperationReport("op_upload", "upload"));
      await uploadStart.promise;
    });

    expect(within(objectList).queryByText("stale-upload.json")).not.toBeInTheDocument();
    expect(screen.getByText("Upload queued.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).toBeNull();
  });

  it("caps long upload path previews with a remaining item count", async () => {
    const chooseUploadPaths = vi.fn(async () => [
      "/tmp/site/root",
      "/tmp/site/assets",
      "/tmp/site/README.md",
      "/tmp/site/package.json",
      "/tmp/site/src",
      "/tmp/site/tests",
      "/tmp/site/docs",
      "/tmp/site/fixtures",
    ]);
    await renderWithMockApi({
      api: {
        chooseUploadPaths,
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(screen.getByLabelText("Upload files or folders"));
    const dialog = await screen.findByRole("dialog", { name: "Upload dialog" });

    expect(within(dialog).getByText(/8 local items/u)).toBeInTheDocument();
    expect(within(dialog).getByText("/tmp/site/root")).toBeInTheDocument();
    expect(within(dialog).getByText("/tmp/site/tests")).toBeInTheDocument();
    expect(within(dialog).getByText("2 more item(s)")).toBeInTheDocument();
    expect(within(dialog).queryByText("/tmp/site/docs")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("/tmp/site/fixtures")).not.toBeInTheDocument();
  });

  it("ignores non-file drag payloads for upload highlighting", async () => {
    const droppedFilePaths = vi.fn(async (files: File[]) => files.map((file) => file.name));
    await renderWithMockApi({
      api: {
        droppedFilePaths,
      },
    });
    const objectList = await screen.findByRole("grid", { name: "Object list" });

    fireEvent.dragOver(objectList, {
      dataTransfer: {
        dropEffect: "none",
        files: [],
        types: ["text/plain"],
      },
    });

    expect(droppedFilePaths).not.toHaveBeenCalled();
  });

  it("clears upload drag feedback when files leave the drop target", async () => {
    const droppedFilePaths = vi.fn(async (files: File[]) => files.map((file) => file.name));
    await renderWithMockApi({
      api: {
        droppedFilePaths,
      },
    });
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    const file = new File(["content"], "leaving.txt");
    const dataTransfer = {
      dropEffect: "none",
      files: [file],
      types: ["Files"],
    };

    fireEvent.dragOver(objectList, { dataTransfer });

    expect(dataTransfer.dropEffect).toBe("copy");
    expect(screen.getByText("Drop files or folders to upload")).toBeInTheDocument();

    fireEvent.dragLeave(objectList, { dataTransfer, relatedTarget: null });

    await waitFor(() =>
      expect(screen.queryByText("Drop files or folders to upload")).not.toBeInTheDocument(),
    );
    expect(droppedFilePaths).not.toHaveBeenCalled();
  });

  it("keeps upload drag feedback when files move inside the drop target", async () => {
    const droppedFilePaths = vi.fn(async (files: File[]) => files.map((file) => file.name));
    await renderWithMockApi({
      api: {
        droppedFilePaths,
      },
    });
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    const childTarget = within(objectList).getByText("manifest.json");
    const file = new File(["content"], "still-inside.txt");
    const dataTransfer = {
      dropEffect: "none",
      files: [file],
      types: ["Files"],
    };

    fireEvent.dragOver(objectList, { dataTransfer });
    expect(screen.getByText("Drop files or folders to upload")).toBeInTheDocument();

    const leaveEvent = createEvent.dragLeave(objectList, { dataTransfer });
    Object.defineProperty(leaveEvent, "relatedTarget", { value: childTarget });
    fireEvent(objectList, leaveEvent);

    expect(screen.getByText("Drop files or folders to upload")).toBeInTheDocument();
    expect(droppedFilePaths).not.toHaveBeenCalled();
  });

  it("ignores upload drops when the active tab has no bucket target", async () => {
    const droppedFilePaths = vi.fn(async (files: File[]) => files.map((file) => file.name));
    await renderWithMockApi({
      state: { bucket: undefined },
      api: {
        droppedFilePaths,
      },
    });
    await screen.findByLabelText("Object list");
    const appShell = document.querySelector(".app-shell");
    const file = new File(["content"], "stray-drop.txt");
    expect(appShell).toBeInstanceOf(HTMLElement);

    fireEvent.dragOver(appShell as HTMLElement, {
      dataTransfer: {
        dropEffect: "none",
        files: [file],
        types: ["Files"],
      },
    });
    fireEvent.drop(appShell as HTMLElement, {
      dataTransfer: {
        files: [file],
        types: ["Files"],
      },
    });

    expect(droppedFilePaths).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).not.toBeInTheDocument();
  });

  it("opens an upload dialog when files are dropped on the app shell", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const droppedFilePaths = vi.fn(async () => ["/tmp/app-drop.txt"]);
    await renderWithMockApi({
      api: {
        droppedFilePaths,
        startUpload,
      },
    });
    const user = userEvent.setup();
    await screen.findByRole("grid", { name: "Object list" });
    const sidebar = document.querySelector(".sidebar");
    const file = new File(["content"], "app-drop.txt");
    expect(sidebar).toBeInstanceOf(HTMLElement);

    fireEvent.dragOver(sidebar as HTMLElement, {
      dataTransfer: {
        dropEffect: "none",
        files: [file],
        types: ["Files"],
      },
    });
    fireEvent.drop(sidebar as HTMLElement, {
      dataTransfer: {
        files: [file],
        types: ["Files"],
      },
    });

    const dialog = await screen.findByRole("dialog", { name: "Upload dialog" });
    expect(within(dialog).getByText("/tmp/app-drop.txt")).toBeInTheDocument();
    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "",
        paths: ["/tmp/app-drop.txt"],
        conflictPolicy: "overwrite",
      }),
    );
    expect(droppedFilePaths).toHaveBeenCalledWith([file], []);
  });

  it("opens an upload dialog from dropped files in the current prefix", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const droppedFilePaths = vi.fn(async () => ["/tmp/dropped-file.json"]);
    const { api } = await renderWithMockApi({
      state: { prefix: "configs" },
      api: {
        droppedFilePaths,
        startUpload,
      },
    });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    const file = new File(["content"], "dropped-file.json");
    expect(within(objectList).queryByText("dropped-file.json")).not.toBeInTheDocument();

    fireEvent.dragOver(objectList, {
      dataTransfer: {
        dropEffect: "none",
        files: [file],
        types: ["Files"],
      },
    });
    fireEvent.drop(objectList, {
      dataTransfer: {
        files: [file],
        types: ["Files"],
      },
    });

    const dialog = await screen.findByRole("dialog", { name: "Upload dialog" });
    expect(within(dialog).getByText(/under configs/u)).toBeInTheDocument();
    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "configs",
        paths: ["/tmp/dropped-file.json"],
        conflictPolicy: "overwrite",
      }),
    );
    expect(within(objectList).getByText("dropped-file.json")).toBeInTheDocument();
    expect(screen.getByText("Upload queued; added 1 loaded row.")).toBeInTheDocument();
    expect(droppedFilePaths).toHaveBeenCalledWith([file], []);
    expect(api.chooseUploadPaths).not.toHaveBeenCalled();
  });

  it("opens an upload dialog from dropped directory items", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const droppedDirectory = new File([], "local-site");
    const directoryItem = {
      kind: "file",
      getAsFile: vi.fn(() => droppedDirectory),
    } as unknown as DataTransferItem;
    const droppedFilePaths = vi.fn(async () => ["/tmp/local-site"]);
    await renderWithMockApi({
      api: {
        droppedFilePaths,
        startUpload,
      },
    });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });

    fireEvent.dragOver(objectList, {
      dataTransfer: {
        dropEffect: "none",
        files: [],
        items: [directoryItem],
        types: ["Files"],
      },
    });
    fireEvent.drop(objectList, {
      dataTransfer: {
        files: [],
        items: [directoryItem],
        types: ["Files"],
      },
    });

    const dialog = await screen.findByRole("dialog", { name: "Upload dialog" });
    expect(within(dialog).getByText("/tmp/local-site")).toBeInTheDocument();
    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "",
        paths: ["/tmp/local-site"],
        conflictPolicy: "overwrite",
      }),
    );
    expect(droppedFilePaths).toHaveBeenCalledWith([], [directoryItem]);
    expect(directoryItem.getAsFile).not.toHaveBeenCalled();
  });

  it("surfaces upload picker failures without opening a dialog", async () => {
    const { api } = await renderWithMockApi({
      api: {
        chooseUploadPaths: vi.fn(async () => {
          throw new Error("Portal picker unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(screen.getByLabelText("Upload files or folders"));

    await waitFor(() => expect(api.chooseUploadPaths).toHaveBeenCalledOnce());
    expect(
      await screen.findByText("Upload file selection failed: Portal picker unavailable."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).toBeNull();
  });

  it("surfaces upload start failures without closing the dialog", async () => {
    const startUpload = vi.fn(async () => {
      throw new Error("Upload queue unavailable.");
    });
    const { api } = await renderWithMockApi({
      api: {
        chooseUploadPaths: vi.fn(async () => ["/tmp/site"]),
        startUpload,
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(screen.getByLabelText("Upload files or folders"));
    const dialog = await screen.findByRole("dialog", { name: "Upload dialog" });
    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "",
        paths: ["/tmp/site"],
        conflictPolicy: "overwrite",
      }),
    );
    expect(
      await screen.findByText("Upload start failed: Upload queue unavailable."),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Upload dialog" })).toBeInTheDocument();
    expect(api.chooseUploadPaths).toHaveBeenCalledOnce();
  });

  it("does not start uploads from stale dialogs after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        chooseUploadPaths: vi.fn(async () => ["/tmp/site"]),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(screen.getByLabelText("Upload files or folders"));
    const dialog = await screen.findByRole("dialog", { name: "Upload dialog" });
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByLabelText("Start upload"));

    expect(api.startUpload).not.toHaveBeenCalled();
    expect(
      await screen.findByText(
        "Upload target changed. Choose the files or folders again to upload.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).toBeNull();
  });

  it("reports dropped items that do not expose local upload paths", async () => {
    const droppedFilePaths = vi.fn(async () => []);
    await renderWithMockApi({
      api: {
        droppedFilePaths,
      },
    });
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    const file = new File(["content"], "browser-only.txt");

    fireEvent.drop(objectList, {
      dataTransfer: {
        files: [file],
        types: ["Files"],
      },
    });

    expect(droppedFilePaths).toHaveBeenCalledWith([file], []);
    expect(
      await screen.findByText("Dropped items did not expose local paths for upload."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).toBeNull();
  });

  it("surfaces dropped upload path inspection failures without opening a dialog", async () => {
    const droppedFilePaths = vi.fn(async () => {
      throw new Error("Local file access denied.");
    });
    await renderWithMockApi({
      api: {
        droppedFilePaths,
      },
    });
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    const file = new File(["content"], "blocked.txt");

    fireEvent.drop(objectList, {
      dataTransfer: {
        files: [file],
        types: ["Files"],
      },
    });

    expect(droppedFilePaths).toHaveBeenCalledWith([file], []);
    expect(
      await screen.findByText("Dropped upload inspection failed: Local file access denied."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Upload dialog" })).toBeNull();
  });

  it("re-prompts for an exact file path when starting with a blank file destination", async () => {
    const chooseSavePath = vi
      .fn()
      .mockResolvedValueOnce("/tmp/downloads/manifest.json")
      .mockResolvedValueOnce("/tmp/downloads/final-manifest.json");
    const { api } = await renderWithMockApi({ api: { chooseSavePath } });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Choose exact download file"));
    await user.clear(screen.getByLabelText("Download destination"));
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() => expect(api.chooseSavePath).toHaveBeenCalledTimes(2));
    expect(api.chooseSavePath).toHaveBeenNthCalledWith(1, "manifest.json");
    expect(api.chooseSavePath).toHaveBeenNthCalledWith(2, "manifest.json");
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/downloads/final-manifest.json",
        destinationKind: "file",
        conflictPolicy: "rename",
      }),
    );
    expect(api.chooseDirectory).not.toHaveBeenCalled();
    expect(api.setDownloadPreferences).not.toHaveBeenCalled();
  });

  it("surfaces download dialog start failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        startDownload: vi.fn(async () => {
          throw new Error("Download queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));
      expect(await screen.findByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
      await user.click(screen.getByLabelText("Choose download destination"));
      await user.selectOptions(screen.getByLabelText("Local conflict policy"), "overwrite");
      await user.click(screen.getByLabelText("Start download"));

      await waitFor(() =>
        expect(api.startDownload).toHaveBeenCalledWith({
          connectionId,
          bucket: "example-backups",
          keys: ["manifest.json"],
          prefixes: [],
          destination: "/tmp/bucky-downloads",
          destinationKind: "directory",
          conflictPolicy: "overwrite",
        }),
      );
      expect(
        await screen.findByText("Download start failed: Download queue unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
      expect(screen.getByLabelText("Download destination")).toHaveValue("/tmp/bucky-downloads");
      expect(screen.getByLabelText("Start download")).toBeEnabled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not surface download start failures after active tab changes during dialog start", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const downloadStart = deferred<Awaited<ReturnType<BuckyApi["startDownload"]>>>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        startDownload: vi.fn(() => downloadStart.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    const dialog = await screen.findByRole("dialog", { name: "Download dialog" });
    await user.click(within(dialog).getByLabelText("Choose download destination"));
    await user.selectOptions(within(dialog).getByLabelText("Local conflict policy"), "overwrite");
    await user.click(within(dialog).getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/bucky-downloads",
        destinationKind: "directory",
        conflictPolicy: "overwrite",
      }),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      downloadStart.reject(new Error("Download queue unavailable."));
      await downloadStart.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Download start failed: Download queue unavailable.")).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).toBeNull();
  });

  it("surfaces download directory picker failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        chooseDirectory: vi.fn(async () => {
          throw new Error("Portal picker unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));
      expect(await screen.findByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
      await user.click(screen.getByLabelText("Choose download destination"));

      expect(
        await screen.findByText(
          "Download destination selection failed: Portal picker unavailable.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
      expect(screen.getByLabelText("Download destination")).toHaveValue("");
      expect(api.startDownload).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("uses a manually typed one-off download destination without storing it", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.clear(await screen.findByLabelText("Download destination"));
    await user.type(screen.getByLabelText("Download destination"), "/tmp/one-off-downloads");
    await user.click(screen.getByLabelText("Remember as default download directory"));
    await user.selectOptions(screen.getByLabelText("Local conflict policy"), "overwrite");
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/one-off-downloads",
        destinationKind: "directory",
        conflictPolicy: "overwrite",
      }),
    );
    expect(api.setDownloadPreferences).not.toHaveBeenCalled();
  });

  it("surfaces start-time download picker failures without starting a transfer", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        chooseDirectory: vi.fn(async () => {
          throw new Error("Portal picker unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));
      await user.click(screen.getByLabelText("Start download"));

      expect(
        await screen.findByText(
          "Download destination selection failed: Portal picker unavailable.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
      expect(screen.getByLabelText("Download destination")).toHaveValue("");
      expect(api.startDownload).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("keeps the download dialog open when the start-time directory picker is canceled", async () => {
    const { api } = await renderWithMockApi({
      api: {
        chooseDirectory: vi.fn(async () => undefined),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Start download"));

    await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
    expect(screen.getByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
    expect(screen.getByLabelText("Download destination")).toHaveValue("");
    expect(screen.queryByText(/Download destination selection failed/u)).not.toBeInTheDocument();
    expect(api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("establishes the first default download directory from the start-time picker", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Start download"));

    await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
    await waitFor(() =>
      expect(api.setDownloadPreferences).toHaveBeenCalledWith("/tmp/bucky-downloads", false),
    );
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/bucky-downloads",
        destinationKind: "directory",
        conflictPolicy: "rename",
      }),
    );
  });

  it("does not start downloads when preference persistence switches active tabs", async () => {
    const initialState = makeState();
    const primaryTab = initialState.tabs[0]!;
    const secondTab: BrowseTabState = {
      ...primaryTab,
      id: "tab_second" as TabId,
      prefix: "archive/",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
    };
    const switchedSnapshot = makeSnapshot({
      ...initialState,
      activeTabId: secondTab.id,
      tabs: [primaryTab, secondTab],
    });
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        setDownloadPreferences: vi.fn(async () => switchedSnapshot),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Start download"));

    await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
    await waitFor(() =>
      expect(api.setDownloadPreferences).toHaveBeenCalledWith("/tmp/bucky-downloads", false),
    );
    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).toBeNull();
    expect(api.startDownload).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });

  it("does not start downloads when the start-time picker resolves after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const directoryPick = deferred<string | undefined>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        chooseDirectory: vi.fn(() => directoryPick.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Start download"));

    await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      directoryPick.resolve("/tmp/stale-downloads");
      await directoryPick.promise;
    });

    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).toBeNull();
    expect(api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("does not surface start-time picker failures after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const directoryPick = deferred<string | undefined>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        chooseDirectory: vi.fn(() => directoryPick.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Start download"));

    await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      directoryPick.reject(new Error("Portal picker unavailable."));
      await directoryPick.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Download destination selection failed: Portal picker unavailable."),
    ).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).toBeNull();
    expect(api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("does not start downloads from stale dialogs after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const primaryTab = initialState.tabs[0]!;
    const secondTab: BrowseTabState = {
      ...primaryTab,
      id: "tab_second" as TabId,
      prefix: "archive/",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
    };
    const switchedSnapshot = makeSnapshot({
      ...initialState,
      activeTabId: secondTab.id,
      tabs: [primaryTab, secondTab],
    });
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

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Choose download destination"));
    expect(screen.getByLabelText("Download destination")).toHaveValue("/tmp/bucky-downloads");

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(screen.getByLabelText("Start download"));

    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).toBeNull();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("does not apply directory picker results after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const directoryPick = deferred<string | undefined>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        chooseDirectory: vi.fn(() => directoryPick.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    expect(await screen.findByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
    await user.click(screen.getByLabelText("Choose download destination"));

    await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      directoryPick.resolve("/tmp/stale-downloads");
      await directoryPick.promise;
    });

    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).toBeNull();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("does not surface directory picker failures after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const directoryPick = deferred<string | undefined>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        chooseDirectory: vi.fn(() => directoryPick.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    expect(await screen.findByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
    await user.click(screen.getByLabelText("Choose download destination"));

    await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      directoryPick.reject(new Error("Portal picker unavailable."));
      await directoryPick.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Download destination selection failed: Portal picker unavailable."),
    ).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).toBeNull();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("suggests exact-file downloads under the configured default directory", async () => {
    const { api } = await renderWithMockApi({
      config: {
        defaultDownloadDirectory: "/tmp/default-downloads/",
        alwaysAskDownloadDirectory: true,
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Choose exact download file"));

    expect(api.chooseSavePath).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json");
    expect(screen.getByLabelText("Download destination")).toHaveValue(
      "/tmp/bucky-downloads/custom-manifest.json",
    );
  });

  it("keeps the download dialog in directory mode when exact-file picking is canceled", async () => {
    const { api } = await renderWithMockApi({
      api: {
        chooseSavePath: vi.fn(async () => undefined),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Choose exact download file"));

    await waitFor(() => expect(api.chooseSavePath).toHaveBeenCalledWith("manifest.json"));
    expect(screen.getByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
    expect(screen.getByLabelText("Download destination")).toHaveValue("");
    expect(screen.queryByText("Exact file path selected.")).not.toBeInTheDocument();
    expect(screen.queryByText(/Download destination selection failed/u)).not.toBeInTheDocument();
    expect(api.chooseDirectory).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("does not apply exact-file picker results after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const filePick = deferred<string | undefined>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        chooseSavePath: vi.fn(() => filePick.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Choose exact download file"));

    await waitFor(() => expect(api.chooseSavePath).toHaveBeenCalledWith("manifest.json"));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      filePick.resolve("/tmp/stale-downloads/manifest.json");
      await filePick.promise;
    });

    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).toBeNull();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("does not surface blank exact-file picker failures after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const filePick = deferred<string | undefined>();
    const chooseSavePath = vi
      .fn()
      .mockResolvedValueOnce("/tmp/downloads/manifest.json")
      .mockImplementationOnce(() => filePick.promise);
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        chooseSavePath,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Choose exact download file"));
    await user.clear(screen.getByLabelText("Download destination"));
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() => expect(api.chooseSavePath).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      filePick.reject(new Error("Save picker unavailable."));
      await filePick.promise.catch(() => undefined);
    });

    expect(api.chooseSavePath).toHaveBeenNthCalledWith(1, "manifest.json");
    expect(api.chooseSavePath).toHaveBeenNthCalledWith(2, "manifest.json");
    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Download destination selection failed: Save picker unavailable."),
    ).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).toBeNull();
    expect(api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("surfaces exact-file picker failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        chooseSavePath: vi.fn(async () => {
          throw new Error("Save picker unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));
      await user.click(await screen.findByLabelText("Choose exact download file"));

      expect(
        await screen.findByText("Download destination selection failed: Save picker unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
      expect(screen.getByLabelText("Download destination")).toHaveValue("");
      expect(api.startDownload).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("reopens exact-file download picking from the selected file path", async () => {
    const chooseSavePath = vi
      .fn()
      .mockResolvedValueOnce("/tmp/downloads/manifest.json")
      .mockResolvedValueOnce("/tmp/downloads/manifest-copy.json");
    const { api } = await renderWithMockApi({ api: { chooseSavePath } });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await user.click(await screen.findByLabelText("Choose exact download file"));
    expect(screen.getByLabelText("Download destination")).toHaveValue(
      "/tmp/downloads/manifest.json",
    );

    await user.click(screen.getByLabelText("Choose exact download file"));

    expect(api.chooseSavePath).toHaveBeenNthCalledWith(1, "manifest.json");
    expect(api.chooseSavePath).toHaveBeenNthCalledWith(2, "/tmp/downloads/manifest.json");
    expect(screen.getByLabelText("Download destination")).toHaveValue(
      "/tmp/downloads/manifest-copy.json",
    );
  });

  it("uses the stored default download directory without prompting", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));

    await waitFor(() =>
      expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
    );
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/default-downloads",
        destinationKind: "directory",
        conflictPolicy: "ask",
      }),
    );
    expect(api.chooseDirectory).not.toHaveBeenCalled();
  });

  it("opens download options when the stored-default target check fails", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
      api: {
        localPathExists: vi.fn(async () => {
          throw new Error("Path probe unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));

      await waitFor(() =>
        expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
      );
      expect(
        await screen.findByText("Download target check failed: Path probe unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
      expect(screen.getByLabelText("Download destination")).toHaveValue("/tmp/default-downloads");
      expect(screen.getByLabelText("Local conflict policy")).toHaveValue("rename");
      expect(api.startDownload).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("surfaces stored-default download start failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
      api: {
        startDownload: vi.fn(async () => {
          throw new Error("Download queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));

      await waitFor(() =>
        expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
      );
      await waitFor(() =>
        expect(api.startDownload).toHaveBeenCalledWith({
          connectionId,
          bucket: "example-backups",
          keys: ["manifest.json"],
          prefixes: [],
          destination: "/tmp/default-downloads",
          destinationKind: "directory",
          conflictPolicy: "ask",
        }),
      );
      expect(
        await screen.findByText("Download start failed: Download queue unavailable."),
      ).toBeInTheDocument();
      expect(screen.queryByRole("dialog", { name: "Download dialog" })).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not quick-start stored-default downloads after active tab changes during target checks", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const targetExists = deferred<boolean>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
      api: {
        localPathExists: vi.fn(() => targetExists.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await waitFor(() =>
      expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      targetExists.resolve(false);
      await targetExists.promise;
    });

    expect(
      await screen.findByText(
        "Download selection changed. Select the items again to start a download.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Download dialog" })).not.toBeInTheDocument();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("probes stored root-directory downloads without a double slash", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/" },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));

    await waitFor(() => expect(api.localPathExists).toHaveBeenCalledWith("/manifest.json"));
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/",
        destinationKind: "directory",
        conflictPolicy: "ask",
      }),
    );
  });

  it("opens download options when a stored-default single-object target exists", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
      api: { localPathExists: vi.fn(async () => true) },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));

    expect(await screen.findByLabelText("Download destination")).toHaveValue(
      "/tmp/default-downloads",
    );
    expect(screen.getByLabelText("Local conflict policy")).toHaveValue("rename");
    expect(api.startDownload).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText("Local conflict policy"), "skip");
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/default-downloads",
        destinationKind: "directory",
        conflictPolicy: "skip",
      }),
    );
  });

  it("opens download options for stored-default batch downloads before choosing a policy", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.keyboard("{Control>}a{/Control}");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "manifest.json", "README.md"],
        }),
      ),
    );
    await user.click(screen.getByLabelText("Download"));

    expect(await screen.findByLabelText("Download destination")).toHaveValue(
      "/tmp/default-downloads",
    );
    expect(
      screen.getByText(/the total is still being discovered until enumeration finishes/u),
    ).toBeInTheDocument();
    expect(api.localPathExists).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText("Local conflict policy"), "skip");
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json", "README.md"],
        prefixes: ["configs/"],
        destination: "/tmp/default-downloads",
        destinationKind: "directory",
        conflictPolicy: "skip",
      }),
    );
  });

  it("opens download options when always-ask is enabled despite a stored default", async () => {
    const { api } = await renderWithMockApi({
      config: {
        defaultDownloadDirectory: "/tmp/default-downloads",
        alwaysAskDownloadDirectory: true,
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));

    expect(await screen.findByLabelText("Download destination")).toHaveValue(
      "/tmp/default-downloads",
    );
    expect(screen.getByLabelText("Always ask for download destination")).toBeChecked();
    expect(api.startDownload).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText("Always ask for download destination"));
    await user.selectOptions(screen.getByLabelText("Local conflict policy"), "skip");
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.setDownloadPreferences).toHaveBeenCalledWith("/tmp/default-downloads", false),
    );
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/default-downloads",
        destinationKind: "directory",
        conflictPolicy: "skip",
      }),
    );
  });

  it("edits tags and metadata from inspector dialogs", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Edit tags"));
    expect(await screen.findByText(/Tags are written in place/u)).toBeInTheDocument();
    expect(screen.getByText(/does not rewrite the object or change the ETag/u)).toBeInTheDocument();
    await user.clear(await screen.findByLabelText("Tags"));
    await user.type(screen.getByLabelText("Tags"), "env=stage\nteam=platform");
    await user.click(screen.getByLabelText("Save Tags"));

    await waitFor(() =>
      expect(api.startTagEdit).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        tags: { env: "stage", team: "platform" },
      }),
    );

    await user.click(screen.getByLabelText("Rewrite metadata"));
    expect(await screen.findByText(/no in-place API/u)).toBeInTheDocument();
    expect(screen.getByText(/CopyObject and MetadataDirective=REPLACE/u)).toBeInTheDocument();
    expect(screen.getByText(/creates a new version on versioned buckets/u)).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Content type"));
    await user.type(screen.getByLabelText("Content type"), "application/vnd.bucky+json");
    await user.type(
      screen.getByLabelText("Content disposition"),
      'attachment; filename="manifest.json"',
    );
    await user.type(screen.getByLabelText("Content encoding"), "gzip");
    await user.type(screen.getByLabelText("Cache control"), "max-age=3600");
    await user.clear(screen.getByLabelText("User metadata"));
    await user.type(screen.getByLabelText("User metadata"), "x-amz-meta-owner=ops");
    await user.click(screen.getByLabelText("Confirm metadata rewrite"));

    await waitFor(() =>
      expect(api.startMetadataRewrite).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        storageClass: "Standard",
        contentType: "application/vnd.bucky+json",
        contentDisposition: 'attachment; filename="manifest.json"',
        contentEncoding: "gzip",
        cacheControl: "max-age=3600",
        userMetadata: { owner: "ops" },
      }),
    );
  });

  it("omits storage class from metadata rewrites when object details omit it", async () => {
    const { api } = await renderWithMockApi({
      api: {
        headObject: vi.fn(async () => ({
          bucket: "example-backups",
          key: "manifest.json",
          escapedKey: "manifest.json",
          s3Uri: "s3://example-backups/manifest.json",
          size: 3481,
          contentType: "application/json",
          contentDisposition: "",
          contentEncoding: "",
          cacheControl: "",
          metadata: { owner: "ops" },
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Rewrite metadata"));
    fireEvent.change(await screen.findByLabelText("Content type"), {
      target: { value: "application/octet-stream" },
    });
    await user.click(screen.getByLabelText("Confirm metadata rewrite"));

    await waitFor(() => expect(api.startMetadataRewrite).toHaveBeenCalledOnce());
    expect(vi.mocked(api.startMetadataRewrite).mock.lastCall?.[0]).toEqual({
      connectionId,
      bucket: "example-backups",
      key: "manifest.json",
      contentType: "application/octet-stream",
      contentDisposition: undefined,
      contentEncoding: undefined,
      cacheControl: undefined,
      userMetadata: { owner: "ops" },
    });
  });

  it("blocks unchanged metadata rewrites before submit", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Rewrite metadata"));

    expect(await screen.findByText("No metadata changes were provided.")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm metadata rewrite")).toBeDisabled();
    await user.click(screen.getByLabelText("Confirm metadata rewrite"));
    expect(api.startMetadataRewrite).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText("Content type"));
    await user.type(screen.getByLabelText("Content type"), "application/vnd.bucky+json");

    expect(screen.queryByText("No metadata changes were provided.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Confirm metadata rewrite")).toBeEnabled();
  });

  it("surfaces metadata rewrite start failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        startMetadataRewrite: vi.fn(async () => {
          throw new Error("Metadata queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await user.click(screen.getByLabelText("Rewrite metadata"));
      expect(await screen.findByText(/no in-place API/u)).toBeInTheDocument();
      await user.clear(screen.getByLabelText("Content type"));
      await user.type(screen.getByLabelText("Content type"), "application/problem+json");
      await user.click(screen.getByLabelText("Confirm metadata rewrite"));

      await waitFor(() =>
        expect(api.startMetadataRewrite).toHaveBeenCalledWith({
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          storageClass: "Standard",
          contentType: "application/problem+json",
          contentDisposition: undefined,
          contentEncoding: undefined,
          cacheControl: undefined,
          userMetadata: { owner: "ops" },
        }),
      );
      expect(
        await screen.findByText("Metadata rewrite start failed: Metadata queue unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Metadata Rewrite" })).toBeInTheDocument();
      expect(screen.getByLabelText("Content type")).toHaveValue("application/problem+json");
      expect(screen.getByLabelText("Confirm metadata rewrite")).toBeEnabled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not open metadata rewrites after active tab changes during detail preflight", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const detailsResult = deferred<Awaited<ReturnType<BuckyApi["headObject"]>>>();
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
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.startMetadataRewrite).mockClear();
    vi.mocked(api.headObject).mockImplementationOnce(() => detailsResult.promise);

    await user.click(screen.getByLabelText("Rewrite metadata"));
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      detailsResult.resolve(makeManifestDetails());
      await detailsResult.promise;
    });

    expect(
      await screen.findByText(
        "Metadata rewrite selection changed. Select the object again to rewrite metadata.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Metadata Rewrite dialog" })).toBeNull();
    expect(api.startMetadataRewrite).not.toHaveBeenCalled();
  });

  it("does not start metadata rewrites from stale dialogs after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const primaryTab = initialState.tabs[0]!;
    const secondTab: BrowseTabState = {
      ...primaryTab,
      id: "tab_second" as TabId,
      prefix: "archive/",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
    };
    const switchedSnapshot = makeSnapshot({
      ...initialState,
      activeTabId: secondTab.id,
      tabs: [primaryTab, secondTab],
    });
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

    await user.click(screen.getByLabelText("Rewrite metadata"));
    const dialog = await screen.findByRole("dialog", { name: "Metadata Rewrite dialog" });
    await user.clear(within(dialog).getByLabelText("Content type"));
    await user.type(within(dialog).getByLabelText("Content type"), "application/problem+json");

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(dialog).getByLabelText("Confirm metadata rewrite"));

    expect(
      await screen.findByText(
        "Metadata rewrite selection changed. Select the object again to rewrite metadata.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Metadata Rewrite dialog" })).toBeNull();
    expect(api.startMetadataRewrite).not.toHaveBeenCalled();
  });

  it("does not surface metadata rewrite start failures after active tab changes during start", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const metadataStart = deferred<Awaited<ReturnType<BuckyApi["startMetadataRewrite"]>>>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        startMetadataRewrite: vi.fn(() => metadataStart.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Rewrite metadata"));
    const dialog = await screen.findByRole("dialog", { name: "Metadata Rewrite dialog" });
    await user.clear(within(dialog).getByLabelText("Content type"));
    await user.type(within(dialog).getByLabelText("Content type"), "application/problem+json");
    await user.click(within(dialog).getByLabelText("Confirm metadata rewrite"));

    await waitFor(() =>
      expect(api.startMetadataRewrite).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        storageClass: "Standard",
        contentType: "application/problem+json",
        contentDisposition: undefined,
        contentEncoding: undefined,
        cacheControl: undefined,
        userMetadata: { owner: "ops" },
      }),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      metadataStart.reject(new Error("Metadata queue unavailable."));
      await metadataStart.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText(
        "Metadata rewrite selection changed. Select the object again to rewrite metadata.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Metadata rewrite start failed: Metadata queue unavailable."),
    ).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Metadata Rewrite dialog" })).toBeNull();
  });

  it("treats reordered user metadata as unchanged before submit", async () => {
    const { api } = await renderWithMockApi({
      api: {
        headObject: vi.fn(async () => ({
          bucket: "example-backups",
          key: "manifest.json",
          escapedKey: "manifest.json",
          s3Uri: "s3://example-backups/manifest.json",
          size: 3481,
          storageClass: "Standard",
          contentType: "application/json",
          contentDisposition: "",
          contentEncoding: "",
          cacheControl: "",
          metadata: { owner: "ops", team: "platform" },
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Rewrite metadata"));
    fireEvent.change(await screen.findByLabelText("User metadata"), {
      target: { value: "team=platform\nowner=ops" },
    });

    expect(await screen.findByText("No metadata changes were provided.")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm metadata rewrite")).toBeDisabled();
    await user.click(screen.getByLabelText("Confirm metadata rewrite"));
    expect(api.startMetadataRewrite).not.toHaveBeenCalled();
  });

  it("treats normalized user metadata prefixes as unchanged before submit", async () => {
    const { api } = await renderWithMockApi({
      api: {
        headObject: vi.fn(async () => ({
          bucket: "example-backups",
          key: "manifest.json",
          escapedKey: "manifest.json",
          s3Uri: "s3://example-backups/manifest.json",
          size: 3481,
          storageClass: "Standard",
          contentType: "application/json",
          contentDisposition: "",
          contentEncoding: "",
          cacheControl: "",
          metadata: { owner: "ops" },
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Rewrite metadata"));
    fireEvent.change(await screen.findByLabelText("User metadata"), {
      target: { value: "x-amz-meta-owner=ops" },
    });

    expect(await screen.findByText("No metadata changes were provided.")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm metadata rewrite")).toBeDisabled();
    await user.click(screen.getByLabelText("Confirm metadata rewrite"));
    expect(api.startMetadataRewrite).not.toHaveBeenCalled();
  });

  it("allows metadata rewrites that clear existing metadata fields", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Rewrite metadata"));
    expect(await screen.findByText("No metadata changes were provided.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Content type"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("User metadata"), { target: { value: "" } });

    expect(screen.queryByText("No metadata changes were provided.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Confirm metadata rewrite")).toBeEnabled();
    await user.click(screen.getByLabelText("Confirm metadata rewrite"));

    await waitFor(() =>
      expect(api.startMetadataRewrite).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        storageClass: "Standard",
        contentType: undefined,
        contentDisposition: undefined,
        contentEncoding: undefined,
        cacheControl: undefined,
        userMetadata: {},
      }),
    );
  });

  it("blocks metadata rewrites with empty user metadata keys before submit", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Rewrite metadata"));
    fireEvent.change(await screen.findByLabelText("User metadata"), {
      target: { value: "=ops" },
    });

    expect(await screen.findByText("User metadata keys cannot be empty.")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm metadata rewrite")).toBeDisabled();
    await user.click(screen.getByLabelText("Confirm metadata rewrite"));
    expect(api.startMetadataRewrite).not.toHaveBeenCalled();
  });

  it("blocks metadata rewrites with duplicate user metadata keys before submit", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Rewrite metadata"));
    fireEvent.change(await screen.findByLabelText("User metadata"), {
      target: { value: "x-amz-meta-owner=ops\nOwner=platform" },
    });

    expect(
      await screen.findByText("User metadata keys are case-insensitive and must be unique."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm metadata rewrite")).toBeDisabled();
    await user.click(screen.getByLabelText("Confirm metadata rewrite"));
    expect(api.startMetadataRewrite).not.toHaveBeenCalled();
  });

  it("blocks tag edits that exceed the S3 object tag limit", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Edit tags"));
    fireEvent.change(await screen.findByLabelText("Tags"), {
      target: {
        value: Array.from({ length: 11 }, (_, index) => `key${index}=value`).join("\n"),
      },
    });

    expect(await screen.findByText(/at most 10 tags/u)).toBeInTheDocument();
    expect(screen.getByLabelText("Save Tags")).toBeDisabled();
    await user.click(screen.getByLabelText("Save Tags"));
    expect(api.startTagEdit).not.toHaveBeenCalled();
  });

  it("blocks tag edits with duplicate tag keys before submit", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Edit tags"));
    fireEvent.change(await screen.findByLabelText("Tags"), {
      target: { value: "Env=stage\nenv=prod" },
    });

    expect(
      await screen.findByText("Tag keys are case-insensitive and must be unique."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Save Tags")).toBeDisabled();
    await user.click(screen.getByLabelText("Save Tags"));
    expect(api.startTagEdit).not.toHaveBeenCalled();
  });

  it("blocks metadata rewrite for archive objects that require restore first", async () => {
    const { api } = await renderWithMockApi({
      api: {
        headObject: vi.fn(async () => ({
          bucket: "example-backups",
          key: "manifest.json",
          escapedKey: "manifest.json",
          s3Uri: "s3://example-backups/manifest.json",
          size: 3481,
          lastModified: "2026-06-05T03:15:00.000Z",
          etag: "3fb17d47-1",
          storageClass: "DEEP_ARCHIVE",
          contentType: "application/json",
          metadata: { owner: "ops" },
          detectedRegion: "us-east-1",
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Rewrite metadata"));

    expect(await screen.findByText(/restored first/u)).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm metadata rewrite")).toBeDisabled();
    await user.click(screen.getByLabelText("Confirm metadata rewrite"));
    expect(api.startMetadataRewrite).not.toHaveBeenCalled();
  });

  it("imports discovered connections and toggles diagnostics", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "aws:prod",
        source: "aws",
        profileName: "prod",
        displayName: "AWS prod",
        region: "us-east-1",
        hasSecret: true,
      },
    ]);

    await user.click(await screen.findByLabelText("New connection"));
    await user.click(await screen.findByLabelText("Import connections"));
    await user.click(await screen.findByLabelText("Import AWS prod"));

    expect(api.importConnection).toHaveBeenCalledWith("aws:prod");

    await user.click(screen.getByLabelText("Open diagnostics"));
    expect(api.setLayout).toHaveBeenLastCalledWith(
      expect.objectContaining({ diagnosticsOpen: true }),
    );
    expect(await screen.findByText("Only warnings are written.")).toBeInTheDocument();

    await user.click(screen.getByLabelText("Verbose logging"));

    expect(api.setVerboseLogging).toHaveBeenCalledWith(true);
    expect(await screen.findByText("Debug log lines are enabled.")).toBeInTheDocument();

    await user.click(screen.getByLabelText("Close diagnostics"));

    expect(api.setLayout).toHaveBeenLastCalledWith(
      expect.objectContaining({ diagnosticsOpen: false }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("complementary", { name: "Diagnostics" })).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText("Open diagnostics")).toBeInTheDocument();
  });

  it("does not restore stale active tabs after import connection snapshots", async () => {
    const initialState = makeState();
    const staleSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const baseConnection = staleSnapshot.config.connections[0]!;
    staleSnapshot.config.connections = [
      ...staleSnapshot.config.connections,
      {
        ...baseConnection,
        id: "conn_imported" as ConnectionId,
        displayName: "Imported Account",
        provider: "aws-s3",
        endpoint: "https://s3.amazonaws.com",
        region: "us-east-1",
        maskedAccessKeyId: "IMPO...TEST",
        pinnedBuckets: [],
        status: "unverified",
      },
    ];
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        importCandidates: vi.fn(async () => [
          {
            id: "aws:imported",
            source: "aws" as const,
            profileName: "imported",
            displayName: "Imported Account",
            region: "us-east-1",
            hasSecret: true,
          },
        ]),
        importConnection: vi.fn(async () => staleSnapshot),
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("New connection"));
    await user.click(await screen.findByLabelText("Import connections"));
    await user.click(await screen.findByLabelText("Import Imported Account"));

    expect(api.importConnection).toHaveBeenCalledWith("aws:imported");
    expect(await screen.findByLabelText("Select connection Imported Account")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });

  it("surfaces diagnostics open failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        setLayout: vi.fn(async () => {
          throw new Error("Layout store unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("Open diagnostics"));

      expect(api.setLayout).toHaveBeenCalledWith(
        expect.objectContaining({ diagnosticsOpen: true }),
      );
      await waitFor(() =>
        expect(
          screen.getAllByText("Open diagnostics failed: Layout store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(screen.queryByRole("complementary", { name: "Diagnostics" })).not.toBeInTheDocument();
      expect(screen.getByLabelText("Open diagnostics")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("surfaces diagnostics close failures without closing the panel", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      appState: makeState({}, { diagnosticsOpen: true }),
      api: {
        setLayout: vi.fn(async () => {
          throw new Error("Layout store unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      expect(await screen.findByRole("complementary", { name: "Diagnostics" })).toBeInTheDocument();

      await user.click(screen.getByLabelText("Close diagnostics"));

      expect(api.setLayout).toHaveBeenCalledWith(
        expect.objectContaining({ diagnosticsOpen: false }),
      );
      await waitFor(() =>
        expect(
          screen.getAllByText("Close diagnostics failed: Layout store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(screen.getByRole("complementary", { name: "Diagnostics" })).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("surfaces verbose logging toggle failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        setVerboseLogging: vi.fn(async () => {
          throw new Error("Logger settings unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("Open diagnostics"));
      expect(await screen.findByText("Only warnings are written.")).toBeInTheDocument();

      await user.click(screen.getByLabelText("Verbose logging"));

      expect(api.setVerboseLogging).toHaveBeenCalledWith(true);
      expect(
        await screen.findByText("Verbose logging update failed: Logger settings unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByLabelText("Verbose logging")).not.toBeChecked();
      expect(screen.getByText("Only warnings are written.")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not restore stale active tabs after verbose logging persistence", async () => {
    const staleSnapshot = makeActiveTabSwitchSnapshot(makeState({}, { diagnosticsOpen: true }));
    staleSnapshot.config.verboseLogging = true;
    const { api } = await renderWithMockApi({
      appState: makeState({}, { diagnosticsOpen: true }),
      api: {
        setVerboseLogging: vi.fn(async () => staleSnapshot),
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("Only warnings are written.")).toBeInTheDocument();

    await user.click(screen.getByLabelText("Verbose logging"));

    await waitFor(() => expect(api.setVerboseLogging).toHaveBeenCalledWith(true));
    expect(await screen.findByText("Debug log lines are enabled.")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });

  it("shows only masked material in import previews", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "aws:default",
        source: "aws",
        profileName: "default",
        displayName: "AWS default",
        endpoint: "https://s3.amazonaws.com/?X-Amz-Signature=RAW_IMPORT_SECRET",
        region: "us-east-1",
        maskedAccessKeyId: "AKIA...VIEW",
        hasSecret: true,
      },
    ]);

    await user.click(await screen.findByLabelText("New connection"));
    await user.click(await screen.findByLabelText("Import connections"));

    const candidateButton = await screen.findByRole("button", {
      name: "Import AWS default",
    });
    expect(within(candidateButton).getByText("AWS default")).toBeInTheDocument();
    expect(within(candidateButton).getByText("AKIA...VIEW")).toBeInTheDocument();
    expect(within(candidateButton).queryByText("aws")).not.toBeInTheDocument();
    expect(screen.queryByText(/RAW_IMPORT_SECRET/u)).not.toBeInTheDocument();
    expect(screen.queryByText(/X-Amz-Signature/u)).not.toBeInTheDocument();
  });

  it("surfaces import discovery failures without unhandled rejection", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    vi.mocked(api.importCandidates).mockRejectedValueOnce(new Error("Import scan failed."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("New connection"));
      await user.click(await screen.findByLabelText("Import connections"));

      const dialog = await screen.findByRole("dialog", { name: "New Connection dialog" });
      expect(
        await within(dialog).findByText("Import discovery failed: Import scan failed."),
      ).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("surfaces import submission failures without clearing the candidate list", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "aws:prod",
        source: "aws",
        profileName: "prod",
        displayName: "AWS prod",
        region: "us-east-1",
        hasSecret: true,
      },
    ]);
    vi.mocked(api.importConnection).mockRejectedValueOnce(new Error("Import write failed."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("New connection"));
      await user.click(await screen.findByLabelText("Import connections"));
      await user.click(await screen.findByLabelText("Import AWS prod"));

      const dialog = await screen.findByRole("dialog", { name: "New Connection dialog" });
      expect(
        await within(dialog).findByText("Import failed: Import write failed."),
      ).toBeInTheDocument();
      expect(within(dialog).getByLabelText("Import AWS prod")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("requires explicit acceptance before importing HTTP connections with secrets", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "rclone:local",
        source: "rclone",
        profileName: "local",
        displayName: "Local object store",
        endpoint:
          "HTTP://AKIA_IMPORT:RAW_IMPORT_SECRET@127.0.0.1:9000/private?X-Amz-Signature=RAW_IMPORT_SIGNATURE&safe=1",
        hasSecret: true,
      },
    ]);

    await user.click(await screen.findByLabelText("New connection"));
    await user.click(await screen.findByLabelText("Import connections"));
    await user.click(await screen.findByLabelText("Import Local object store"));

    expect(
      await screen.findByText(/Local object store uses an unencrypted HTTP endpoint/u),
    ).toBeInTheDocument();
    expect(screen.getByText(/X-Amz-Signature=\[REDACTED\]/u)).toBeInTheDocument();
    expect(screen.getByText(/safe=1/u)).toBeInTheDocument();
    expect(screen.queryByText(/AKIA_IMPORT/u)).not.toBeInTheDocument();
    expect(screen.queryByText(/RAW_IMPORT_SECRET/u)).not.toBeInTheDocument();
    expect(screen.queryByText(/RAW_IMPORT_SIGNATURE/u)).not.toBeInTheDocument();
    expect(api.importConnection).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText("Accept HTTP import warning"));

    await waitFor(() => expect(api.importConnection).toHaveBeenCalledWith("rclone:local", true));
  });

  it("redacts credential query values in HTTP import warning endpoints", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "rclone:query-secrets",
        source: "rclone",
        profileName: "query-secrets",
        displayName: "Query secret import",
        endpoint:
          "http://127.0.0.1:9000/private?X-Amz-Credential=RAW_CREDENTIAL&accessKey=RAW_ACCESS&session_token=RAW_TOKEN&Authorization=RAW_AUTH&safe=visible",
        hasSecret: true,
        requiresHttpWarning: true,
      },
    ]);

    await user.click(await screen.findByLabelText("New connection"));
    await user.click(await screen.findByLabelText("Import connections"));
    await user.click(await screen.findByLabelText("Import Query secret import"));

    expect(
      await screen.findByText(/Query secret import uses an unencrypted HTTP endpoint/u),
    ).toBeInTheDocument();
    expect(screen.getByText(/X-Amz-Credential=\[REDACTED\]/u)).toBeInTheDocument();
    expect(screen.getByText(/accessKey=\[REDACTED\]/u)).toBeInTheDocument();
    expect(screen.getByText(/session_token=\[REDACTED\]/u)).toBeInTheDocument();
    expect(screen.getByText(/Authorization=\[REDACTED\]/u)).toBeInTheDocument();
    expect(screen.getByText(/safe=visible/u)).toBeInTheDocument();
    expect(screen.queryByText(/RAW_CREDENTIAL|RAW_ACCESS|RAW_TOKEN|RAW_AUTH/u)).toBeNull();
    expect(api.importConnection).not.toHaveBeenCalled();
  });

  it("redacts malformed HTTP import warning endpoints", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "aws:malformed",
        source: "aws",
        profileName: "malformed",
        displayName: "Malformed import",
        endpoint:
          "http://AKIA_BAD:RAW_BAD_SECRET@bad host/path?access_key_id=AKIA_RAW&secret=RAW_QUERY_SECRET",
        hasSecret: true,
        requiresHttpWarning: true,
      },
    ]);

    await user.click(await screen.findByLabelText("New connection"));
    await user.click(await screen.findByLabelText("Import connections"));
    await user.click(await screen.findByLabelText("Import Malformed import"));

    expect(
      await screen.findByText(/Malformed import uses an unencrypted HTTP endpoint/u),
    ).toBeInTheDocument();
    expect(screen.getByText(/http:\/\/\[REDACTED\]@bad host/u)).toBeInTheDocument();
    expect(screen.getByText(/access_key_id=\[REDACTED\]/u)).toBeInTheDocument();
    expect(screen.getByText(/secret=\[REDACTED\]/u)).toBeInTheDocument();
    expect(screen.queryByText(/AKIA_BAD|RAW_BAD_SECRET|AKIA_RAW|RAW_QUERY_SECRET/u)).toBeNull();
    expect(api.importConnection).not.toHaveBeenCalled();
  });

  it("redacts username-only HTTP import warning endpoints", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "aws:userinfo",
        source: "aws",
        profileName: "userinfo",
        displayName: "Userinfo import",
        endpoint: "http://AKIA_USERNAME@127.0.0.1:9000/private?safe=1",
        hasSecret: true,
        requiresHttpWarning: true,
      },
    ]);

    await user.click(await screen.findByLabelText("New connection"));
    await user.click(await screen.findByLabelText("Import connections"));
    await user.click(await screen.findByLabelText("Import Userinfo import"));

    expect(
      await screen.findByText(/Userinfo import uses an unencrypted HTTP endpoint/u),
    ).toBeInTheDocument();
    expect(screen.getByText(/http:\/\/\[REDACTED\]@127\.0\.0\.1:9000/u)).toBeInTheDocument();
    expect(screen.getByText(/safe=1/u)).toBeInTheDocument();
    expect(screen.queryByText(/AKIA_USERNAME/u)).not.toBeInTheDocument();
    expect(api.importConnection).not.toHaveBeenCalled();
  });

  it("keeps HTTP import warning endpoints blank when import metadata omits them", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "aws:blank",
        source: "aws",
        profileName: "blank",
        displayName: "Blank endpoint import",
        endpoint: "   ",
        hasSecret: true,
        requiresHttpWarning: true,
      },
    ]);

    await user.click(await screen.findByLabelText("New connection"));
    await user.click(await screen.findByLabelText("Import connections"));
    await user.click(await screen.findByLabelText("Import Blank endpoint import"));

    expect(
      await screen.findByText(/Blank endpoint import uses an unencrypted HTTP endpoint/u),
    ).toBeInTheDocument();
    const summary = document.querySelector(".result-summary");
    expect(summary).toBeInstanceOf(HTMLElement);
    expect(
      within(summary as HTMLElement).getByText("Endpoint").nextElementSibling,
    ).toHaveTextContent("");
    expect(screen.queryByText("undefined")).not.toBeInTheDocument();
    expect(api.importConnection).not.toHaveBeenCalled();
  });

  it("shows redacted diagnostic transport details", async () => {
    const diagnostic: DiagnosticEntry = {
      id: "diag_1",
      at: "2026-06-06T00:00:00.000Z",
      connectionId,
      bucket: "example-backups",
      operation: "list-prefix",
      endpoint: "https://s3.amazonaws.com",
      region: "us-east-1",
      httpStatus: 403,
      providerRequestId: "REQ123",
      retryCount: 2,
      durationMs: 184,
      message: "The provider denied list prefix.",
      raw: '{"Authorization":"[REDACTED]","X-Amz-Signature":"[REDACTED]"}',
    };
    await renderWithMockApi({
      appState: makeState({}, { diagnosticsOpen: true }),
      diagnostics: [diagnostic],
    });

    const panel = await screen.findByRole("complementary", { name: "Diagnostics" });
    const diagnostics = within(panel);
    const entries = diagnostics.getByRole("list", { name: "Diagnostic entries" });
    expect(within(entries).getAllByRole("listitem")).toHaveLength(1);
    expect(diagnostics.getByText("list-prefix")).toBeInTheDocument();
    expect(diagnostics.getByText("The provider denied list prefix.")).toBeInTheDocument();
    expect(diagnostics.getByText("https://s3.amazonaws.com")).toBeInTheDocument();
    expect(diagnostics.getByText("us-east-1")).toBeInTheDocument();
    expect(diagnostics.getByText("403")).toBeInTheDocument();
    expect(diagnostics.getByText("REQ123")).toBeInTheDocument();
    expect(diagnostics.getByText("184 ms")).toBeInTheDocument();
    expect(diagnostics.getByText("2")).toBeInTheDocument();
    expect(diagnostics.getByText(/X-Amz-Signature/u)).toBeInTheDocument();
    expect(diagnostics.queryByText(/super-secret/u)).not.toBeInTheDocument();
  });

  it("updates open diagnostics when snapshot events arrive", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState({}, { diagnosticsOpen: true });
    await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    await screen.findByRole("complementary", { name: "Diagnostics" });
    expect(screen.queryByText("Live provider failure.")).not.toBeInTheDocument();

    const nextSnapshot = makeSnapshot(initialState);
    nextSnapshot.diagnostics = [
      {
        id: "diag_live",
        at: "2026-06-06T00:00:01.000Z",
        connectionId,
        bucket: "example-backups",
        operation: "head-object",
        endpoint: "https://s3.amazonaws.com",
        region: "us-east-1",
        httpStatus: 404,
        providerRequestId: "REQ456",
        retryCount: 1,
        durationMs: 72,
        message: "Live provider failure.",
        raw: '{"secretAccessKey":"[REDACTED]"}',
      },
    ];

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(nextSnapshot);
    });

    const panel = await screen.findByRole("complementary", { name: "Diagnostics" });
    const diagnostics = within(panel);
    expect(diagnostics.getByText("head-object")).toBeInTheDocument();
    expect(diagnostics.getByText("Live provider failure.")).toBeInTheDocument();
    expect(diagnostics.getByText("404")).toBeInTheDocument();
    expect(diagnostics.getByText("REQ456")).toBeInTheDocument();
    expect(diagnostics.getByText("72 ms")).toBeInTheDocument();
    expect(diagnostics.queryByText(/RAW_SECRET/u)).not.toBeInTheDocument();
  });

  it("disables connection import when host config sources are unavailable", async () => {
    const { api } = await renderWithMockApi({
      capabilities: {
        importAwsReadable: false,
        importRcloneReadable: false,
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("New connection"));
    const importButton = await screen.findByLabelText("Import connections");

    expect(importButton).toBeDisabled();
    expect(importButton).toHaveTextContent("Import unavailable");
    expect(
      screen.getByText("AWS CLI and rclone import files are unreadable or absent in this runtime."),
    ).toBeInTheDocument();

    await user.click(importButton);

    expect(api.importCandidates).not.toHaveBeenCalled();
  });

  it("keeps unavailable import guidance scoped to the new connection dialog", async () => {
    const { api } = await renderWithMockApi({
      capabilities: {
        importAwsReadable: false,
        importRcloneReadable: false,
        warnings: [
          "AWS CLI import files are unreadable or absent.",
          "rclone import file is unreadable or absent.",
        ],
      },
    });
    const user = userEvent.setup();
    const importUnavailable =
      "AWS CLI and rclone import files are unreadable or absent in this runtime.";

    expect(screen.queryByText(importUnavailable)).not.toBeInTheDocument();
    expect(document.querySelector(".warning-stack")).toBeNull();

    await user.click(await screen.findByLabelText("New connection"));

    const dialog = await screen.findByRole("dialog", { name: "New Connection dialog" });
    expect(within(dialog).getByText(importUnavailable)).toBeInTheDocument();
    expect(document.querySelector(".warning-stack")).toBeNull();

    await user.click(within(dialog).getByLabelText("Close dialog"));

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "New Connection dialog" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(importUnavailable)).not.toBeInTheDocument();
    expect(api.importCandidates).not.toHaveBeenCalled();
  });

  it("submits direct S3 path jumps through the path bar", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.type(screen.getByLabelText("Path or S3 URI"), "configs/{Enter}");

    await waitFor(() =>
      expect(api.directJump).toHaveBeenCalledWith(connectionId, "example-backups", "configs/"),
    );
    expect(api.updateTab).toHaveBeenLastCalledWith(
      expect.objectContaining({ prefix: "configs/", selectedKeys: [] }),
    );
  });

  it("preserves existing history when direct path jumps stay on the current prefix", async () => {
    const historyBack = [{ connectionId, bucket: "example-backups", prefix: "" }];
    const historyForward = [{ connectionId, bucket: "example-backups", prefix: "archive/" }];
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "configs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "configs/",
        rows: [
          {
            id: "object:configs/app.json",
            type: "object" as const,
            key: "configs/app.json",
            displayName: "app.json",
            size: 100,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({
      state: {
        prefix: "configs/",
        historyBack,
        historyForward,
      },
      api: { directJump },
    });
    const user = userEvent.setup();
    const pathInput = await screen.findByLabelText("Path or S3 URI");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();

    expect(pathInput).toHaveValue("configs/");
    await user.clear(pathInput);
    await user.type(pathInput, "configs/{Enter}");

    await waitFor(() =>
      expect(directJump).toHaveBeenCalledWith(connectionId, "example-backups", "configs/"),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "configs/",
          historyBack,
          historyForward,
          selectedKeys: [],
          loaded: true,
        }),
      ),
    );
    const nextTab = vi.mocked(api.updateTab).mock.lastCall?.[0];
    expect(nextTab?.historyBack).toHaveLength(1);
    expect(nextTab?.historyForward).toHaveLength(1);
    expect(screen.getByLabelText("Back")).toBeEnabled();
    expect(screen.getByLabelText("Forward")).toBeEnabled();
    expect(await screen.findByText("app.json")).toBeInTheDocument();
  });

  it("initializes empty history for same-prefix direct path jumps without restored history", async () => {
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "configs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "configs/",
        rows: [
          {
            id: "object:configs/app.json",
            type: "object" as const,
            key: "configs/app.json",
            displayName: "app.json",
            size: 100,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({
      state: {
        prefix: "configs/",
      },
      api: { directJump },
    });
    const user = userEvent.setup();
    const pathInput = await screen.findByLabelText("Path or S3 URI");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();

    await user.clear(pathInput);
    await user.type(pathInput, "configs/{Enter}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "configs/",
          historyBack: [],
          historyForward: [],
          selectedKeys: [],
          loaded: true,
        }),
      ),
    );
    expect(screen.getByLabelText("Back")).toBeDisabled();
    expect(screen.getByLabelText("Forward")).toBeDisabled();
    expect(await screen.findByText("app.json")).toBeInTheDocument();
  });

  it("handles direct path jumps that resolve without listing rows", async () => {
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "configs/",
      treatedAs: "prefix" as const,
    }));
    const { api } = await renderWithMockApi({ api: { directJump } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    const pathInput = screen.getByLabelText("Path or S3 URI");
    await user.clear(pathInput);
    await user.type(pathInput, "configs/{Enter}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "example-backups",
          prefix: "configs/",
          selectedKeys: [],
          selectedRowIds: [],
          loaded: true,
        }),
      ),
    );
    expect(await screen.findByText("Path resolved.")).toBeInTheDocument();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
  });

  it("shows a resolving status while direct path jumps are running", async () => {
    const gate = deferred<Awaited<ReturnType<BuckyApi["directJump"]>>>();
    const directJump = vi.fn(() => gate.promise);
    const { api } = await renderWithMockApi({ api: { directJump } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.type(screen.getByLabelText("Path or S3 URI"), "configs/{Enter}");

    expect(await screen.findByText("Resolving path.")).toBeInTheDocument();

    gate.resolve({
      bucket: "example-backups",
      prefix: "configs/",
      treatedAs: "prefix",
      rows: {
        bucket: "example-backups",
        prefix: "configs/",
        rows: [
          {
            id: "object:configs/app.json",
            type: "object" as const,
            key: "configs/app.json",
            displayName: "app.json",
            size: 100,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ prefix: "configs/" }),
      ),
    );
    expect(await screen.findByText("app.json")).toBeInTheDocument();
  });

  it("ignores stale direct path jump responses from older submits", async () => {
    type DirectJumpResult = Awaited<ReturnType<BuckyApi["directJump"]>>;
    const configsJump = deferred<DirectJumpResult>();
    const logsJump = deferred<DirectJumpResult>();
    const directJump = vi.fn((_connection, _bucket, path) => {
      if (path === "configs/") {
        return configsJump.promise;
      }
      if (path === "logs/") {
        return logsJump.promise;
      }
      throw new Error(`Unexpected path ${path}`);
    });
    const { api } = await renderWithMockApi({ api: { directJump } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    const pathInput = screen.getByLabelText("Path or S3 URI");
    await user.type(pathInput, "configs/{Enter}");
    await waitFor(() =>
      expect(directJump).toHaveBeenCalledWith(connectionId, "example-backups", "configs/"),
    );
    await user.clear(pathInput);
    await user.type(pathInput, "logs/{Enter}");

    logsJump.resolve({
      bucket: "example-backups",
      prefix: "logs/",
      treatedAs: "prefix",
      rows: {
        bucket: "example-backups",
        prefix: "logs/",
        rows: [
          {
            id: "object:logs/run.log",
            type: "object" as const,
            key: "logs/run.log",
            displayName: "run.log",
            size: 32,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    });

    expect(await screen.findByText("run.log")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalledTimes(1));

    configsJump.resolve({
      bucket: "example-backups",
      prefix: "configs/",
      treatedAs: "prefix",
      rows: {
        bucket: "example-backups",
        prefix: "configs/",
        rows: [
          {
            id: "object:configs/app.json",
            type: "object" as const,
            key: "configs/app.json",
            displayName: "app.json",
            size: 100,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    });
    await Promise.resolve();

    expect(api.updateTab).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("app.json")).not.toBeInTheDocument();
    expect(screen.getByText("run.log")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
  });

  it("does not apply direct path jumps after active tab changes during resolution", async () => {
    const pathJump = deferred<Awaited<ReturnType<BuckyApi["directJump"]>>>();
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const directJump = vi.fn(() => pathJump.promise);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        directJump,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");

    await waitFor(() =>
      expect(directJump).toHaveBeenCalledWith(connectionId, "example-backups", "logs/"),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      pathJump.resolve({
        bucket: "example-backups",
        prefix: "logs/",
        treatedAs: "prefix" as const,
        rows: {
          bucket: "example-backups",
          prefix: "logs/",
          rows: [
            {
              id: "object:logs/run.log",
              type: "object" as const,
              key: "logs/run.log",
              displayName: "run.log",
              size: 32,
            },
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        },
      });
      await pathJump.promise;
    });

    expect(
      await screen.findByText("Path context changed. Submit the path again to continue."),
    ).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByText("run.log")).not.toBeInTheDocument();
  });

  it("does not render direct path rows after active tab changes during persistence", async () => {
    const pathUpdate = deferred<AppState>();
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "logs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "logs/",
        rows: [
          {
            id: "object:logs/run.log",
            type: "object" as const,
            key: "logs/run.log",
            displayName: "run.log",
            size: 32,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        directJump,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => pathUpdate.promise);

    await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ prefix: "logs/", loaded: true }),
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      pathUpdate.resolve({
        ...initialState,
        tabs: [
          {
            ...initialState.tabs[0]!,
            prefix: "logs/",
            loaded: true,
            selectedKeys: [],
            selectedRowIds: [],
            historyBack: [
              {
                connectionId,
                bucket: "example-backups",
                prefix: "",
              },
            ],
            historyForward: [],
          },
        ],
      });
      await pathUpdate.promise;
    });

    expect(
      await screen.findByText("Path context changed. Submit the path again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByText("run.log")).not.toBeInTheDocument();
  });

  it("ignores stale prefix refresh responses after a direct path jump", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const refreshGate = deferred<ListPrefixResult>();
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "logs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "logs/",
        rows: [
          {
            id: "object:logs/run.log",
            type: "object" as const,
            key: "logs/run.log",
            displayName: "run.log",
            size: 32,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({ api: { directJump } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.listPrefix).mockImplementationOnce(() => refreshGate.promise);
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(api.listPrefix).toHaveBeenCalledTimes(1));
    await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");

    expect(await screen.findByText("run.log")).toBeInTheDocument();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ prefix: "logs/" })),
    );
    refreshGate.resolve({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:stale-refresh.txt",
          type: "object" as const,
          key: "stale-refresh.txt",
          displayName: "stale-refresh.txt",
          size: 99,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "Stale refresh complete.",
    });
    await Promise.resolve();

    expect(screen.queryByText("stale-refresh.txt")).not.toBeInTheDocument();
    expect(screen.getByText("run.log")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
  });

  it("ignores manual refresh rows after active tab snapshot changes", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const refreshGate = deferred<ListPrefixResult>();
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

    await screen.findByText("manifest.json");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.listPrefix).mockImplementationOnce(() => refreshGate.promise);
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => expect(api.listPrefix).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      refreshGate.resolve({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:late-refresh.txt",
            type: "object",
            key: "late-refresh.txt",
            displayName: "late-refresh.txt",
            size: 99,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "Late refresh complete.",
      });
      await refreshGate.promise;
    });

    expect(
      await screen.findByText("Prefix context changed. Refresh again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByText("late-refresh.txt")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(api.updateTab).not.toHaveBeenCalled();
  });

  it("surfaces failed direct path jumps without clearing the current listing", async () => {
    const pathError: NormalizedError = {
      category: "access-denied",
      title: "Permission denied",
      message: "The provider denied direct jump.",
      hint: "Check that the credentials allow this path.",
    };
    const directJump = vi
      .fn()
      .mockRejectedValueOnce(pathError)
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "configs/",
        treatedAs: "prefix" as const,
        rows: {
          bucket: "example-backups",
          prefix: "configs/",
          rows: [
            {
              id: "object:configs/app.json",
              type: "object" as const,
              key: "configs/app.json",
              displayName: "app.json",
              size: 100,
            },
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        },
      });
    const { api } = await renderWithMockApi({
      api: {
        directJump,
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    const pathInput = screen.getByLabelText("Path or S3 URI");

    await user.type(pathInput, "restricted/{Enter}");

    expect(await screen.findAllByText("The provider denied direct jump.")).toHaveLength(2);
    let bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("error")).toBeInTheDocument();
    expect(within(bucketButton).getByText("The provider denied direct jump.")).toBeInTheDocument();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();

    await user.clear(pathInput);
    await user.type(pathInput, "configs/{Enter}");

    expect(await screen.findByText("app.json")).toBeInTheDocument();
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("verified")).toBeInTheDocument();
    expect(
      within(bucketButton).queryByText("The provider denied direct jump."),
    ).not.toBeInTheDocument();
    expect(directJump).toHaveBeenCalledTimes(2);
  });

  it("marks the current bucket errored for malformed S3 path failures", async () => {
    const directJump = vi.fn().mockRejectedValue("provider transport closed");
    const { api } = await renderWithMockApi({
      api: {
        directJump,
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    await user.type(screen.getByLabelText("Path or S3 URI"), "s3:///restricted{Enter}");

    expect(await screen.findByText("Path jump failed.")).toBeInTheDocument();
    expect(directJump).toHaveBeenCalledWith(connectionId, "example-backups", "s3:///restricted");
    const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(within(bucketButton).getByText("error")).toBeInTheDocument();
    expect(within(bucketButton).queryByText("Path jump failed.")).not.toBeInTheDocument();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
  });

  it("surfaces direct path persistence failures without applying resolved rows", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "logs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "logs/",
        rows: [
          {
            id: "object:logs/run.log",
            type: "object" as const,
            key: "logs/run.log",
            displayName: "run.log",
            size: 32,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({ api: { directJump } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            prefix: "logs/",
            loaded: true,
          }),
        ),
      );
      expect(
        screen.getAllByText("Path update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(screen.queryByText("run.log")).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("navigates to the parent prefix from the toolbar Up button", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.prefix}item.json`,
          type: "object" as const,
          key: `${request.prefix}item.json`,
          displayName: "item.json",
          size: 128,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const state = makeState({
      prefix: "configs/database/",
      selectedKeys: ["configs/database/item.json"],
      sort: { column: "name", direction: "desc", complete: true },
      loaded: true,
    });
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

  it("surfaces toolbar Up persistence failures without loading the parent prefix", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.prefix}item.json`,
          type: "object" as const,
          key: `${request.prefix}item.json`,
          displayName: "item.json",
          size: 128,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const state = makeState({
      prefix: "configs/database/",
      selectedKeys: ["configs/database/item.json"],
      sort: { column: "name", direction: "desc", complete: true },
      loaded: true,
    });
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();
    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({ prefix: "configs/database/" }),
      ),
    );
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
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
      expect(
        screen.getAllByText("Navigation update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/database/");
      expect(listPrefix).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not load parent prefixes after active tab changes during navigation persistence", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const navigationUpdate = deferred<AppState>();
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.prefix}item.json`,
          type: "object" as const,
          key: `${request.prefix}item.json`,
          displayName: `${request.prefix || "root-"}item.json`,
          size: 128,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const state = makeState({
      prefix: "configs/database/",
      selectedKeys: ["configs/database/item.json"],
      sort: { column: "name", direction: "desc", complete: true },
      loaded: true,
    });
    const switchedSnapshot = makeActiveTabSwitchSnapshot(state);
    const targetState: AppState = {
      ...state,
      tabs: [
        {
          ...state.tabs[0]!,
          prefix: "configs/",
          sort: undefined,
          selectedKeys: [],
          selectedRowIds: [],
          loaded: false,
          historyBack: [
            {
              connectionId,
              bucket: "example-backups",
              prefix: "configs/database/",
            },
          ],
          historyForward: [],
        },
      ],
    };
    const { api } = await renderWithMockApi({
      appState: state,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({ prefix: "configs/database/" }),
      ),
    );
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => navigationUpdate.promise);
    listPrefix.mockClear();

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
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      navigationUpdate.resolve(targetState);
      await navigationUpdate.promise;
    });

    expect(
      await screen.findByText("Navigation context changed. Repeat the navigation to continue."),
    ).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.queryByText("configs/item.json")).not.toBeInTheDocument();
  });

  it("does not render parent prefix rows after active tab changes during navigation load", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const parentPrefix = deferred<Awaited<ReturnType<BuckyApi["listPrefix"]>>>();
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.prefix === "configs/") {
        return parentPrefix.promise;
      }
      return {
        bucket: request.bucket,
        prefix: request.prefix,
        rows: [
          {
            id: `object:${request.prefix}database-item.json`,
            type: "object" as const,
            key: `${request.prefix}database-item.json`,
            displayName: "database-item.json",
            size: 128,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      };
    });
    const state = makeState({
      prefix: "configs/database/",
      selectedKeys: ["configs/database/database-item.json"],
      sort: { column: "name", direction: "desc", complete: true },
      loaded: true,
    });
    const switchedSnapshot = makeActiveTabSwitchSnapshot(state);
    const { api } = await renderWithMockApi({
      appState: state,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({ prefix: "configs/database/" }),
      ),
    );
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    await user.click(screen.getByLabelText("Up"));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(expect.objectContaining({ prefix: "configs/" })),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      parentPrefix.resolve({
        bucket: "example-backups",
        prefix: "configs/",
        rows: [
          {
            id: "object:configs/parent-item.json",
            type: "object" as const,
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
    expect(screen.queryByText("parent-item.json")).not.toBeInTheDocument();
  });

  it("tracks prefix history for toolbar Back and Forward navigation", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows:
        request.prefix === ""
          ? [
              {
                id: "prefix:configs/",
                type: "prefix" as const,
                key: "configs/",
                displayName: "configs",
              },
            ]
          : [
              {
                id: `object:${request.prefix}item.json`,
                type: "object" as const,
                key: `${request.prefix}item.json`,
                displayName: "item.json",
                size: 128,
              },
            ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("configs");
    expect(screen.getByLabelText("Back")).toBeDisabled();
    expect(screen.getByLabelText("Forward")).toBeDisabled();

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    await user.dblClick(screen.getByText("configs"));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "configs/",
          historyBack: [
            expect.objectContaining({
              connectionId,
              bucket: "example-backups",
              prefix: "",
            }),
          ],
          historyForward: [],
        }),
      ),
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
    expect(screen.getByLabelText("Back")).toBeEnabled();
    expect(screen.getByLabelText("Forward")).toBeDisabled();

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    await user.click(screen.getByLabelText("Back"));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "" })),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "",
          historyBack: [],
          historyForward: [
            expect.objectContaining({
              connectionId,
              bucket: "example-backups",
              prefix: "configs/",
            }),
          ],
        }),
      ),
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    expect(screen.getByLabelText("Back")).toBeDisabled();
    expect(screen.getByLabelText("Forward")).toBeEnabled();

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    await user.click(screen.getByLabelText("Forward"));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "configs/",
          historyBack: [
            expect.objectContaining({
              connectionId,
              bucket: "example-backups",
              prefix: "",
            }),
          ],
          historyForward: [],
        }),
      ),
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
  });

  it("tracks prefix history from mouse back and forward buttons", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows:
        request.prefix === ""
          ? [
              {
                id: "prefix:configs/",
                type: "prefix" as const,
                key: "configs/",
                displayName: "configs",
              },
            ]
          : [
              {
                id: `object:${request.prefix}item.json`,
                type: "object" as const,
                key: `${request.prefix}item.json`,
                displayName: "item.json",
                size: 128,
              },
            ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("configs");
    await user.dblClick(screen.getByText("configs"));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ prefix: "configs/", loaded: true }),
      ),
    );

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    fireEvent.mouseDown(window, { button: 3 });
    fireEvent.mouseUp(window, { button: 3 });

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "" })),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "",
          historyBack: [],
          historyForward: [
            expect.objectContaining({
              connectionId,
              bucket: "example-backups",
              prefix: "configs/",
            }),
          ],
        }),
      ),
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    fireEvent.mouseDown(window, { button: 4 });
    fireEvent.mouseUp(window, { button: 4 });

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "configs/",
          historyBack: [
            expect.objectContaining({
              connectionId,
              bucket: "example-backups",
              prefix: "",
            }),
          ],
          historyForward: [],
        }),
      ),
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
  });

  it("ignores duplicate mouse history events from the same hardware button", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows:
        request.prefix === ""
          ? [
              {
                id: "prefix:configs/",
                type: "prefix" as const,
                key: "configs/",
                displayName: "configs",
              },
            ]
          : [
              {
                id: `object:${request.prefix}item.json`,
                type: "object" as const,
                key: `${request.prefix}item.json`,
                displayName: "item.json",
                size: 128,
              },
            ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("configs");
    await user.dblClick(screen.getByText("configs"));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })),
    );

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    const mouseUp = new MouseEvent("mouseup", { button: 3, bubbles: true });
    const duplicateAuxClick = new MouseEvent("auxclick", { button: 3, bubbles: true });
    Object.defineProperty(mouseUp, "timeStamp", { configurable: true, value: 1_000 });
    Object.defineProperty(duplicateAuxClick, "timeStamp", { configurable: true, value: 1_005 });

    fireEvent(window, mouseUp);
    fireEvent(window, duplicateAuxClick);

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "" })),
    );
    expect(listPrefix).toHaveBeenCalledTimes(1);
    const historyUpdates = vi
      .mocked(api.updateTab)
      .mock.calls.filter(([tab]) => tab.prefix === "" && tab.loaded === false);
    expect(historyUpdates).toHaveLength(1);
    await waitFor(() => expect(screen.getByLabelText("Path or S3 URI")).toHaveValue(""));
  });

  it("ignores mouse history navigation while an object preview is open", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows:
        request.prefix === ""
          ? [
              {
                id: "prefix:configs/",
                type: "prefix" as const,
                key: "configs/",
                displayName: "configs",
              },
            ]
          : [
              {
                id: `object:${request.prefix}item.json`,
                type: "object" as const,
                key: `${request.prefix}item.json`,
                displayName: "item.json",
                size: 128,
                contentType: "application/json",
              },
            ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("configs");
    await user.dblClick(screen.getByText("configs"));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })),
    );
    const objectList = screen.getByLabelText("Object list");
    await user.click(await screen.findByText("item.json"));
    await objectList.focus();
    await user.keyboard(" ");
    expect(await screen.findByRole("dialog", { name: "Object preview" })).toBeInTheDocument();

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    fireEvent.mouseDown(window, { button: 3 });
    fireEvent.mouseUp(window, { button: 3 });

    await nextTick();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
    expect(listPrefix).not.toHaveBeenCalled();
    expect(api.updateTab).not.toHaveBeenCalledWith(
      expect.objectContaining({
        prefix: "",
      }),
    );
  });

  it("surfaces toolbar Back persistence failures without loading the history prefix", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows:
        request.prefix === "configs/"
          ? [
              {
                id: "object:configs/item.json",
                type: "object" as const,
                key: "configs/item.json",
                displayName: "item.json",
                size: 128,
              },
            ]
          : [
              {
                id: "object:root-item.json",
                type: "object" as const,
                key: "root-item.json",
                displayName: "root-item.json",
                size: 256,
              },
            ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const state = makeState({
      prefix: "configs/",
      historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
      historyForward: [],
      selectedKeys: ["configs/item.json"],
      sort: { column: "name", direction: "desc", complete: true },
      loaded: true,
    });
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();
    await screen.findByText("item.json");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByLabelText("Back"));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            prefix: "",
            historyBack: [],
            historyForward: [
              expect.objectContaining({
                connectionId,
                bucket: "example-backups",
                prefix: "configs/",
              }),
            ],
          }),
        ),
      );
      expect(
        screen.getAllByText("Navigation update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
      expect(screen.getByText("item.json")).toBeInTheDocument();
      expect(screen.queryByText("root-item.json")).not.toBeInTheDocument();
      expect(listPrefix).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not surface toolbar Back persistence failures after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const navigationUpdate = deferred<AppState>();
    const initialState = makeState({
      prefix: "configs/",
      historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
      historyForward: [],
      selectedKeys: ["configs/item.json"],
      sort: { column: "name", direction: "desc", complete: true },
      loaded: true,
    });
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows:
        request.prefix === "configs/"
          ? [
              {
                id: "object:configs/item.json",
                type: "object" as const,
                key: "configs/item.json",
                displayName: "item.json",
                size: 128,
              },
            ]
          : [
              {
                id: "object:root-item.json",
                type: "object" as const,
                key: "root-item.json",
                displayName: "root-item.json",
                size: 256,
              },
            ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("item.json");
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => navigationUpdate.promise);

    await user.click(screen.getByLabelText("Back"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "",
          historyBack: [],
          historyForward: [
            expect.objectContaining({
              connectionId,
              bucket: "example-backups",
              prefix: "configs/",
            }),
          ],
        }),
      ),
    );
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      navigationUpdate.reject(new Error("State store unavailable."));
      await navigationUpdate.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText("Navigation context changed. Repeat the navigation to continue."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Navigation update failed: State store unavailable."),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(listPrefix).not.toHaveBeenCalled();
  });

  it("surfaces toolbar Forward persistence failures without loading the history prefix", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows:
        request.prefix === "configs/"
          ? [
              {
                id: "object:configs/item.json",
                type: "object" as const,
                key: "configs/item.json",
                displayName: "item.json",
                size: 128,
              },
            ]
          : [
              {
                id: "object:root-item.json",
                type: "object" as const,
                key: "root-item.json",
                displayName: "root-item.json",
                size: 256,
              },
            ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const state = makeState({
      prefix: "",
      historyBack: [],
      historyForward: [{ connectionId, bucket: "example-backups", prefix: "configs/" }],
      selectedKeys: ["root-item.json"],
      sort: { column: "name", direction: "desc", complete: true },
      loaded: true,
    });
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();
    await screen.findByText("root-item.json");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByLabelText("Forward"));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            prefix: "configs/",
            historyBack: [
              expect.objectContaining({
                connectionId,
                bucket: "example-backups",
                prefix: "",
              }),
            ],
            historyForward: [],
          }),
        ),
      );
      expect(
        screen.getAllByText("Navigation update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
      expect(screen.getByText("root-item.json")).toBeInTheDocument();
      expect(screen.queryByText("item.json")).not.toBeInTheDocument();
      expect(listPrefix).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("keeps the bucket sidebar coherent when history navigation crosses buckets", async () => {
    const listBuckets = vi.fn(async () => [
      { name: "reports", status: "verified" as const, manuallyPinned: false },
    ]);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows:
        request.bucket === "reports"
          ? [
              {
                id: "object:archive/quarter.csv",
                type: "object" as const,
                key: "archive/quarter.csv",
                displayName: "quarter.csv",
                size: 128,
              },
            ]
          : [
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
    }));
    const { api } = await renderWithMockApi({
      state: {
        bucket: "reports",
        prefix: "archive/",
        historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
        historyForward: [],
        loaded: true,
      },
      api: { listBuckets, listPrefix },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("quarter.csv")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    listBuckets.mockClear();
    listPrefix.mockClear();

    await user.click(screen.getByLabelText("Back"));

    await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "example-backups", prefix: "" }),
      ),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "example-backups",
          prefix: "",
          historyBack: [],
          historyForward: [
            expect.objectContaining({
              connectionId,
              bucket: "reports",
              prefix: "archive/",
            }),
          ],
        }),
      ),
    );
    const exampleBucket = await screen.findByRole("button", {
      name: "Open bucket example-backups",
    });
    expect(exampleBucket).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Open bucket reports" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    expect(screen.getByLabelText("Forward")).toBeEnabled();
    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
  });

  it("keeps forward history usable across buckets when bucket discovery fails", async () => {
    const listBuckets = vi.fn(async () => {
      throw new Error("Bucket discovery denied.");
    });
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows:
        request.bucket === "reports"
          ? [
              {
                id: "object:archive/quarter.csv",
                type: "object" as const,
                key: "archive/quarter.csv",
                displayName: "quarter.csv",
                size: 128,
              },
            ]
          : [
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
    }));
    const { api } = await renderWithMockApi({
      state: {
        bucket: "example-backups",
        prefix: "",
        historyBack: [],
        historyForward: [{ connectionId, bucket: "reports", prefix: "archive/" }],
        loaded: true,
      },
      api: { listBuckets, listPrefix },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    listBuckets.mockClear();
    listPrefix.mockClear();

    await user.click(screen.getByLabelText("Forward"));

    await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "reports", prefix: "archive/" }),
      ),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "reports",
          prefix: "archive/",
          historyBack: [
            expect.objectContaining({
              connectionId,
              bucket: "example-backups",
              prefix: "",
            }),
          ],
          historyForward: [],
        }),
      ),
    );
    const reportsBucket = await screen.findByRole("button", { name: "Open bucket reports" });
    expect(reportsBucket).toHaveAttribute("aria-current", "page");
    expect(within(reportsBucket).getByText("pinned · verified")).toBeInTheDocument();
    expect(screen.queryByText("Bucket discovery denied.")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(screen.getByLabelText("Back")).toBeEnabled();
    expect(await screen.findByText("quarter.csv")).toBeInTheDocument();
  });

  it("surfaces prefix-open persistence failures without loading the child prefix", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      fireEvent.doubleClick(screen.getByText("configs"));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            prefix: "configs/",
            historyBack: [
              expect.objectContaining({
                connectionId,
                bucket: "example-backups",
                prefix: "",
              }),
            ],
          }),
        ),
      );
      expect(
        screen.getAllByText("Navigation update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
      expect(api.listPrefix).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("keeps the toolbar Up button disabled at bucket root", async () => {
    await renderWithMockApi();

    await screen.findByText("manifest.json");

    expect(screen.getByLabelText("Up")).toBeDisabled();
  });

  it("loads inspector details after an exact-object direct jump", async () => {
    const directJump = vi.fn(async () => ({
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
    }));
    const headObject = vi.fn(async () => ({
      bucket: "reports",
      key: "archive/report.csv",
      escapedKey: "archive/report.csv",
      s3Uri: "s3://reports/archive/report.csv",
      size: 256,
      contentType: "text/csv",
      metadata: {},
    }));
    const { api } = await renderWithMockApi({ api: { directJump, headObject } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.type(
      screen.getByLabelText("Path or S3 URI"),
      "s3://reports/archive/report.csv{Enter}",
    );

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "reports",
          prefix: "archive/",
          selectedKeys: ["archive/report.csv"],
        }),
      ),
    );
    await waitFor(() =>
      expect(headObject).toHaveBeenCalledWith(connectionId, "reports", "archive/report.csv", false),
    );
    const reportsBucket = await screen.findByRole("button", { name: "Open bucket reports" });
    expect(reportsBucket).toHaveAttribute("aria-current", "page");
    expect(within(reportsBucket).getByText("pinned · verified")).toBeInTheDocument();
    expect(await screen.findByText("s3://reports/archive/report.csv")).toBeInTheDocument();
  });

  it("keeps a direct-jump bucket visible when bucket discovery fails", async () => {
    const directJump = vi.fn(async () => ({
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
    }));
    const headObject = vi.fn(async () => ({
      bucket: "reports",
      key: "archive/report.csv",
      escapedKey: "archive/report.csv",
      s3Uri: "s3://reports/archive/report.csv",
      size: 256,
      contentType: "text/csv",
      metadata: {},
    }));
    const listBuckets = vi.fn(async () => {
      throw new Error("Bucket discovery denied.");
    });
    const { api } = await renderWithMockApi({ api: { directJump, headObject, listBuckets } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.type(
      screen.getByLabelText("Path or S3 URI"),
      "s3://reports/archive/report.csv{Enter}",
    );

    await waitFor(() => expect(api.listBuckets).toHaveBeenCalledTimes(2));
    const reportsBucket = await screen.findByRole("button", { name: "Open bucket reports" });
    expect(reportsBucket).toHaveAttribute("aria-current", "page");
    expect(within(reportsBucket).getByText("pinned · verified")).toBeInTheDocument();
    expect(await screen.findByText("s3://reports/archive/report.csv")).toBeInTheDocument();
    expect(screen.queryByText("Bucket discovery denied.")).not.toBeInTheDocument();
  });

  it("clears stale inspector details when exact-object direct jump details fail", async () => {
    const directJump = vi.fn(async () => ({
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
    }));
    const detailsError: NormalizedError = {
      category: "access-denied",
      title: "Permission denied",
      message: "The provider denied head object.",
      hint: "Check that the credentials allow s3:GetObject for the object key.",
    };
    const headObject = vi
      .fn()
      .mockResolvedValueOnce({
        bucket: "example-backups",
        key: "manifest.json",
        escapedKey: "manifest.json",
        s3Uri: "s3://example-backups/manifest.json",
        size: 3481,
        contentType: "application/json",
        metadata: {},
      })
      .mockRejectedValueOnce(detailsError);
    const { api } = await renderWithMockApi({ api: { directJump, headObject } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(screen.getByText("manifest.json"));
    expect(await screen.findByText("s3://example-backups/manifest.json")).toBeInTheDocument();

    await user.type(
      screen.getByLabelText("Path or S3 URI"),
      "s3://reports/archive/report.csv{Enter}",
    );

    expect(await screen.findByText("The provider denied head object.")).toBeInTheDocument();
    expect(screen.queryByText("s3://example-backups/manifest.json")).not.toBeInTheDocument();
    expect(screen.getByText("s3://reports/archive/report.csv")).toBeInTheDocument();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "reports",
          prefix: "archive/",
          selectedKeys: ["archive/report.csv"],
        }),
      ),
    );
  });

  it("prompts to adopt a detected bucket region and retries direct S3 URI path jumps", async () => {
    const user = userEvent.setup();
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
    const directJump = vi
      .fn()
      .mockRejectedValueOnce(regionError)
      .mockResolvedValueOnce({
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
      });
    const listBuckets = vi.fn(async () => [
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      { name: "reports", status: "verified" as const, manuallyPinned: true },
    ]);
    const { api } = await renderWithMockApi({ api: { directJump, listBuckets } });
    await screen.findByText("manifest.json");

    await user.type(
      screen.getByLabelText("Path or S3 URI"),
      "s3://reports/archive/report.csv{Enter}",
    );

    expect(await screen.findByText(/provider reports eu-west-1/u)).toBeInTheDocument();
    await user.click(screen.getByLabelText("Use detected bucket region"));

    await waitFor(() =>
      expect(api.rememberBucketRegion).toHaveBeenCalledWith(connectionId, "reports", "eu-west-1"),
    );
    await waitFor(() => expect(directJump).toHaveBeenCalledTimes(2));
    expect(directJump).toHaveBeenLastCalledWith(
      connectionId,
      "example-backups",
      "s3://reports/archive/report.csv",
    );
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

  it("does not repeat region adoption when a direct path retry reports another region", async () => {
    const user = userEvent.setup();
    const firstRegionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
    const secondRegionError: NormalizedError = {
      ...firstRegionError,
      correctRegion: "ap-southeast-2",
    };
    const directJump = vi
      .fn()
      .mockRejectedValueOnce(firstRegionError)
      .mockRejectedValueOnce(secondRegionError);
    const { api } = await renderWithMockApi({ api: { directJump } });
    await screen.findByText("manifest.json");

    await user.type(
      screen.getByLabelText("Path or S3 URI"),
      "s3://reports/archive/report.csv{Enter}",
    );

    expect(await screen.findByText(/provider reports eu-west-1/u)).toBeInTheDocument();
    await user.click(screen.getByLabelText("Use detected bucket region"));

    await waitFor(() => expect(directJump).toHaveBeenCalledTimes(2));
    expect(api.rememberBucketRegion).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/provider reports ap-southeast-2/u)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Use detected bucket region")).not.toBeInTheDocument();
  });

  it("keeps region adoption inert for R2 path jumps", async () => {
    const user = userEvent.setup();
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "us-east-1",
    };
    const directJump = vi.fn(async () => {
      throw regionError;
    });
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            id: connectionId,
            displayName: "R2",
            provider: "cloudflare-r2",
            endpoint: "https://account.r2.cloudflarestorage.com",
            region: "auto",
            addressing: "path",
            maskedAccessKeyId: "R2...TEST",
            skipTlsVerify: false,
            acceptedHttpWarning: true,
            pinnedBuckets: ["example-backups"],
            bucketRegions: {},
            status: "verified",
            secretStorage: "keyring",
            createdAt: "2026-06-06T00:00:00.000Z",
            updatedAt: "2026-06-06T00:00:00.000Z",
          },
        ],
      },
      api: { directJump },
    });
    await screen.findByText("manifest.json");

    await user.type(screen.getByLabelText("Path or S3 URI"), "reports/{Enter}");

    expect(
      await screen.findAllByText("The bucket appears to live in a different region."),
    ).not.toHaveLength(0);
    expect(screen.queryByText(/provider reports us-east-1/u)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Use detected bucket region")).not.toBeInTheDocument();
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
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce(prefixResult)
      .mockRejectedValueOnce(regionError);
    const minioConnection = {
      ...makeSnapshot(makeState()).config.connections[0]!,
      displayName: "MinIO",
      provider: "minio" as const,
      endpoint: "https://minio.example.local",
      addressing: "path" as const,
    };
    const { api } = await renderWithMockApi({
      config: { connections: [minioConnection] },
      api: { listPrefix },
    });

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh" }));

    expect(
      await screen.findAllByText("The bucket appears to live in a different region."),
    ).not.toHaveLength(0);
    expect(screen.queryByText(/provider reports eu-west-1/u)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Use detected bucket region")).not.toBeInTheDocument();
    expect(api.rememberBucketRegion).not.toHaveBeenCalled();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("falls back to refresh affordance when active-tab startup load fails", async () => {
    let attempts = 0;
    const listPrefix = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error("Provider offline");
      }
      return {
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

  it("keeps the restored active bucket visible when startup bucket discovery fails", async () => {
    const listBuckets = vi.fn(async () => {
      throw new Error("Bucket discovery denied.");
    });
    const listPrefix = vi.fn(async () => ({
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
    }));
    const { api } = await renderWithMockApi({ api: { listBuckets, listPrefix } });

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await waitFor(() => expect(api.listBuckets).toHaveBeenCalledOnce());
    const bucketButton = await screen.findByRole("button", {
      name: "Open bucket example-backups",
    });

    expect(bucketButton).toHaveAttribute("aria-current", "page");
    expect(within(bucketButton).getByText("pinned · unverified")).toBeInTheDocument();
    expect(screen.getByText("Bucket discovery denied.")).toBeInTheDocument();
  });

  it("loads a restored background tab when it is focused", async () => {
    const secondTab: BrowseTabState = {
      id: "tab_second" as TabId,
      connectionId,
      bucket: "db-snapshots",
      prefix: "nightly/",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.bucket === "db-snapshots") {
        return {
          bucket: "db-snapshots",
          prefix: "nightly/",
          rows: [
            {
              id: "object:nightly/db.sql",
              type: "object" as const,
              key: "nightly/db.sql",
              displayName: "db.sql",
              size: 2048,
            },
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        };
      }
      return {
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
    });
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, secondTab];
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Activate tab db-snapshots"));

    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "db-snapshots",
          prefix: "nightly/",
        }),
      ),
    );
    expect(await screen.findByText("db.sql")).toBeInTheDocument();
  });

  it("surfaces failed tab activation without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const secondTab: BrowseTabState = {
      id: "tab_second" as TabId,
      connectionId,
      bucket: "db-snapshots",
      prefix: "nightly/",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}.txt`,
          type: "object" as const,
          key: `${request.bucket}.txt`,
          displayName: `${request.bucket}.txt`,
          size: 10,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, secondTab];
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("example-backups.txt")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    vi.mocked(api.listPrefix).mockClear();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByLabelText("Activate tab db-snapshots"));

      await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(secondTab));
      expect(
        screen.getAllByText("Activate tab failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("example-backups.txt")).toBeInTheDocument();
      expect(screen.queryByText("db-snapshots.txt")).not.toBeInTheDocument();
      expect(api.listPrefix).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not load activated tabs after active tab changes during activation", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const tabActivation = deferred<AppState>();
    const secondTab: BrowseTabState = {
      id: "tab_second" as TabId,
      connectionId,
      bucket: "db-snapshots",
      prefix: "nightly/",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const thirdTab: BrowseTabState = {
      id: "tab_third" as TabId,
      connectionId,
      bucket: "logs",
      prefix: "archive/",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}.txt`,
          type: "object" as const,
          key: `${request.bucket}.txt`,
          displayName: `${request.bucket}.txt`,
          size: 10,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, secondTab];
    const switchedState: AppState = {
      ...state,
      activeTabId: thirdTab.id,
      tabs: [active, secondTab, thirdTab],
    };
    const activatedState: AppState = {
      ...state,
      activeTabId: secondTab.id,
    };
    const { api } = await renderWithMockApi({
      appState: state,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("example-backups.txt")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => tabActivation.promise);
    listPrefix.mockClear();

    await user.click(screen.getByLabelText("Activate tab db-snapshots"));

    await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(secondTab));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(makeSnapshot(switchedState));
    });
    await act(async () => {
      tabActivation.resolve(activatedState);
      await tabActivation.promise;
    });

    expect(
      await screen.findByText("Tab activation changed. Select the tab again to load it."),
    ).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
    expect(screen.queryByText("db-snapshots.txt")).not.toBeInTheDocument();
  });

  it("ignores older tab activation responses after a newer activation starts", async () => {
    const firstActivation = deferred<AppState>();
    const secondTab: BrowseTabState = {
      id: "tab_second" as TabId,
      connectionId,
      bucket: "db-snapshots",
      prefix: "nightly/",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const thirdTab: BrowseTabState = {
      id: "tab_third" as TabId,
      connectionId,
      bucket: "logs",
      prefix: "archive/",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}.txt`,
          type: "object" as const,
          key: `${request.bucket}.txt`,
          displayName: `${request.bucket}.txt`,
          size: 10,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, secondTab, thirdTab];
    const firstActivatedState: AppState = {
      ...state,
      activeTabId: secondTab.id,
    };
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("example-backups.txt")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => firstActivation.promise);

    await user.click(screen.getByLabelText("Activate tab db-snapshots"));
    await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(secondTab));

    await user.click(screen.getByLabelText("Activate tab logs"));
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
      firstActivation.resolve(firstActivatedState);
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

  it("does not render activated tab rows after active tab changes during activation load", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const activatedPrefix = deferred<Awaited<ReturnType<BuckyApi["listPrefix"]>>>();
    const secondTab: BrowseTabState = {
      id: "tab_second" as TabId,
      connectionId,
      bucket: "db-snapshots",
      prefix: "nightly/",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const thirdTab: BrowseTabState = {
      id: "tab_third" as TabId,
      connectionId,
      bucket: "logs",
      prefix: "archive/",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.bucket === "db-snapshots") {
        return activatedPrefix.promise;
      }
      return {
        bucket: request.bucket,
        prefix: request.prefix,
        rows: [
          {
            id: `object:${request.bucket}.txt`,
            type: "object" as const,
            key: `${request.bucket}.txt`,
            displayName: `${request.bucket}.txt`,
            size: 10,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      };
    });
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, secondTab];
    const switchedState: AppState = {
      ...state,
      activeTabId: thirdTab.id,
      tabs: [active, secondTab, thirdTab],
    };
    const { api } = await renderWithMockApi({
      appState: state,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("example-backups.txt")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    await user.click(screen.getByLabelText("Activate tab db-snapshots"));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "db-snapshots",
          prefix: "nightly/",
        }),
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(makeSnapshot(switchedState));
    });
    await act(async () => {
      activatedPrefix.resolve({
        bucket: "db-snapshots",
        prefix: "nightly/",
        rows: [
          {
            id: "object:nightly/db.sql",
            type: "object" as const,
            key: "nightly/db.sql",
            displayName: "db.sql",
            size: 2048,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      });
      await activatedPrefix.promise;
    });

    expect(
      await screen.findByText("Tab activation changed. Select the tab again to load it."),
    ).toBeInTheDocument();
    expect(screen.queryByText("db.sql")).not.toBeInTheDocument();
    expect(api.updateTab).toHaveBeenCalledTimes(1);
  });

  it("focuses a restored connection shell without showing stale rows", async () => {
    const shellTab: BrowseTabState = {
      id: "tab_shell" as TabId,
      connectionId,
      prefix: "",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, shellTab];
    const { api } = await renderWithMockApi({ appState: state });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.listPrefix).mockClear();

    await user.click(screen.getByLabelText("Activate tab New tab"));

    const objectList = screen.getByLabelText("Object list");
    expect(within(objectList).queryByText("manifest.json")).not.toBeInTheDocument();
    expect(within(objectList).getByText("Choose a bucket.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh to load" })).not.toBeInTheDocument();
    expect(api.listPrefix).not.toHaveBeenCalled();
    await waitFor(() => expect(api.listBuckets).toHaveBeenLastCalledWith(connectionId));
  });

  it("focuses a restored no-connection shell without bucket or prefix calls", async () => {
    const shellTab: BrowseTabState = {
      id: "tab_shell" as TabId,
      prefix: "",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    };
    const state = makeState();
    const active = state.tabs[0]!;
    state.tabs = [active, shellTab];
    const { api } = await renderWithMockApi({ appState: state });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
    vi.mocked(api.listBuckets).mockClear();
    vi.mocked(api.listPrefix).mockClear();

    await user.click(screen.getByLabelText("Activate tab New tab"));

    const objectList = screen.getByLabelText("Object list");
    expect(within(objectList).queryByText("manifest.json")).not.toBeInTheDocument();
    expect(within(objectList).getByText("Choose a connection.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
    expect(api.listBuckets).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("prompts to adopt a detected bucket region and retries the prefix load", async () => {
    const user = userEvent.setup();
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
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

    expect(await screen.findByText(/provider reports eu-west-1/u)).toBeInTheDocument();
    await user.click(screen.getByLabelText("Use detected bucket region"));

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

  it("does not retry region adoption after the refreshed snapshot switches active tabs", async () => {
    const user = userEvent.setup();
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
    const backupConnectionId = "conn_archive" as ConnectionId;
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const archiveConnection: RendererSnapshot["config"]["connections"][number] = {
      ...baseConnection,
      id: backupConnectionId,
      displayName: "Archive Account",
      provider: "backblaze-b2",
      endpoint: "https://s3.us-west-004.backblazeb2.com",
      region: "us-west-004",
      maskedAccessKeyId: "B2...TEST",
    };
    const connections: RendererSnapshot["config"]["connections"] = [
      baseConnection,
      archiveConnection,
    ];
    const switchedSnapshot = makeSnapshot(
      makeState({
        connectionId: backupConnectionId,
        bucket: undefined,
        loaded: false,
      }),
    );
    switchedSnapshot.config.connections = connections;
    const listPrefix = vi.fn().mockRejectedValueOnce(regionError).mockResolvedValueOnce({
      bucket: "example-backups",
      prefix: "",
      rows: [],
      isTruncated: false,
      loadedCount: 0,
      statusMessage: "End of prefix.",
    });
    const { api } = await renderWithMockApi({
      config: { connections },
      api: {
        listPrefix,
        rememberBucketRegion: vi.fn(async () => switchedSnapshot),
      },
    });

    expect(await screen.findByText(/provider reports eu-west-1/u)).toBeInTheDocument();
    await user.click(screen.getByLabelText("Use detected bucket region"));

    await waitFor(() =>
      expect(api.rememberBucketRegion).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "eu-west-1",
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Bucket Region dialog" })).toBeNull(),
    );
    await nextTick();
    expect(listPrefix).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Select connection Archive Account")).toBeInTheDocument();
  });

  it("does not retry region adoption after active tab changes during persistence", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const rememberedRegion = deferred<RendererSnapshot>();
    const user = userEvent.setup();
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
    const initialState = makeState();
    const staleSnapshot = makeSnapshot(initialState);
    staleSnapshot.config.connections = staleSnapshot.config.connections.map((connection) =>
      connection.id === connectionId
        ? {
            ...connection,
            bucketRegions: { ...connection.bucketRegions, "example-backups": "eu-west-1" },
          }
        : connection,
    );
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn().mockRejectedValueOnce(regionError).mockResolvedValueOnce({
      bucket: "example-backups",
      prefix: "",
      rows: [],
      isTruncated: false,
      loadedCount: 0,
      statusMessage: "End of prefix.",
    });
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
        rememberBucketRegion: vi.fn(() => rememberedRegion.promise),
      },
    });

    expect(await screen.findByText(/provider reports eu-west-1/u)).toBeInTheDocument();
    await user.click(screen.getByLabelText("Use detected bucket region"));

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
    await act(async () => {
      rememberedRegion.resolve(staleSnapshot);
      await rememberedRegion.promise;
    });

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Bucket Region dialog" })).toBeNull(),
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
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
    const listPrefix = vi.fn().mockRejectedValueOnce(regionError);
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
      expect(await screen.findByText(/provider reports eu-west-1/u)).toBeInTheDocument();

      await user.click(screen.getByLabelText("Use detected bucket region"));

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
      expect(screen.getByRole("dialog", { name: "Bucket Region dialog" })).toBeInTheDocument();
      expect(listPrefix).toHaveBeenCalledTimes(1);
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not surface region adoption save failures after active tab changes during persistence", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const rememberedRegion = deferred<RendererSnapshot>();
    const user = userEvent.setup();
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn().mockRejectedValueOnce(regionError);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
        rememberBucketRegion: vi.fn(() => rememberedRegion.promise),
      },
    });

    expect(await screen.findByText(/provider reports eu-west-1/u)).toBeInTheDocument();
    await user.click(screen.getByLabelText("Use detected bucket region"));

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
    await act(async () => {
      rememberedRegion.reject(new Error("Config store unavailable."));
      await rememberedRegion.promise.catch(() => undefined);
    });

    expect(
      (
        await screen.findAllByText(
          "Bucket region selection changed. Repeat the region adoption to continue.",
        )
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText("Bucket region save failed: Config store unavailable.")).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Bucket Region dialog" })).toBeNull();
    expect(listPrefix).toHaveBeenCalledTimes(1);
  });

  it("does not repeat region adoption when a prefix retry reports another region", async () => {
    const user = userEvent.setup();
    const firstRegionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
    const secondRegionError: NormalizedError = {
      ...firstRegionError,
      correctRegion: "ap-southeast-2",
    };
    const listPrefix = vi
      .fn()
      .mockRejectedValueOnce(firstRegionError)
      .mockRejectedValueOnce(secondRegionError);
    const { api } = await renderWithMockApi({ api: { listPrefix } });

    expect(await screen.findByText(/provider reports eu-west-1/u)).toBeInTheDocument();
    await user.click(screen.getByLabelText("Use detected bucket region"));

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    expect(api.rememberBucketRegion).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/provider reports ap-southeast-2/u)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Use detected bucket region")).not.toBeInTheDocument();
  });

  it("does not prompt when a region mismatch omits a usable detected region", async () => {
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Retry after checking the bucket region.",
      correctRegion: "   ",
    };
    const listPrefix = vi.fn(async () => {
      throw regionError;
    });
    const { api } = await renderWithMockApi({ api: { listPrefix } });

    await waitFor(() => expect(listPrefix).toHaveBeenCalledOnce());
    expect(await screen.findAllByText("Refresh to load.")).not.toHaveLength(0);
    expect(screen.queryByText(/provider reports/u)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Use detected bucket region")).not.toBeInTheDocument();
    expect(api.rememberBucketRegion).not.toHaveBeenCalled();
    expect(listPrefix).toHaveBeenCalledOnce();
  });

  it("does not prompt when a detected bucket region is already remembered", async () => {
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
    const listPrefix = vi.fn(async () => {
      throw regionError;
    });
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            id: connectionId,
            displayName: "AWS",
            provider: "aws-s3",
            endpoint: "https://s3.amazonaws.com",
            region: "us-east-1",
            addressing: "virtual",
            maskedAccessKeyId: "AKIA...TEST",
            skipTlsVerify: false,
            acceptedHttpWarning: true,
            pinnedBuckets: ["example-backups"],
            bucketRegions: { "example-backups": "eu-west-1" },
            status: "verified",
            secretStorage: "keyring",
            createdAt: "2026-06-06T00:00:00.000Z",
            updatedAt: "2026-06-06T00:00:00.000Z",
          },
        ],
      },
      api: { listPrefix },
    });

    await waitFor(() => expect(listPrefix).toHaveBeenCalledOnce());
    expect(await screen.findAllByText("Refresh to load.")).not.toHaveLength(0);
    expect(screen.queryByText(/provider reports eu-west-1/u)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Use detected bucket region")).not.toBeInTheDocument();
    expect(api.rememberBucketRegion).not.toHaveBeenCalled();
    expect(listPrefix).toHaveBeenCalledOnce();
  });

  it("offers completed download open, reveal, and copy path actions", async () => {
    const { api } = await renderWithMockApi({
      transfers: [
        {
          id: "transfer_done" as TransferId,
          operationId: "op_done" as OperationId,
          kind: "download",
          status: "succeeded",
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          destination: "/tmp/default-downloads/manifest.json",
          bytesDone: 3481,
          bytesTotal: 3481,
          attempts: 1,
          message: "Download complete.",
        },
      ],
    });
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    await screen.findByLabelText("Reveal manifest.json");
    await user.click(screen.getByLabelText("Reveal manifest.json"));
    await user.click(screen.getByLabelText("Open manifest.json"));
    await user.click(screen.getByLabelText("Copy local path for manifest.json"));

    expect(api.revealPath).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json");
    expect(api.openPath).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json");
    expect(writeText).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json");
  });

  it("surfaces completed download local action failures", async () => {
    const openPath = vi.fn(async () => {
      throw {
        category: "access-denied",
        title: "Open blocked",
        message: "Portal denied local file access.",
        hint: "Allow desktop portal access for the selected path.",
      } satisfies NormalizedError;
    });
    const revealPath = vi.fn(async () => {
      throw "Portal request failed.";
    });
    await renderWithMockApi({
      api: {
        openPath,
        revealPath,
      },
      transfers: [
        {
          id: "transfer_done" as TransferId,
          operationId: "op_done" as OperationId,
          kind: "download",
          status: "succeeded",
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          destination: "/tmp/default-downloads/manifest.json",
          bytesDone: 3481,
          bytesTotal: 3481,
          attempts: 1,
          message: "Download complete.",
        },
      ],
    });
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(
      new Error("Clipboard denied."),
    );

    await screen.findByLabelText("Reveal manifest.json");
    await user.click(screen.getByLabelText("Open manifest.json"));

    expect(
      await screen.findByText("Open local path failed: Portal denied local file access."),
    ).toBeInTheDocument();

    await user.click(screen.getByLabelText("Reveal manifest.json"));
    expect(
      await screen.findByText("Reveal local path failed: Portal request failed."),
    ).toBeInTheDocument();

    await user.click(screen.getByLabelText("Copy local path for manifest.json"));
    expect(
      await screen.findByText("Copy local path failed: Clipboard denied."),
    ).toBeInTheDocument();
  });

  it("renders transfer statuses as visible labels", async () => {
    await renderWithMockApi({
      transfers: [
        {
          id: "transfer_running" as TransferId,
          operationId: "op_running" as OperationId,
          kind: "download",
          status: "running",
          connectionId,
          bucket: "example-backups",
          key: "running-object.bin",
          bytesDone: 1024,
          bytesTotal: 4096,
          attempts: 1,
          message: "Downloading.",
        },
        {
          id: "transfer_unknown_size" as TransferId,
          operationId: "op_unknown_size" as OperationId,
          kind: "download",
          status: "running",
          connectionId,
          bucket: "example-backups",
          key: "unknown-size.bin",
          bytesDone: 512,
          attempts: 1,
          message: "Resolving size.",
        },
        {
          id: "transfer_upload_unknown_size" as TransferId,
          operationId: "op_upload_unknown_size" as OperationId,
          kind: "upload",
          status: "running",
          connectionId,
          bucket: "example-backups",
          key: "uploading-object.bin",
          bytesDone: 768,
          attempts: 1,
          message: "Streaming upload.",
        },
        {
          id: "transfer_failed" as TransferId,
          operationId: "op_failed" as OperationId,
          kind: "download",
          status: "failed",
          connectionId,
          bucket: "example-backups",
          key: "failed-object.bin",
          destination: "/tmp/default-downloads/failed-object.bin",
          bytesDone: 3,
          bytesTotal: 5,
          attempts: 1,
          message: "Network dropped.",
        },
        {
          id: "transfer_done" as TransferId,
          operationId: "op_done" as OperationId,
          kind: "download",
          status: "succeeded",
          connectionId,
          bucket: "example-backups",
          key: "done-object.bin",
          destination: "/tmp/default-downloads/done-object.bin",
          bytesDone: 2048,
          bytesTotal: 2048,
          attempts: 1,
          message: "Download complete.",
        },
        {
          id: "transfer_no_message" as TransferId,
          operationId: "op_no_message" as OperationId,
          kind: "download",
          status: "queued",
          connectionId,
          bucket: "example-backups",
          key: "no-message.bin",
          bytesDone: 0,
          attempts: 0,
          message: "",
        },
      ],
    });

    await screen.findByText("running-object.bin");
    const transferList = document.querySelector(".transfer-list");
    expect(transferList).toBeInstanceOf(HTMLElement);
    const transferView = within(transferList as HTMLElement);

    expect(transferView.getByText(/Running .* Downloading\./u)).toBeInTheDocument();
    expect(
      transferView.getByText(/Running .* 512 B downloaded .* Resolving size\./u),
    ).toBeInTheDocument();
    expect(
      transferView.getByText(/Running .* 768 B uploaded .* Streaming upload\./u),
    ).toBeInTheDocument();
    expect(transferView.queryByText(/512 B \/ -/u)).not.toBeInTheDocument();
    expect(transferView.getByText(/Failed .* Network dropped\./u)).toBeInTheDocument();
    expect(transferView.getByText(/Succeeded .* Download complete\./u)).toBeInTheDocument();
    expect(transferView.getByText("Queued · 0 B downloaded")).toBeInTheDocument();
  });

  it("offers cancel actions for queued and running transfers", async () => {
    const { api } = await renderWithMockApi({
      transfers: [
        {
          id: "transfer_queued" as TransferId,
          operationId: "op_queued" as OperationId,
          kind: "download",
          status: "queued",
          connectionId,
          bucket: "example-backups",
          key: "queued-object.bin",
          bytesDone: 0,
          attempts: 0,
          message: "Queued.",
        },
        {
          id: "transfer_running" as TransferId,
          operationId: "op_running" as OperationId,
          kind: "download",
          status: "running",
          connectionId,
          bucket: "example-backups",
          key: "running-object.bin",
          bytesDone: 1024,
          bytesTotal: 4096,
          attempts: 1,
          message: "Downloading.",
        },
      ],
    });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("Cancel transfer queued-object.bin"));
    await user.click(screen.getByLabelText("Cancel transfer running-object.bin"));

    expect(api.cancelTransfer).toHaveBeenCalledWith("transfer_queued");
    expect(api.cancelTransfer).toHaveBeenCalledWith("transfer_running");
  });

  it("surfaces failed transfer cancellation actions in the browser status", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      transfers: [
        {
          id: "transfer_cancel_failed" as TransferId,
          operationId: "op_cancel_failed" as OperationId,
          kind: "download",
          status: "running",
          connectionId,
          bucket: "example-backups",
          key: "running-object.bin",
          bytesDone: 1024,
          bytesTotal: 4096,
          attempts: 1,
          message: "Downloading.",
        },
      ],
      api: {
        cancelTransfer: vi.fn(async () => {
          throw new Error("Cancel context expired.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("Cancel transfer running-object.bin"));

      expect(api.cancelTransfer).toHaveBeenCalledWith("transfer_cancel_failed");
      expect(
        await screen.findByText("Cancel transfer failed: Cancel context expired."),
      ).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("indicates when additional transfers are hidden", async () => {
    const transfers: RendererSnapshot["transfers"] = Array.from({ length: 10 }, (_, index) => ({
      id: `transfer_overflow_${index}` as TransferId,
      operationId: "op_overflow" as OperationId,
      kind: "download",
      status: "queued",
      connectionId,
      bucket: "example-backups",
      key: `queued-object-${index + 1}.bin`,
      bytesDone: 0,
      attempts: 0,
      message: "Queued.",
    }));
    await renderWithMockApi({ transfers });

    expect(await screen.findByText("queued-object-1.bin")).toBeInTheDocument();
    const transferList = document.querySelector(".transfer-list");
    expect(transferList).toBeInstanceOf(HTMLElement);
    const transferView = within(transferList as HTMLElement);

    expect(transferView.getByText("queued-object-1.bin")).toBeInTheDocument();
    expect(transferView.getByText("queued-object-8.bin")).toBeInTheDocument();
    expect(transferView.queryByText("queued-object-9.bin")).not.toBeInTheDocument();
    expect(transferView.queryByText("queued-object-10.bin")).not.toBeInTheDocument();
    expect(transferView.getByText("2 more transfer(s)")).toBeInTheDocument();
  });

  it("offers failed download retry actions", async () => {
    const { api } = await renderWithMockApi({
      transfers: [
        {
          id: "transfer_failed" as TransferId,
          operationId: "op_failed" as OperationId,
          kind: "download",
          status: "failed",
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          destination: "/tmp/default-downloads/manifest.json",
          bytesDone: 3,
          bytesTotal: 5,
          attempts: 1,
          message: "Network dropped.",
        },
      ],
    });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("Retry manifest.json"));

    expect(api.retryTransfer).toHaveBeenCalledWith("transfer_failed");
  });

  it("surfaces failed download retry actions in the browser status", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      transfers: [
        {
          id: "transfer_retry_failed" as TransferId,
          operationId: "op_retry_failed" as OperationId,
          kind: "download",
          status: "failed",
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          destination: "/tmp/default-downloads/manifest.json",
          bytesDone: 3,
          bytesTotal: 5,
          attempts: 1,
          message: "Network dropped.",
        },
      ],
      api: {
        retryTransfer: vi.fn(async () => {
          throw new Error("Partial file missing.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("Retry manifest.json"));

      expect(api.retryTransfer).toHaveBeenCalledWith("transfer_retry_failed");
      expect(
        await screen.findByText("Retry transfer failed: Partial file missing."),
      ).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("shows per-object operation report details in the transfer drawer", async () => {
    const report: OperationReport = {
      id: "op_report" as OperationId,
      kind: "rename",
      status: "failed",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "rename finished: 1 succeeded, 1 failed, 1 canceled, 1 skipped.",
      itemCount: 4,
      succeeded: 1,
      failed: 1,
      canceled: 1,
      retryable: true,
      details: [
        {
          key: "old/source.txt",
          targetKey: "new/source.txt",
          status: "failed",
          message: "Copied destination, but original delete failed: The provider denied delete.",
          error: {
            category: "access-denied",
            title: "Permission denied",
            message: "The provider denied delete.",
            hint: "Check that the credentials allow s3:DeleteObject for the selected key or prefix.",
          },
        },
        {
          key: "old/copied.txt",
          targetKey: "new/copied.txt",
          status: "succeeded",
          message: "Copied destination and deleted original.",
        },
        {
          key: "old/existing.txt",
          targetKey: "new/existing.txt",
          status: "skipped",
          message: "Skipped existing destination.",
        },
        {
          key: "old/canceled.txt",
          targetKey: "new/canceled.txt",
          status: "canceled",
          message: "Canceled before copy.",
        },
      ],
    };
    const { api } = await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback([report]);
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("Rename · failed")).toBeInTheDocument();
    const reportList = document.querySelector(".operation-report-list");
    expect(reportList).toBeInstanceOf(HTMLElement);
    const reportView = within(reportList as HTMLElement);
    expect(reportView.getByText(report.summary)).toBeInTheDocument();
    expect(reportView.getByText("old/source.txt -> new/source.txt")).toBeInTheDocument();
    expect(reportView.getByText(/Failed .* original delete failed/u)).toBeInTheDocument();
    expect(reportView.getByText(/Succeeded .* deleted original/u)).toBeInTheDocument();
    expect(reportView.getByText(/Skipped .* existing destination/u)).toBeInTheDocument();
    expect(reportView.getByText(/Canceled .* before copy/u)).toBeInTheDocument();
    expect(reportView.getByText(/s3:DeleteObject/u)).toBeInTheDocument();
    await user.click(reportView.getByLabelText("Retry rename operation"));
    expect(api.retryOperation).toHaveBeenCalledWith("op_report");
    expect(api.onReportsChanged).toHaveBeenCalled();
  });

  it("renders upload operation report details in the transfer drawer", async () => {
    const report: OperationReport = {
      id: "op_upload_report" as OperationId,
      kind: "upload",
      status: "succeeded",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "upload finished: 1 succeeded, 0 failed, 0 canceled, 1 skipped.",
      itemCount: 2,
      succeeded: 1,
      failed: 0,
      canceled: 0,
      details: [
        {
          key: "uploads/new-report.csv",
          status: "succeeded",
          message: "Upload complete.",
        },
        {
          key: "uploads/existing-report.csv",
          status: "skipped",
          message: "Skipped existing destination.",
        },
      ],
    };
    await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback([report]);
          return () => undefined;
        }),
      },
    });

    expect(await screen.findByText("Upload · succeeded")).toBeInTheDocument();
    const reportList = document.querySelector(".operation-report-list");
    expect(reportList).toBeInstanceOf(HTMLElement);
    const reportView = within(reportList as HTMLElement);
    expect(reportView.getByText(report.summary)).toBeInTheDocument();
    expect(reportView.getByText("uploads/new-report.csv")).toBeInTheDocument();
    expect(reportView.getByText(/Succeeded .* Upload complete\./u)).toBeInTheDocument();
    expect(reportView.getByText("uploads/existing-report.csv")).toBeInTheDocument();
    expect(reportView.getByText(/Skipped .* existing destination/u)).toBeInTheDocument();
    expect(reportView.queryByLabelText("Retry upload operation")).not.toBeInTheDocument();
    expect(reportView.queryByLabelText("Cancel upload operation")).not.toBeInTheDocument();
  });

  it("surfaces failed operation retry actions in the browser status", async () => {
    const report: OperationReport = {
      id: "op_retry_failed" as OperationId,
      kind: "delete",
      status: "failed",
      retryable: true,
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "delete finished: 0 succeeded, 1 failed, 0 canceled, 0 skipped.",
      itemCount: 1,
      succeeded: 0,
      failed: 1,
      canceled: 0,
      details: [
        {
          key: "old/source.txt",
          status: "failed",
          message: "Delete failed.",
        },
      ],
    };
    const { api } = await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback([report]);
          return () => undefined;
        }),
        retryOperation: vi.fn(async () => {
          throw new Error("Retry context expired.");
        }),
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("Retry delete operation"));

    expect(api.retryOperation).toHaveBeenCalledWith("op_retry_failed");
    expect(
      await screen.findByText("Retry operation failed: Retry context expired."),
    ).toBeInTheDocument();
  });

  it("does not offer operation retry for restored reports without live retry context", async () => {
    const report: OperationReport = {
      id: "op_restored_failed" as OperationId,
      kind: "rename",
      status: "failed",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "rename finished: 0 succeeded, 1 failed, 0 canceled, 0 skipped.",
      itemCount: 1,
      succeeded: 0,
      failed: 1,
      canceled: 0,
      details: [
        {
          key: "old/source.txt",
          targetKey: "new/source.txt",
          status: "failed",
          message: "Access denied.",
        },
      ],
    };
    const state = makeState();
    state.recentReports = [report];

    await renderWithMockApi({ appState: state });

    expect(await screen.findByText("Rename · failed")).toBeInTheDocument();
    expect(screen.queryByLabelText("Retry rename operation")).not.toBeInTheDocument();
  });

  it("indicates when additional operation reports are hidden", async () => {
    const reports: OperationReport[] = Array.from({ length: 4 }, (_, index) => ({
      id: `op_overflow_${index}` as OperationId,
      kind: "delete",
      status: "succeeded",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: `delete finished for batch ${index + 1}.`,
      itemCount: 1,
      succeeded: 1,
      failed: 0,
      canceled: 0,
      details: [],
    }));
    await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback(reports);
          return () => undefined;
        }),
      },
    });

    expect((await screen.findAllByText("delete finished for batch 1.")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("delete finished for batch 2.").length).toBeGreaterThan(0);
    expect(screen.getAllByText("delete finished for batch 3.").length).toBeGreaterThan(0);
    expect(screen.queryByText("delete finished for batch 4.")).not.toBeInTheDocument();
    expect(screen.getByText("1 more operation report(s)")).toBeInTheDocument();
  });

  it("indicates when additional operation report details are hidden", async () => {
    const details = Array.from({ length: 9 }, (_item, index) => ({
      key: `prefix/item-${index + 1}.txt`,
      status: "succeeded" as const,
      message: "Deleted current version.",
    }));
    const report: OperationReport = {
      id: "op_detail_overflow" as OperationId,
      kind: "delete",
      status: "succeeded",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "delete finished: 9 succeeded, 0 failed, 0 canceled, 0 skipped.",
      itemCount: details.length,
      succeeded: details.length,
      failed: 0,
      canceled: 0,
      details,
    };
    await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback([report]);
          return () => undefined;
        }),
      },
    });

    expect(await screen.findByText("Delete · succeeded")).toBeInTheDocument();
    const reportList = document.querySelector(".operation-report-list");
    expect(reportList).toBeInstanceOf(HTMLElement);
    const reportView = within(reportList as HTMLElement);
    expect(reportView.getByText("prefix/item-8.txt")).toBeInTheDocument();
    expect(reportView.queryByText("prefix/item-9.txt")).not.toBeInTheDocument();
    expect(reportView.getByText("1 more report item(s)")).toBeInTheDocument();
  });

  it("restores recent operation reports from persisted state", async () => {
    const report: OperationReport = {
      id: "op_recent" as OperationId,
      kind: "delete",
      status: "succeeded",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "delete finished: 2 succeeded, 0 failed, 0 canceled, 0 skipped.",
      itemCount: 2,
      succeeded: 2,
      failed: 0,
      canceled: 0,
      details: [
        {
          key: "old/a.txt",
          status: "succeeded",
          message: "Deleted current version.",
        },
      ],
    };
    const state = makeState();
    state.recentReports = [report];

    await renderWithMockApi({ appState: state });

    expect(await screen.findByText("Delete · succeeded")).toBeInTheDocument();
    expect(screen.getAllByText(report.summary).length).toBeGreaterThan(0);
    expect(screen.getByText("old/a.txt")).toBeInTheDocument();
  });

  it("shows recursive download unknown-total summaries in the transfer drawer", async () => {
    const report: OperationReport = {
      id: "op_download_prefix" as OperationId,
      kind: "download",
      status: "running",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary:
        "Download running: 3 queued, 3 discovered from prefixes, 1 complete, 2 KiB / 4 KiB downloaded. Prefix totals are still being discovered.",
      itemCount: 3,
      succeeded: 1,
      failed: 0,
      canceled: 0,
      details: [],
    };
    await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback([report]);
          return () => undefined;
        }),
      },
    });

    expect(await screen.findByText("Download · running")).toBeInTheDocument();
    expect(screen.getAllByText(/Prefix totals are still being discovered/u)).toHaveLength(2);
  });

  it("does not show recursive unknown-total wording for direct download summaries", async () => {
    const report: OperationReport = {
      id: "op_download_direct" as OperationId,
      kind: "download",
      status: "running",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "Download running: 2 queued, 1 complete, 2 KiB / 4 KiB downloaded.",
      itemCount: 2,
      succeeded: 1,
      failed: 0,
      canceled: 0,
      details: [],
    };
    await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback([report]);
          return () => undefined;
        }),
      },
    });

    expect(await screen.findByText("Download · running")).toBeInTheDocument();
    expect(screen.getAllByText(report.summary)).toHaveLength(2);
    expect(screen.queryByText(/Prefix totals are still being discovered/u)).not.toBeInTheDocument();
  });

  it("cancels a running operation from the transfer drawer report", async () => {
    const report: OperationReport = {
      id: "op_cancel_batch" as OperationId,
      kind: "delete",
      status: "running",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "Delete running: deleting 2 of 10 discovered object(s).",
      itemCount: 2,
      succeeded: 2,
      failed: 0,
      canceled: 0,
      details: [],
    };
    const { api } = await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback([report]);
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("Cancel delete operation"));

    expect(api.cancelOperation).toHaveBeenCalledWith("op_cancel_batch");
  });

  it("cancels a queued operation from the transfer drawer report", async () => {
    const report: OperationReport = {
      id: "op_cancel_queued" as OperationId,
      kind: "tag-edit",
      status: "queued",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "Tag edit queued.",
      itemCount: 0,
      succeeded: 0,
      failed: 0,
      canceled: 0,
      details: [],
    };
    const { api } = await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback([report]);
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("Cancel tag edit operation"));

    expect(api.cancelOperation).toHaveBeenCalledWith("op_cancel_queued");
  });

  it("surfaces failed operation cancellation actions in the browser status", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const report: OperationReport = {
      id: "op_cancel_failed" as OperationId,
      kind: "delete",
      status: "running",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:01.000Z",
      summary: "Delete running: deleting 2 of 10 discovered object(s).",
      itemCount: 2,
      succeeded: 2,
      failed: 0,
      canceled: 0,
      details: [],
    };
    const { api } = await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback([report]);
          return () => undefined;
        }),
        cancelOperation: vi.fn(async () => {
          throw new Error("Cancel request rejected.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("Cancel delete operation"));

      expect(api.cancelOperation).toHaveBeenCalledWith("op_cancel_failed");
      expect(
        await screen.findByText("Cancel operation failed: Cancel request rejected."),
      ).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not offer operation cancellation for canceling or terminal reports", async () => {
    const reports: OperationReport[] = [
      {
        id: "op_canceling" as OperationId,
        kind: "delete",
        status: "canceling",
        createdAt: "2026-06-06T00:00:00.000Z",
        updatedAt: "2026-06-06T00:00:01.000Z",
        summary: "Cancel requested.",
        itemCount: 2,
        succeeded: 1,
        failed: 0,
        canceled: 0,
        details: [],
      },
      {
        id: "op_succeeded" as OperationId,
        kind: "rename",
        status: "succeeded",
        createdAt: "2026-06-06T00:00:00.000Z",
        updatedAt: "2026-06-06T00:00:01.000Z",
        summary: "rename finished: 1 succeeded, 0 failed, 0 canceled, 0 skipped.",
        itemCount: 1,
        succeeded: 1,
        failed: 0,
        canceled: 0,
        details: [],
      },
      {
        id: "op_failed" as OperationId,
        kind: "metadata-rewrite",
        status: "failed",
        createdAt: "2026-06-06T00:00:00.000Z",
        updatedAt: "2026-06-06T00:00:01.000Z",
        summary: "metadata rewrite finished: 0 succeeded, 1 failed, 0 canceled, 0 skipped.",
        itemCount: 1,
        succeeded: 0,
        failed: 1,
        canceled: 0,
        details: [],
      },
    ];
    const { api } = await renderWithMockApi({
      api: {
        onReportsChanged: vi.fn((callback) => {
          callback(reports);
          return () => undefined;
        }),
      },
    });

    expect(await screen.findByText("Delete · canceling")).toBeInTheDocument();
    expect(screen.getByText("Rename · succeeded")).toBeInTheDocument();
    expect(screen.getByText("Metadata Rewrite · failed")).toBeInTheDocument();
    expect(screen.queryByLabelText("Cancel delete operation")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Cancel rename operation")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Cancel metadata rewrite operation")).not.toBeInTheDocument();
    expect(api.cancelOperation).not.toHaveBeenCalled();
  });
});

async function renderWithMockApi(
  options: {
    config?: Partial<RendererSnapshot["config"]>;
    capabilities?: Partial<RendererSnapshot["capabilities"]>;
    appState?: AppState;
    state?: Partial<BrowseTabState>;
    diagnostics?: RendererSnapshot["diagnostics"];
    transfers?: RendererSnapshot["transfers"];
    api?: Partial<BuckyApi>;
  } = {},
): Promise<{ api: BuckyApi }> {
  const state = options.appState ?? makeState(options.state);
  const snapshot = makeSnapshot(state);
  snapshot.config = {
    ...snapshot.config,
    ...options.config,
  };
  snapshot.capabilities = {
    ...snapshot.capabilities,
    ...options.capabilities,
  };
  snapshot.diagnostics = options.diagnostics ?? snapshot.diagnostics;
  snapshot.transfers = options.transfers ?? snapshot.transfers;
  const api = {
    ...makeApi(snapshot),
    ...options.api,
  } as BuckyApi;
  Object.defineProperty(window, "bucky", {
    configurable: true,
    value: api,
  });
  const { default: App } = await import("./App.js");
  render(<App />);
  return { api };
}

async function emitNativeMenuCommand(api: BuckyApi, command: NativeMenuCommand): Promise<void> {
  let listener: ((command: NativeMenuCommand) => void) | undefined;
  await waitFor(() => {
    listener = vi.mocked(api.onNativeMenuCommand).mock.calls.at(-1)?.[0];
    expect(listener).toBeDefined();
  });
  await act(async () => {
    listener?.(command);
    await Promise.resolve();
  });
}

function makeOperationReport(id: string, kind: OperationReport["kind"]): OperationReport {
  return {
    id: id as OperationId,
    kind,
    status: "queued",
    createdAt: "2026-06-06T00:00:00.000Z",
    updatedAt: "2026-06-06T00:00:00.000Z",
    summary: `${kind} queued.`,
    itemCount: 0,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
  };
}

async function runPaletteCommand(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  query: string,
): Promise<void> {
  await user.keyboard("{Control>}k{/Control}");
  const input = await screen.findByRole("textbox", { name: "Command palette" });
  await user.clear(input);
  await user.type(input, query);
  const results = document.querySelector(".palette-results");
  expect(results).toBeInstanceOf(HTMLElement);
  await user.click(within(results as HTMLElement).getByRole("button", { name: label }));
  await waitFor(() =>
    expect(screen.queryByRole("textbox", { name: "Command palette" })).not.toBeInTheDocument(),
  );
}

async function selectManifest(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  const objectList = await screen.findByRole("grid", { name: "Object list" });
  await user.click(within(objectList).getByRole("rowheader", { name: "manifest.json" }));
  await screen.findByText("s3://example-backups/manifest.json");
}

function expectPreviewOverlay(expectedText = '"ok": true'): HTMLElement {
  const dialog = screen.getByRole("dialog", { name: "Object preview" });
  const preview = dialog.querySelector(".preview-text");
  expect(preview).toBeInstanceOf(HTMLElement);
  expect(preview).toHaveTextContent(expectedText);
  return dialog;
}

function makeState(
  patch: Partial<BrowseTabState> = {},
  layoutPatch: Partial<AppState["layout"]> = {},
): AppState {
  const tab: BrowseTabState = {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "",
    filterText: "",
    selectedKeys: [],
    loaded: false,
    ...patch,
  };
  return {
    schemaVersion: 1,
    activeTabId: tab.id,
    tabs: [tab],
    layout: {
      inspectorOpen: true,
      transferDrawerOpen: true,
      diagnosticsOpen: false,
      ...layoutPatch,
    },
    recentReports: [],
  };
}

function makeSnapshot(state: AppState): RendererSnapshot {
  return {
    config: {
      schemaVersion: 1,
      rowSoftCeiling: 250_000,
      alwaysAskDownloadDirectory: false,
      verboseLogging: false,
      connections: [
        {
          id: connectionId,
          displayName: "AWS",
          provider: "aws-s3",
          endpoint: "https://s3.amazonaws.com",
          region: "us-east-1",
          addressing: "virtual",
          maskedAccessKeyId: "AKIA...TEST",
          skipTlsVerify: false,
          acceptedHttpWarning: true,
          pinnedBuckets: ["example-backups"],
          bucketRegions: {},
          status: "verified",
          secretStorage: "keyring",
          createdAt: "2026-06-06T00:00:00.000Z",
          updatedAt: "2026-06-06T00:00:00.000Z",
        },
      ],
    },
    state,
    capabilities: {
      keyringAvailable: true,
      importAwsReadable: true,
      importRcloneReadable: false,
      desktopIntegration: "electron-shell",
      warnings: [],
    },
    diagnostics: [],
    transfers: [],
  };
}

function makeActiveTabSwitchSnapshot(initialState: AppState): RendererSnapshot {
  const primaryTab = initialState.tabs[0]!;
  const secondTab: BrowseTabState = {
    ...primaryTab,
    id: "tab_second" as TabId,
    prefix: "archive/",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
  };
  return makeSnapshot({
    ...initialState,
    activeTabId: secondTab.id,
    tabs: [primaryTab, secondTab],
  });
}

function makeManifestDetails(): Awaited<ReturnType<BuckyApi["headObject"]>> {
  return {
    bucket: "example-backups",
    key: "manifest.json",
    escapedKey: "manifest.json",
    s3Uri: "s3://example-backups/manifest.json",
    size: 3481,
    lastModified: "2026-06-05T03:15:00.000Z",
    etag: "3fb17d47-1",
    checksum: { sha256: "abc123" },
    storageClass: "Standard",
    contentType: "application/json",
    contentDisposition: "",
    contentEncoding: "",
    cacheControl: "",
    metadata: { owner: "ops" },
    detectedRegion: "us-east-1",
  };
}

function makeScrollableNearEnd(element: HTMLElement): void {
  Object.defineProperty(element, "clientHeight", {
    configurable: true,
    value: 500,
  });
  Object.defineProperty(element, "scrollHeight", {
    configurable: true,
    value: 900,
  });
  Object.defineProperty(element, "scrollTop", {
    configurable: true,
    value: 180,
  });
}

function makeScrollableAwayFromEnd(element: HTMLElement): void {
  Object.defineProperty(element, "clientHeight", {
    configurable: true,
    value: 500,
  });
  Object.defineProperty(element, "scrollHeight", {
    configurable: true,
    value: 1200,
  });
  Object.defineProperty(element, "scrollTop", {
    configurable: true,
    value: 100,
  });
}

function deferred<T>(): {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
} {
  let resolve: ((value: T) => void) | undefined;
  let reject: ((error: unknown) => void) | undefined;
  const promise = new Promise<T>((innerResolve, innerReject) => {
    resolve = innerResolve;
    reject = innerReject;
  });
  return {
    promise,
    resolve: (value) => resolve?.(value),
    reject: (error) => reject?.(error),
  };
}

async function nextTick(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function makeLocalStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: vi.fn(() => values.clear()),
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    key: vi.fn((index: number) => Array.from(values.keys())[index] ?? null),
    removeItem: vi.fn((key: string) => values.delete(key)),
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
  };
}

function makeApi(snapshot: RendererSnapshot): BuckyApi {
  let currentState = snapshot.state;
  const currentSnapshot = (): RendererSnapshot => ({
    ...snapshot,
    state: currentState,
  });
  return {
    snapshot: vi.fn(async () => currentSnapshot()),
    providers: vi.fn(async () => []),
    capabilities: vi.fn(async () => snapshot.capabilities),
    createConnection: vi.fn(async (input) => {
      const createdAt = "2026-06-06T00:00:00.000Z";
      snapshot.config = {
        ...snapshot.config,
        connections: [
          ...snapshot.config.connections,
          {
            id: `conn_created_${snapshot.config.connections.length + 1}` as ConnectionId,
            displayName: input.displayName,
            provider: input.provider,
            endpoint: input.endpoint,
            region: input.region,
            addressing: input.addressing,
            maskedAccessKeyId: maskAccessKeyForTest(input.secret.accessKeyId),
            customCaBundlePath: input.customCaBundlePath,
            skipTlsVerify: input.skipTlsVerify,
            acceptedHttpWarning: input.acceptedHttpWarning,
            pinnedBuckets: input.pinnedBuckets,
            bucketRegions: {},
            status: "unverified" as const,
            secretStorage: "keyring" as const,
            createdAt,
            updatedAt: createdAt,
          },
        ],
      };
      return currentSnapshot();
    }),
    updateConnection: vi.fn(async (input) => {
      snapshot.config = {
        ...snapshot.config,
        connections: snapshot.config.connections.map((connection) =>
          connection.id === input.id ? { ...connection, ...input } : connection,
        ),
      };
      return currentSnapshot();
    }),
    removeConnection: vi.fn(async (id) => {
      snapshot.config = {
        ...snapshot.config,
        connections: snapshot.config.connections.filter((connection) => connection.id !== id),
      };
      return currentSnapshot();
    }),
    importCandidates: vi.fn(async () => []),
    importConnection: vi.fn(async () => currentSnapshot()),
    testConnection: vi.fn(async (id) => {
      const result = {
        ok: true,
        checkedAt: "2026-06-06T00:00:00.000Z",
        message: "Connected. 1 bucket(s) visible or pinned.",
      };
      snapshot.config = {
        ...snapshot.config,
        connections: snapshot.config.connections.map((connection) =>
          connection.id === id
            ? {
                ...connection,
                status: "verified" as const,
                lastValidation: result,
              }
            : connection,
        ),
      };
      return result;
    }),
    listBuckets: vi.fn(async () => [
      {
        name: "example-backups",
        status: "verified" as const,
        manuallyPinned: false,
      },
    ]),
    deleteBucket: vi.fn(async () => undefined),
    rememberBucketRegion: vi.fn(async (rememberedConnectionId, bucket, region) => {
      snapshot.config = {
        ...snapshot.config,
        connections: snapshot.config.connections.map((connection) =>
          connection.id === rememberedConnectionId
            ? {
                ...connection,
                bucketRegions: {
                  ...connection.bucketRegions,
                  [bucket]: region,
                },
              }
            : connection,
        ),
      };
      return currentSnapshot();
    }),
    bucketVersioning: vi.fn(async () => undefined),
    listPrefix: vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "prefix:configs/",
          type: "prefix" as const,
          key: "configs/",
          displayName: "configs",
        },
        {
          id: "object:manifest.json",
          type: "object" as const,
          key: "manifest.json",
          displayName: "manifest.json",
          size: 3481,
          lastModified: "2026-06-05T03:15:00.000Z",
          storageClass: "Standard",
          contentType: "application/json",
        },
        {
          id: "object:README.md",
          type: "object" as const,
          key: "README.md",
          displayName: "README.md",
          size: 1200,
          lastModified: "2026-03-12T10:00:00.000Z",
          storageClass: "Standard",
          contentType: "text/markdown",
        },
      ],
      isTruncated: false,
      loadedCount: 3,
      statusMessage: "End of prefix.",
    })),
    cancelListPrefixRequest: vi.fn(),
    directJump: vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "configs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "configs/",
        rows: [
          {
            id: "object:configs/app.json",
            type: "object" as const,
            key: "configs/app.json",
            displayName: "app.json",
            size: 100,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    })),
    headObject: vi.fn(async (_connectionId, _bucket, _key, includeTags = false) => ({
      bucket: "example-backups",
      key: "manifest.json",
      escapedKey: "manifest.json",
      s3Uri: "s3://example-backups/manifest.json",
      size: 3481,
      lastModified: "2026-06-05T03:15:00.000Z",
      etag: "3fb17d47-1",
      checksum: { sha256: "abc123" },
      storageClass: "Standard",
      contentType: "application/json",
      contentDisposition: "",
      contentEncoding: "",
      cacheControl: "",
      metadata: { owner: "ops" },
      tags: includeTags ? { env: "prod", team: "platform" } : undefined,
      detectedRegion: "us-east-1",
    })),
    preview: vi.fn(async () => ({
      kind: "json" as const,
      title: "manifest.json",
      contentType: "application/json",
      bytesFetched: 18,
      text: '{\n  "ok": true\n}',
    })),
    cancelPreviewRequest: vi.fn(),
    presign: vi.fn(async () => ({
      url: "https://signed.example.test",
      expiresInSeconds: 900,
      warnings: [],
    })),
    startDownload: vi.fn(),
    startUpload: vi.fn(),
    startDelete: vi.fn(),
    startRename: vi.fn(),
    startTagEdit: vi.fn(),
    startMetadataRewrite: vi.fn(),
    cancelTransfer: vi.fn(),
    retryTransfer: vi.fn(async () => ({
      id: "op_retry" as OperationId,
      kind: "download" as const,
      status: "queued" as const,
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
      summary: "Retry queued.",
      itemCount: 0,
      succeeded: 0,
      failed: 0,
      canceled: 0,
      details: [],
    })),
    cancelOperation: vi.fn(),
    retryOperation: vi.fn(async () => ({
      id: "op_retry_operation" as OperationId,
      kind: "rename" as const,
      status: "queued" as const,
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
      summary: "Retry queued.",
      itemCount: 0,
      succeeded: 0,
      failed: 0,
      canceled: 0,
      details: [],
    })),
    setDownloadPreferences: vi.fn(async (directory, alwaysAsk) => {
      snapshot.config = {
        ...snapshot.config,
        defaultDownloadDirectory: directory,
        alwaysAskDownloadDirectory: alwaysAsk,
      };
      return currentSnapshot();
    }),
    setRowSoftCeiling: vi.fn(async (ceiling) => {
      snapshot.config = {
        ...snapshot.config,
        rowSoftCeiling: ceiling,
      };
      return currentSnapshot();
    }),
    setVerboseLogging: vi.fn(async (verbose) => {
      snapshot.config = {
        ...snapshot.config,
        verboseLogging: verbose,
      };
      return currentSnapshot();
    }),
    chooseDirectory: vi.fn(async () => "/tmp/bucky-downloads"),
    chooseSavePath: vi.fn(async () => "/tmp/bucky-downloads/custom-manifest.json"),
    chooseUploadPaths: vi.fn(async () => ["/tmp/bucky-uploads/manifest.json"]),
    droppedFilePaths: vi.fn(async (files: File[]) => files.map((file) => file.name)),
    localPathExists: vi.fn(async () => false),
    revealPath: vi.fn(),
    openPath: vi.fn(),
    updateTab: vi.fn(async (tab) => {
      const tabs = currentState.tabs.some((item) => item.id === tab.id)
        ? currentState.tabs.map((item) => (item.id === tab.id ? tab : item))
        : [...currentState.tabs, tab];
      currentState = {
        ...currentState,
        activeTabId: tab.id,
        tabs,
      };
      return currentState;
    }),
    closeTab: vi.fn(async (closedTabId) => {
      const remaining = currentState.tabs.filter((tab) => tab.id !== closedTabId);
      const tabs = remaining.length > 0 ? remaining : currentState.tabs;
      currentState = {
        ...currentState,
        activeTabId:
          currentState.activeTabId === closedTabId ? tabs[0]?.id : currentState.activeTabId,
        tabs,
      };
      return currentState;
    }),
    setLayout: vi.fn(async (layout) => {
      currentState = {
        ...currentState,
        layout,
      };
      return currentState;
    }),
    onTransfersChanged: vi.fn(() => () => undefined),
    onReportsChanged: vi.fn(() => () => undefined),
    onSnapshotChanged: vi.fn(() => () => undefined),
    onNativeMenuCommand: vi.fn(() => () => undefined),
  };
}

function maskAccessKeyForTest(accessKeyId: string): string {
  return accessKeyId.length <= 8
    ? "*".repeat(accessKeyId.length)
    : `${accessKeyId.slice(0, 4)}...${accessKeyId.slice(-4)}`;
}
