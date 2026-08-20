import { describe, expect, it, vi } from "vitest";
import { DEFAULT_PRESIGN_SECONDS } from "./constants.js";
import { contentDispositionForFilename, formatBytes, formatDuration } from "./modelFormatting.js";
import { clampPresignExpiry } from "./modelPresign.js";
import type { PresignRequest } from "./types.js";

describe("shared model presign helpers", () => {
  it("builds safe content-disposition overrides for presigned filenames", () => {
    const disposition = contentDispositionForFilename('résumé"\nreport.txt');
    const reserved = contentDispositionForFilename("report!*'().txt");
    const c1Control = contentDispositionForFilename("report\u0085next.txt");
    const pathLike = contentDispositionForFilename("reports/manifest\\latest.json");

    expect(disposition).toBe(
      'attachment; filename="r_sum_\\"_report.txt"; filename*=UTF-8\'\'r%C3%A9sum%C3%A9%22_report.txt',
    );
    expect(reserved).toBe(
      "attachment; filename=\"report!*'().txt\"; filename*=UTF-8''report%21%2A%27%28%29.txt",
    );
    expect(c1Control).toBe(
      "attachment; filename=\"report_next.txt\"; filename*=UTF-8''report_next.txt",
    );
    expect(pathLike).toBe(
      "attachment; filename=\"reports_manifest_latest.json\"; filename*=UTF-8''reports_manifest_latest.json",
    );
    expect(disposition).not.toContain("\n");
    expect(c1Control).not.toContain("\u0085");
    expect(c1Control).not.toContain("%C2%85");
    expect(pathLike).not.toContain("/");
    expect(pathLike).not.toContain("\\");
    expect(pathLike).not.toContain("%2F");
    expect(pathLike).not.toContain("%5C");
    expect(contentDispositionForFilename("   ")).toBeUndefined();
    expect(contentDispositionForFilename(123)).toBeUndefined();
  });

  it("formats byte counts and presign clamp durations for user-facing warnings", () => {
    expect(formatBytes()).toBe("-");
    expect(formatBytes(999)).toBe("999 B");
    expect(formatBytes(1024)).toBe("1.00 KiB");
    expect(formatBytes(10 * 1024)).toBe("10.0 KiB");
    expect(formatBytes(5 * 1024 * 1024 * 1024 * 1024)).toBe("5.00 TiB");

    expect(formatDuration(59)).toBe("59s");
    expect(formatDuration(90)).toBe("2m");
    expect(formatDuration(7200)).toBe("2h");
    expect(formatDuration(172_800)).toBe("2d");
  });

  it("clamps presign expiry to session lifetime", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-13T12:00:00.000Z"));
    try {
      const request: PresignRequest = {
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        expiresInSeconds: 10_000,
      };
      const result = clampPresignExpiry(request, "2026-06-13T12:02:00.000Z");

      expect(result.expiresInSeconds).toBe(120);
      expect(result.warnings.length).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("normalizes malformed presign expiry inputs before clamping", () => {
    const request: PresignRequest = {
      connectionId: "conn" as PresignRequest["connectionId"],
      bucket: "bucket",
      key: "key",
      expiresInSeconds: Number.NaN,
    };

    expect(clampPresignExpiry(request).expiresInSeconds).toBe(DEFAULT_PRESIGN_SECONDS);
    expect(clampPresignExpiry({ ...request, expiresInSeconds: 0 }).expiresInSeconds).toBe(1);
    expect(clampPresignExpiry({ ...request, expiresInSeconds: 90.8 }).expiresInSeconds).toBe(90);
    expect(
      clampPresignExpiry({ ...request, expiresInSeconds: "900" as unknown as number })
        .expiresInSeconds,
    ).toBe(900);
  });

  it("warns for temporary presign credentials even when expiration is unknown", () => {
    const request: PresignRequest = {
      connectionId: "conn" as PresignRequest["connectionId"],
      bucket: "bucket",
      key: "key",
      expiresInSeconds: 10_000,
    };

    const unknown = clampPresignExpiry(request, undefined, true);
    const malformed = clampPresignExpiry(request, "not-a-date", true);

    expect(unknown.expiresInSeconds).toBe(10_000);
    expect(unknown.warnings).toContain(
      "This connection uses temporary credentials; the URL expires when the session token expires.",
    );
    expect(malformed.expiresInSeconds).toBe(10_000);
    expect(malformed.warnings).toContain(
      "Session expiration could not be parsed; expiry was not session-clamped.",
    );
  });

  it("warns when temporary presign credentials are already expired", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-13T12:00:00.000Z"));
    try {
      const request: PresignRequest = {
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        expiresInSeconds: 900,
      };

      const result = clampPresignExpiry(request, "2026-06-13T11:59:30.000Z", true);

      expect(result.expiresInSeconds).toBe(1);
      expect(result.warnings).toContain(
        "Session expiration is already past; refresh credentials before sharing this URL.",
      );
      expect(result.warnings).toContain("Expiry was clamped to 1s.");
    } finally {
      vi.useRealTimers();
    }
  });
});
