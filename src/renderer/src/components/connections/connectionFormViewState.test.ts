import { describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../../../shared/types.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import {
  connectionFormHasUnsavedChanges,
  connectionFormViewState,
} from "./connectionFormViewState.js";

describe("connectionFormViewState", () => {
  it("requires full credentials for new connections", () => {
    expect(connectionFormViewState(formValues())).toEqual({
      missingCredentialPair: false,
      replacingCredentials: false,
      requiresCredentialPair: true,
      requiresHttpWarning: false,
      requiresTlsWarning: false,
      requiresPlaintextConsent: false,
    });
  });

  it("blocks partial stored-credential replacements while editing connections", () => {
    expect(
      connectionFormViewState(formValues({ accessKeyId: "AKIA_REPLACED" }), connectionMetadata()),
    ).toEqual({
      missingCredentialPair: true,
      replacingCredentials: true,
      requiresCredentialPair: true,
      requiresHttpWarning: false,
      requiresTlsWarning: false,
      requiresPlaintextConsent: false,
    });

    expect(
      connectionFormViewState(
        formValues({
          accessKeyId: "AKIA_REPLACED",
          secretAccessKey: "replacement-secret",
        }),
        connectionMetadata(),
      ),
    ).toMatchObject({
      missingCredentialPair: false,
      replacingCredentials: true,
      requiresCredentialPair: true,
    });
  });

  it("keeps stored credentials optional while editing metadata-only fields", () => {
    expect(connectionFormViewState(formValues(), connectionMetadata())).toEqual({
      missingCredentialPair: false,
      replacingCredentials: false,
      requiresCredentialPair: false,
      requiresHttpWarning: false,
      requiresTlsWarning: false,
      requiresPlaintextConsent: false,
    });
  });

  it("requires HTTP warnings for new HTTP connections with credential material", () => {
    expect(
      connectionFormViewState(
        formValues({
          accessKeyId: "MINIO_ACCESS",
          endpoint: "HTTP://127.0.0.1:9000",
          secretAccessKey: "MINIO_SECRET",
        }),
      ),
    ).toMatchObject({
      requiresHttpWarning: true,
    });
  });

  it("requires HTTP warnings for edited HTTP connections with stored credential material", () => {
    expect(
      connectionFormViewState(
        formValues({ endpoint: "http://127.0.0.1:9000" }),
        connectionMetadata(),
      ),
    ).toMatchObject({
      requiresHttpWarning: true,
    });
    expect(
      connectionFormViewState(
        formValues({ endpoint: "http://127.0.0.1:9000" }),
        connectionMetadata({ maskedAccessKeyId: "", secretStorage: "keyring" }),
      ),
    ).toMatchObject({
      requiresHttpWarning: false,
    });
  });

  it("requires TLS warnings when verification is skipped with credential material", () => {
    expect(
      connectionFormViewState(
        formValues({
          accessKeyId: "MINIO_ACCESS",
          secretAccessKey: "MINIO_SECRET",
          skipTlsVerify: true,
        }),
      ),
    ).toMatchObject({ requiresTlsWarning: true });
    expect(
      connectionFormViewState(formValues({ skipTlsVerify: true }), connectionMetadata()),
    ).toMatchObject({ requiresTlsWarning: true });
    expect(
      connectionFormViewState(
        formValues({ skipTlsVerify: true }),
        connectionMetadata({ maskedAccessKeyId: "", secretStorage: "keyring" }),
      ),
    ).toMatchObject({ requiresTlsWarning: false });
    expect(connectionFormViewState(formValues())).toMatchObject({ requiresTlsWarning: false });
  });

  it("requires plaintext consent only for secret saves when the keyring is unavailable or the server requires it", () => {
    expect(
      connectionFormViewState(formValues(), undefined, { keyringAvailable: false }),
    ).toMatchObject({ requiresPlaintextConsent: true });
    expect(
      connectionFormViewState(formValues(), connectionMetadata(), { keyringAvailable: false }),
    ).toMatchObject({ requiresPlaintextConsent: false });
    expect(
      connectionFormViewState(
        formValues({ accessKeyId: "AKIA", secretAccessKey: "secret" }),
        connectionMetadata(),
        { keyringAvailable: true, forcePlaintextConsent: true },
      ),
    ).toMatchObject({ requiresPlaintextConsent: true });
  });

  it("compares effective edited values with persisted settings", () => {
    const connection = connectionMetadata({ acceptedHttpWarning: true });
    const savedValues = formValues({
      acceptedHttpWarning: false,
      displayName: connection.displayName,
      endpoint: connection.endpoint,
      provider: connection.provider,
      region: connection.region,
      addressing: connection.addressing,
    });

    expect(connectionFormHasUnsavedChanges(savedValues, connection)).toBe(false);
    expect(
      connectionFormHasUnsavedChanges(
        { ...savedValues, displayName: "Production edited" },
        connection,
      ),
    ).toBe(true);
    expect(
      connectionFormHasUnsavedChanges({ ...savedValues, pinnedBuckets: "logs" }, connection),
    ).toBe(true);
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

function connectionMetadata(overrides: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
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
    ...overrides,
  };
}
