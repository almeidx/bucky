import { describe, expect, it } from "vitest";
import { normalizeError } from "./errors.js";

describe("normalizeError transport and TLS failures", () => {
  it.each([
    [{ name: "Error", code: "ECONNRESET", message: "socket hang up" }, "ECONNRESET"],
    [{ name: "TimeoutError", message: "connect timed out" }, "connect timed out"],
    [{ name: "Error", code: "EAI_AGAIN", message: "temporary DNS failure" }, "EAI_AGAIN"],
    [{ name: "Error", code: "EHOSTUNREACH", message: "No route to host" }, "EHOSTUNREACH"],
    [{ name: "Error", code: "ENETUNREACH", message: "Network unreachable" }, "ENETUNREACH"],
    [{ name: "Error", code: "ECONNABORTED", message: "socket aborted" }, "ECONNABORTED"],
    [{ name: "Error", code: "EPIPE", message: "broken pipe" }, "EPIPE"],
    [{ name: "Error", code: "ETIMEDOUT", message: "provider did not respond" }, "ETIMEDOUT"],
  ])("maps transport failure %s to endpoint guidance", (error, marker) => {
    const result = normalizeError(error, "list prefix");

    expect(result).toEqual(
      expect.objectContaining({
        category: "network",
        title: "Endpoint unreachable",
        hint: expect.stringContaining("proxy environment variables"),
      }),
    );
    expect(result.redactedDetail).toContain(marker);
  });

  it("maps nested Linux socket failures to endpoint guidance", () => {
    const result = normalizeError(
      {
        name: "ProviderError",
        message: "request failed",
        cause: {
          cause: {
            code: "EHOSTUNREACH",
            message: "No route to host",
          },
        },
      },
      "test connection",
    );

    expect(result).toEqual(
      expect.objectContaining({
        category: "network",
        message: "Bucky could not reach the endpoint.",
        hint: expect.stringContaining("network"),
      }),
    );
    expect(result.redactedDetail).toContain("EHOSTUNREACH");
  });

  it("does not treat incidental dns substrings in local paths as network failures", () => {
    const error = Object.assign(
      new Error("ENAMETOOLONG: name too long, lstat '/tmp/bucky-probe-error-slzdns/file'"),
      { code: "ENAMETOOLONG" },
    );
    const result = normalizeError(error, "download object");

    expect(result).toEqual(
      expect.objectContaining({
        category: "unknown",
        title: "Provider error",
        message: expect.stringContaining("ENAMETOOLONG"),
      }),
    );
  });

  it("maps wrapped transport causes to endpoint guidance", () => {
    const cause = Object.assign(new Error("connect ETIMEDOUT 10.0.0.1:9000"), {
      code: "ETIMEDOUT",
    });
    const result = normalizeError(new Error("Provider request failed", { cause }), "download");
    const numericCodeCause = Object.assign(new Error("connect ECONNREFUSED 10.0.0.1:9000"), {
      code: 111,
    });
    const numericCodeResult = normalizeError(
      new Error("Provider request failed", { cause: numericCodeCause }),
      "download",
    );

    expect(result).toEqual(
      expect.objectContaining({
        category: "network",
        message: "Bucky could not reach the endpoint.",
      }),
    );
    expect(numericCodeResult).toEqual(
      expect.objectContaining({
        category: "network",
        message: "Bucky could not reach the endpoint.",
      }),
    );
  });

  it("maps non-Error wrapped transport causes to endpoint guidance", () => {
    const result = normalizeError(
      {
        name: "ProviderError",
        message: "request failed",
        cause: {
          code: "ENOTFOUND",
          message: "DNS lookup failed",
        },
      },
      "list prefix",
    );

    expect(result).toEqual(
      expect.objectContaining({
        category: "network",
        hint: expect.stringContaining("endpoint URL"),
      }),
    );
  });

  it("maps nested non-Error wrapped transport causes to endpoint guidance", () => {
    const result = normalizeError(
      {
        name: "ProviderError",
        message: "request failed",
        cause: {
          code: null,
          message: "outer provider wrapper",
          cause: {
            message: null,
            code: "ENOTFOUND",
            cause: "nested DNS lookup failed",
          },
        },
      },
      "list prefix",
    );

    expect(result).toEqual(
      expect.objectContaining({
        category: "network",
        hint: expect.stringContaining("endpoint URL"),
      }),
    );
    expect(result.redactedDetail).toContain("nested DNS lookup failed");
    expect(result.redactedDetail).toContain("ENOTFOUND");

    const metadataLess = normalizeError(
      {
        name: "ProviderError",
        message: "request failed",
        cause: {
          cause: {
            cause: "connection refused by endpoint",
          },
        },
      },
      "list prefix",
    );

    expect(metadataLess).toEqual(
      expect.objectContaining({
        category: "network",
        hint: expect.stringContaining("endpoint URL"),
      }),
    );
    expect(metadataLess.redactedDetail).toContain("connection refused by endpoint");
  });

  it("maps primitive wrapped transport causes to endpoint guidance", () => {
    const result = normalizeError(
      {
        name: "ProviderError",
        message: "request failed",
        cause: "connection refused by endpoint",
      },
      "list prefix",
    );

    expect(result).toEqual(
      expect.objectContaining({
        category: "network",
        hint: expect.stringContaining("endpoint URL"),
      }),
    );
  });
});
