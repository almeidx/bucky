import { describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../../../shared/types.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import { validateConnectionFormSubmit } from "./connectionFormSubmitValidation.js";

describe("connectionFormSubmitValidation", () => {
  it("returns TanStack field errors for required new connection fields", () => {
    expect(
      validateConnectionFormSubmit(formValues({ displayName: "", endpoint: "", region: "" })),
    ).toEqual({
      fields: {
        accessKeyId: "Access key ID is required.",
        displayName: "Display name is required.",
        endpoint: "Endpoint URL is required.",
        region: "Region is required.",
        secretAccessKey: "Secret access key is required.",
      },
    });
  });

  it("blocks partial credential replacements while editing connections", () => {
    expect(
      validateConnectionFormSubmit(
        formValues({ accessKeyId: "AKIA_REPLACED", secretAccessKey: "" }),
        connectionMetadata(),
      ),
    ).toEqual({
      fields: {
        secretAccessKey: "Secret access key is required.",
      },
    });
  });

  it("requires HTTP warning acceptance when credentials would cross HTTP", () => {
    expect(
      validateConnectionFormSubmit(
        formValues({
          acceptedHttpWarning: false,
          accessKeyId: "MINIO_ACCESS",
          endpoint: "http://127.0.0.1:9000",
          secretAccessKey: "MINIO_SECRET",
        }),
      ),
    ).toEqual({
      fields: {
        acceptedHttpWarning: "Accept the HTTP credential warning to save this connection.",
      },
    });
  });

  it("requires TLS warning acceptance when verification is skipped with credentials", () => {
    expect(
      validateConnectionFormSubmit(
        formValues({
          acceptedTlsWarning: false,
          accessKeyId: "MINIO_ACCESS",
          secretAccessKey: "MINIO_SECRET",
          skipTlsVerify: true,
        }),
      ),
    ).toEqual({
      fields: {
        acceptedTlsWarning: "Accept the TLS verification warning to save this connection.",
      },
    });
  });

  it("allows metadata-only edits without replacement credential fields", () => {
    expect(validateConnectionFormSubmit(formValues(), connectionMetadata())).toBeUndefined();
  });

  it("validates session expiration before replacing stored credentials", () => {
    expect(
      validateConnectionFormSubmit(
        formValues({
          accessKeyId: "AKIA_REPLACED",
          secretAccessKey: "replacement-secret",
          sessionExpiresAt: "not-a-date",
        }),
        connectionMetadata(),
      ),
    ).toEqual({
      fields: {
        sessionExpiresAt: "Enter a valid ISO 8601 timestamp.",
        sessionToken: "Session token is required when an expiration is set.",
      },
    });

    expect(
      validateConnectionFormSubmit(
        formValues({
          accessKeyId: "AKIA_REPLACED",
          secretAccessKey: "replacement-secret",
          sessionExpiresAt: "2026-06-30T12:00:00Z",
          sessionToken: "session-token",
        }),
        connectionMetadata(),
      ),
    ).toBeUndefined();
  });

  it("requires explicit plaintext storage acceptance only when a secret save needs it", () => {
    expect(
      validateConnectionFormSubmit(
        formValues({ accessKeyId: "AKIA", secretAccessKey: "secret" }),
        undefined,
        { keyringAvailable: false },
      ),
    ).toEqual({
      fields: {
        acceptPlaintextStorage: "Accept plaintext credential storage to save this connection.",
      },
    });
    expect(
      validateConnectionFormSubmit(formValues(), connectionMetadata(), { keyringAvailable: false }),
    ).toBeUndefined();
  });
});

function formValues(overrides: Partial<ConnectionFormValues> = {}): ConnectionFormValues {
  return {
    displayName: "Local MinIO",
    provider: "minio",
    endpoint: "https://minio.example.test",
    region: "us-east-1",
    addressing: "path",
    accessKeyId: "",
    secretAccessKey: "",
    sessionToken: "",
    sessionExpiresAt: "",
    customCaBundlePath: "",
    skipTlsVerify: false,
    acceptedHttpWarning: false,
    acceptedTlsWarning: false,
    acceptPlaintextStorage: false,
    pinnedBuckets: "",
    ...overrides,
  };
}

function connectionMetadata(): ConnectionMetadata {
  return {
    id: "connection-1" as ConnectionId,
    displayName: "Production",
    provider: "aws-s3",
    endpoint: "https://s3.us-east-1.amazonaws.com",
    region: "us-east-1",
    addressing: "virtual",
    maskedAccessKeyId: "AKIA...TEST",
    secretStorage: "keyring",
    customCaBundlePath: undefined,
    bucketRegions: {},
    skipTlsVerify: false,
    acceptedHttpWarning: false,
    acceptedTlsWarning: false,
    pinnedBuckets: [],
    status: "unverified",
    createdAt: "2026-06-21T12:00:00.000Z",
    updatedAt: "2026-06-21T12:00:00.000Z",
  };
}
