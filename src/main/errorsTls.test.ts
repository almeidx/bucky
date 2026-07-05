import { describe, expect, it } from "vitest";
import { normalizeError } from "./errors.js";

describe("normalizeError TLS failures", () => {
  it("gives custom CA bundle failures a path-focused TLS hint", () => {
    const result = normalizeError(new Error("Custom CA bundle could not be read: /tmp/ca.pem"));

    expect(result).toEqual(
      expect.objectContaining({
        category: "tls",
        message: "The configured custom CA bundle could not be read.",
        hint: expect.stringContaining("custom CA bundle path"),
      }),
    );
  });

  it("does not treat incidental tls substrings in local paths as certificate failures", () => {
    const error = Object.assign(
      new Error("ENAMETOOLONG: name too long, lstat '/tmp/bucky-probe-error-TLSrz1/file'"),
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

  it.each([
    [
      { name: "Error", message: "self-signed certificate in certificate chain" },
      "TLS certificate problem",
    ],
    [{ name: "Error", message: "TLS handshake failed" }, "TLS certificate problem"],
    [
      {
        name: "Error",
        code: "ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION",
        message: "ssl routines:tlsv1 alert protocol version",
      },
      "TLS certificate problem",
    ],
    [
      { name: "Error", code: "ERR_TLS_HANDSHAKE_TIMEOUT", message: "handshake timed out" },
      "TLS certificate problem",
    ],
  ])("maps certificate failures to CA guidance", (error, title) => {
    const result = normalizeError(error, "test connection");

    expect(result).toEqual(
      expect.objectContaining({
        category: "tls",
        title,
        hint: expect.stringContaining("custom CA bundle"),
      }),
    );
  });
});
