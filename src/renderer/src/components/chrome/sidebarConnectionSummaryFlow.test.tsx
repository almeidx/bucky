/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, RendererSnapshot } from "../../../../shared/types.js";
import {
  installAppTestHooks,
  makeSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("sidebar connection summary flow", () => {
  installAppTestHooks();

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

    expect(await screen.findByLabelText("Bucket count: 2")).toHaveTextContent("2");
    expect(screen.getByLabelText("Connection count: 2")).toHaveTextContent("2");
    expect(
      screen.getByRole("button", { name: "Select connection Archive Account" }),
    ).toHaveTextContent("Backblaze B2 S3 · us-west-004");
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
    const connectionRow = screen.getByRole("button", {
      name: "Select connection Local Object Store",
    });
    expect(connectionRow).toHaveTextContent("Custom S3-compatible");
    expect(connectionRow).not.toHaveTextContent(/Custom S3-compatible · ·/u);
    const browserStatus = screen.getByLabelText("Browser status");
    expect(within(browserStatus).getByText("Local Object Store")).toBeInTheDocument();
    expect(within(browserStatus).queryByText(/Local Object Store ·/u)).not.toBeInTheDocument();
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
    expect(connectionRow).toHaveTextContent("custom");
    expect(connectionRow).toHaveAccessibleDescription(
      "Custom S3-compatible · us-east-1 · custom Not tested",
    );
  });
});
