import { describe, expect, it, vi } from "vitest";
import { createE2eMockApi } from "./e2eMock.js";
import type { RendererSnapshot } from "../shared/types.js";

describe("E2E preload mock connections", () => {
  it("updates deterministic connection snapshots without exposing secrets", async () => {
    const api = createE2eMockApi();
    const snapshotCallback = vi.fn<(next: RendererSnapshot) => void>();
    const unsubscribe = api.onSnapshotChanged(snapshotCallback);

    const created = await api.createConnection({
      displayName: "Archive account",
      provider: "minio",
      endpoint: "http://127.0.0.1:9000",
      region: "us-east-1",
      addressing: "path",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
      acceptedTlsWarning: false,
      pinnedBuckets: [" reports ", "reports", "logs"],
      secret: {
        accessKeyId: "AKIAE2ETEST",
        secretAccessKey: "secret",
      },
    });
    const createdConnection = created.config.connections.at(-1);

    if (!createdConnection) {
      throw new Error("E2E mock should append created connections.");
    }

    expect(createdConnection).toMatchObject({
      id: "conn_e2e_2",
      displayName: "Archive account",
      provider: "minio",
      endpoint: "http://127.0.0.1:9000",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA...TEST",
      acceptedHttpWarning: true,
      acceptedTlsWarning: false,
      pinnedBuckets: ["reports", "logs"],
      status: "unverified",
      secretStorage: "safe-storage",
    });
    expect(createdConnection).not.toHaveProperty("plaintextSecret");

    const updated = await api.updateConnection({
      id: createdConnection.id,
      displayName: "Archive account updated",
      provider: "cloudflare-r2",
      endpoint: "https://account.example.com",
      region: "eu-west-1",
      addressing: "virtual",
      skipTlsVerify: true,
      acceptedHttpWarning: false,
      acceptedTlsWarning: true,
      pinnedBuckets: ["logs"],
      customCaBundlePath: "/tmp/bucky-ca.pem",
      secret: {
        accessKeyId: "UPDATEDKEY9999",
        secretAccessKey: "rotated",
      },
    });
    const updatedConnection = updated.config.connections.find(
      (connection) => connection.id === createdConnection.id,
    );

    expect(updatedConnection).toMatchObject({
      displayName: "Archive account updated",
      provider: "cloudflare-r2",
      endpoint: "https://account.example.com",
      region: "eu-west-1",
      addressing: "virtual",
      maskedAccessKeyId: "UPDA...9999",
      skipTlsVerify: true,
      acceptedHttpWarning: false,
      acceptedTlsWarning: true,
      customCaBundlePath: "/tmp/bucky-ca.pem",
      pinnedBuckets: ["logs"],
    });

    const cleared = await api.updateConnection({
      id: createdConnection.id,
      customCaBundlePath: undefined,
    });
    expect(
      cleared.config.connections.find((connection) => connection.id === createdConnection.id)
        ?.customCaBundlePath,
    ).toBeUndefined();

    const removed = await api.removeConnection(createdConnection.id);
    expect(removed.config.connections.map((connection) => connection.id)).not.toContain(
      createdConnection.id,
    );

    await expect(
      api.updateConnection({
        id: "conn_missing" as Parameters<typeof api.updateConnection>[0]["id"],
        displayName: "Missing",
      }),
    ).rejects.toThrow("Connection not found.");
    unsubscribe();

    expect(snapshotCallback).toHaveBeenCalledTimes(4);
    expect(snapshotCallback).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        config: expect.objectContaining({
          connections: expect.arrayContaining([
            expect.objectContaining({ id: createdConnection.id }),
          ]),
        }),
      }),
    );
    expect(snapshotCallback).toHaveBeenLastCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          connections: expect.not.arrayContaining([
            expect.objectContaining({ id: createdConnection.id }),
          ]),
        }),
      }),
    );
  });

  it("normalizes fallback connection inputs in the deterministic mock", async () => {
    const api = createE2eMockApi();
    const created = await api.createConnection({
      displayName: " ",
      provider: "unknown-provider",
      endpoint: 42,
      region: "",
      addressing: "virtual",
      skipTlsVerify: "yes",
      acceptedHttpWarning: "yes",
      acceptedTlsWarning: "yes",
      pinnedBuckets: "logs",
      secret: undefined,
    } as unknown as Parameters<typeof api.createConnection>[0]);
    const createdConnection = created.config.connections.at(-1);

    if (!createdConnection) {
      throw new Error("E2E mock should append fallback-normalized connections.");
    }

    expect(createdConnection).toMatchObject({
      displayName: "Untitled connection",
      provider: "custom",
      endpoint: "",
      region: "us-east-1",
      addressing: "virtual",
      maskedAccessKeyId: "",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      acceptedTlsWarning: false,
      pinnedBuckets: [],
    });

    const remembered = await api.rememberBucketRegion(createdConnection.id, "logs", "us-west-2");
    expect(remembered.config.connections[0]?.bucketRegions.logs).toBeUndefined();
    expect(
      remembered.config.connections.find((connection) => connection.id === createdConnection.id)
        ?.bucketRegions.logs,
    ).toBe("us-west-2");

    const updated = await api.updateConnection({
      id: createdConnection.id,
      displayName: 7,
      provider: "unknown-provider",
      endpoint: 10,
      region: "",
      addressing: "invalid",
      pinnedBuckets: [" logs ", 7, "", "logs"],
      secret: {
        accessKeyId: " ",
        secretAccessKey: "rotated",
      },
    } as unknown as Parameters<typeof api.updateConnection>[0]);
    expect(updated.config.connections.at(-1)).toMatchObject({
      displayName: "Untitled connection",
      provider: "custom",
      endpoint: "",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "",
      pinnedBuckets: ["logs"],
    });
  });
});
