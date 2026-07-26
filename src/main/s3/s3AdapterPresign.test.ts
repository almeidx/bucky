import { beforeEach, describe, expect, it, vi } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import { DEFAULT_PRESIGN_SECONDS } from "../../shared/constants.js";
import type { ConnectionId, PresignRequest } from "../../shared/types.js";

describe("S3Adapter presign", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("presigns with expiry clamping", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-13T12:00:00.000Z"));
    const adapter = await createAdapter({
      sessionExpiresAt: "2026-06-13T12:01:00.000Z",
      sessionToken: "token",
    });
    awsMock.signedUrl.mockResolvedValue("https://signed.example.test");
    try {
      const result = await adapter.presign({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "manifest.json",
        expiresInSeconds: 10_000,
        filename: 'résumé"\nreport.json',
      });

      expect(result.url).toBe("https://signed.example.test");
      expect(result.expiresInSeconds).toBe(60);
      expect(result.warnings.length).toBeGreaterThan(0);
      expect(awsMock.signedUrl.mock.calls[0]?.[1]?.input).toEqual(
        expect.objectContaining({
          ResponseContentDisposition:
            'attachment; filename="r_sum_\\"_report.json"; filename*=UTF-8\'\'r%C3%A9sum%C3%A9%22_report.json',
        }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("warns for temporary presign credentials without a parseable expiration", async () => {
    const adapter = await createAdapter({
      sessionToken: "token",
      sessionExpiresAt: "not-a-date",
    });
    awsMock.signedUrl.mockResolvedValue("https://signed.example.test");

    const result = await adapter.presign({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "manifest.json",
      expiresInSeconds: 600,
    });

    expect(result.expiresInSeconds).toBe(600);
    expect(result.warnings).toContain(
      "This connection uses temporary credentials; the URL expires when the session token expires.",
    );
    expect(result.warnings).toContain(
      "Session expiration could not be parsed; expiry was not session-clamped.",
    );
  });

  it("normalizes malformed presign inputs before signing", async () => {
    const adapter = await createAdapter();
    awsMock.signedUrl.mockResolvedValue("https://signed.example.test");

    const result = await adapter.presign({
      connectionId: " conn " as ConnectionId,
      bucket: " bucket ",
      key: " manifest.json ",
      expiresInSeconds: Number.NaN,
      filename: { unsafe: true } as unknown as string,
    });

    expect(result.expiresInSeconds).toBe(DEFAULT_PRESIGN_SECONDS);
    expect(awsMock.signedUrl.mock.calls[0]?.[1]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " manifest.json ",
        ResponseContentDisposition: undefined,
      }),
    );
    expect(awsMock.signedUrl.mock.calls[0]?.[2]).toEqual({
      expiresIn: DEFAULT_PRESIGN_SECONDS,
    });
  });

  it("defaults non-number presign expiries before signing", async () => {
    const adapter = await createAdapter();
    awsMock.signedUrl.mockResolvedValue("https://signed.example.test");

    const result = await adapter.presign({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "manifest.json",
      expiresInSeconds: "900" as unknown as number,
    });

    expect(result.expiresInSeconds).toBe(DEFAULT_PRESIGN_SECONDS);
    expect(awsMock.signedUrl.mock.calls[0]?.[2]).toEqual({
      expiresIn: DEFAULT_PRESIGN_SECONDS,
    });
  });

  it("rejects malformed presign identity before signing", async () => {
    const adapter = await createAdapter();

    await expect(adapter.presign(null as unknown as PresignRequest)).rejects.toThrow(
      "Presign request must be an object.",
    );
    await expect(
      adapter.presign({
        connectionId: " ",
        bucket: "bucket",
        key: "manifest.json",
        expiresInSeconds: 900,
      } as PresignRequest),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      adapter.presign({
        connectionId: "conn" as ConnectionId,
        bucket: {},
        key: "manifest.json",
        expiresInSeconds: 900,
      } as unknown as PresignRequest),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.presign({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "",
        expiresInSeconds: 900,
      }),
    ).rejects.toThrow("Object key must not be empty.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.signedUrl).not.toHaveBeenCalled();
  });
});
