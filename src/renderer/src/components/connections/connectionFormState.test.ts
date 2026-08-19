import { describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../../../shared/types.js";
import {
  connectionFormDefaultValues,
  initialConnectionFormEditedFields,
  providerTemplateFieldUpdates,
} from "./connectionFormInitialState.js";
import { validateConnectionFormSubmit } from "./connectionFormSubmitValidation.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import { connectionFormViewState } from "./connectionFormViewState.js";

describe("connectionFormInitialState", () => {
  it("builds default values for new custom connections", () => {
    expect(connectionFormDefaultValues()).toEqual({
      displayName: "",
      provider: "custom",
      endpoint: "",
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
    });
    expect(initialConnectionFormEditedFields()).toEqual({
      addressing: false,
      endpoint: false,
      region: false,
    });
  });

  it("builds default values from existing connection metadata", () => {
    expect(connectionFormDefaultValues(editedConnectionMetadata())).toEqual({
      displayName: "Production",
      provider: "aws-s3",
      endpoint: "https://s3.us-east-1.amazonaws.com",
      region: "us-east-1",
      addressing: "virtual",
      accessKeyId: "",
      secretAccessKey: "",
      sessionToken: "",
      sessionExpiresAt: "",
      customCaBundlePath: "/etc/ssl/aws-ca.pem",
      skipTlsVerify: true,
      acceptedHttpWarning: true,
      acceptedTlsWarning: true,
      acceptPlaintextStorage: false,
      pinnedBuckets: "logs\nreports",
    });
    expect(initialConnectionFormEditedFields(editedConnectionMetadata())).toEqual({
      addressing: true,
      endpoint: true,
      region: true,
    });
  });

  it("returns provider template updates for fields that have not been edited", () => {
    expect(
      providerTemplateFieldUpdates("cloudflare-r2", {
        addressing: false,
        endpoint: false,
        region: false,
      }),
    ).toEqual({
      endpoint: "https://<account-id>.r2.cloudflarestorage.com",
      region: "auto",
      addressing: "path",
    });
    expect(
      providerTemplateFieldUpdates("minio", {
        addressing: true,
        endpoint: false,
        region: true,
      }),
    ).toEqual({
      endpoint: "https://minio.example.local",
    });
    expect(
      providerTemplateFieldUpdates("wasabi", {
        addressing: true,
        endpoint: true,
        region: true,
      }),
    ).toEqual({});
  });
});

describe("connectionFormViewState", () => {
  it("requires full credentials for new connections", () => {
    expect(connectionFormViewState(formValues())).toEqual({
      missingCredentialPair: false,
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
      requiresCredentialPair: true,
    });
  });

  it("keeps stored credentials optional while editing metadata-only fields", () => {
    expect(connectionFormViewState(formValues(), connectionMetadata())).toEqual({
      missingCredentialPair: false,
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
});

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

function editedConnectionMetadata(): ConnectionMetadata {
  return connectionMetadata({
    customCaBundlePath: "/etc/ssl/aws-ca.pem",
    skipTlsVerify: true,
    acceptedHttpWarning: true,
    acceptedTlsWarning: true,
    pinnedBuckets: ["logs", "reports"],
    status: "verified",
  });
}
