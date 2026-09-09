import { describe, expect, it } from "vitest";
import {
  CONNECTION_CREATION_ROLLBACK_FAILED_ERROR,
  PLAINTEXT_CONSENT_REQUIRED_ERROR,
} from "../../../../shared/constants.js";
import type { ConnectionMetadata, NormalizedError } from "../../../../shared/types.js";
import type { ConnectionFormValues } from "../../components/connections/connectionFormTypes.js";
import type { DialogState } from "../../state/dialogStore.js";
import {
  connectionId,
  connectionMetadata,
  rendererSnapshot,
} from "./connectionEditorActionRunnerTestFixtures.js";
import { refreshedConnectionForValidation } from "./connectionEditorDialogState.js";
import {
  connectionTestFailureState,
  isPlaintextConsentRequiredError,
} from "./connectionEditorFailureState.js";
import {
  connectionInputFromValues,
  connectionSaveRequest,
  connectionSecretFromValues,
  createConnectionInputFromValues,
  parsePinnedBuckets,
  updateConnectionInputFromValues,
} from "./connectionEditorInputState.js";
import {
  connectionEditorValidationStartState,
  type ConnectionEditorValidationStartState,
} from "./connectionEditorValidationAction.js";

const checkedAt = "2026-06-21T12:30:00.000Z";

const tlsError: NormalizedError = {
  category: "tls",
  title: "TLS error",
  message: " Certificate rejected. ",
  hint: "Check the certificate.",
};

const blankError: NormalizedError = {
  category: "network",
  title: "Network error",
  message: " ",
  hint: "Check the endpoint.",
};

function formValues(overrides: Partial<ConnectionFormValues> = {}): ConnectionFormValues {
  return {
    displayName: "Local MinIO",
    provider: "minio",
    endpoint: "https://minio.example.test",
    region: "us-east-1",
    addressing: "path",
    accessKeyId: "MINIO_ACCESS",
    secretAccessKey: "MINIO_SECRET",
    sessionToken: "session-token",
    sessionExpiresAt: "2026-06-22T12:00:00.000Z",
    customCaBundlePath: "/etc/ssl/minio-ca.pem",
    skipTlsVerify: false,
    acceptedHttpWarning: true,
    acceptedTlsWarning: true,
    acceptPlaintextStorage: false,
    pinnedBuckets: "backups, logs\nreports",
    ...overrides,
  };
}

describe("connection editor input state", () => {
  it("parses pinned buckets without deduping or normalizing names", () => {
    expect(parsePinnedBuckets(" backups, logs\nbackups\n reports/ ")).toEqual([
      "backups",
      "logs",
      "backups",
      "reports/",
    ]);
  });

  it("builds create inputs from form values", () => {
    expect(createConnectionInputFromValues(formValues())).toEqual({
      displayName: "Local MinIO",
      provider: "minio",
      endpoint: "https://minio.example.test",
      region: "us-east-1",
      addressing: "path",
      customCaBundlePath: "/etc/ssl/minio-ca.pem",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
      acceptedTlsWarning: true,
      acceptPlaintextStorage: false,
      pinnedBuckets: ["backups", "logs", "reports"],
      secret: {
        accessKeyId: "MINIO_ACCESS",
        secretAccessKey: "MINIO_SECRET",
        sessionToken: "session-token",
        sessionExpiresAt: "2026-06-22T12:00:00.000Z",
      },
    });
  });

  it("trims optional fields while preserving required credential values", () => {
    const values = formValues({
      accessKeyId: "  MINIO_ACCESS  ",
      secretAccessKey: "  MINIO_SECRET  ",
      sessionToken: "  ",
      sessionExpiresAt: "\n",
      customCaBundlePath: "  ",
      pinnedBuckets: " backups, \n logs \n\n reports ",
    });

    expect(connectionInputFromValues(values)).toMatchObject({
      customCaBundlePath: undefined,
      pinnedBuckets: ["backups", "logs", "reports"],
    });
    expect(connectionSecretFromValues(values)).toEqual({
      accessKeyId: "  MINIO_ACCESS  ",
      secretAccessKey: "  MINIO_SECRET  ",
      sessionToken: undefined,
      sessionExpiresAt: undefined,
    });
  });

  it("omits replacement secrets for edits unless both key fields are present", () => {
    expect(
      updateConnectionInputFromValues(
        connectionId,
        formValues({ accessKeyId: "", secretAccessKey: "" }),
      ),
    ).not.toHaveProperty("secret");
    expect(
      updateConnectionInputFromValues(
        connectionId,
        formValues({ accessKeyId: "MINIO_ACCESS", secretAccessKey: "" }),
      ),
    ).not.toHaveProperty("secret");
    expect(
      updateConnectionInputFromValues(
        connectionId,
        formValues({ accessKeyId: "MINIO_ACCESS", secretAccessKey: "MINIO_SECRET" }),
      ),
    ).toMatchObject({
      id: connectionId,
      secret: {
        accessKeyId: "MINIO_ACCESS",
        secretAccessKey: "MINIO_SECRET",
      },
    });
  });

  it("builds discriminated create and update save requests", () => {
    expect(connectionSaveRequest(formValues()).kind).toBe("create");
    expect(connectionSaveRequest(formValues(), connectionId)).toMatchObject({
      kind: "update",
      input: { id: connectionId },
    });
  });
});

describe("connection editor failure state", () => {
  it.each([
    {
      name: "trims normalized error messages",
      error: tlsError,
      expected: {
        message: "Certificate rejected.",
        status: "Connection test failed: Certificate rejected.",
        validation: {
          ok: false,
          checkedAt,
          message: "Certificate rejected.",
          error: tlsError,
        },
      },
    },
    {
      name: "carries plain error messages through",
      error: new Error("Network down."),
      expected: {
        message: "Network down.",
        status: "Connection test failed: Network down.",
        validation: {
          ok: false,
          checkedAt,
          message: "Network down.",
        },
      },
    },
    {
      name: "falls back when the normalized message is blank",
      error: blankError,
      expected: {
        message: "Action failed.",
        status: "Connection test failed: Action failed.",
        validation: {
          ok: false,
          checkedAt,
          message: "Action failed.",
          error: blankError,
        },
      },
    },
  ])("builds connection test failure state that $name", ({ error, expected }) => {
    expect(connectionTestFailureState(error, checkedAt)).toEqual(expected);
  });

  it.each([
    {
      name: "unwraps remote-method plaintext consent rejections",
      error: new Error(`Error invoking remote method: ${PLAINTEXT_CONSENT_REQUIRED_ERROR}`),
      expected: true,
    },
    {
      name: "does not request consent when the rejected creation also failed to roll back",
      error: new Error(
        `Error invoking remote method: ${PLAINTEXT_CONSENT_REQUIRED_ERROR} ${CONNECTION_CREATION_ROLLBACK_FAILED_ERROR} Config directory is read-only.`,
      ),
      expected: false,
    },
    {
      name: "ignores unrelated keyring failures",
      error: new Error("keyring issue"),
      expected: false,
    },
  ])("$name", ({ error, expected }) => {
    expect(isPlaintextConsentRequiredError(error)).toBe(expected);
  });
});

describe("connection editor dialog state", () => {
  it("falls back to the edited connection when the snapshot no longer lists it", () => {
    const fallback = connectionMetadata({ displayName: "Fallback" });

    expect(refreshedConnectionForValidation(rendererSnapshot([]), fallback)).toBe(fallback);
  });
});

describe("connectionEditorValidationStartState", () => {
  const editedConnection = connectionMetadata();
  const editedValidation = {
    checkedAt: "2026-07-02T00:00:00.000Z",
    message: "Last check failed.",
    ok: false,
  };
  const explicitConnection = connectionMetadata({
    lastValidation: {
      checkedAt: "2026-07-02T00:00:00.000Z",
      message: "Connection verified.",
      ok: true,
    },
  });

  it.each<{
    name: string;
    dialog: DialogState;
    connection?: ConnectionMetadata;
    expected: ConnectionEditorValidationStartState | undefined;
  }>([
    {
      name: "returns undefined when no explicit or edited connection is available",
      dialog: { kind: "none" },
      connection: undefined,
      expected: undefined,
    },
    {
      name: "uses the edited connection and preserves the current dialog validation",
      dialog: {
        kind: "connection",
        connection: editedConnection,
        validation: editedValidation,
      },
      connection: undefined,
      expected: {
        connection: editedConnection,
        dialog: {
          kind: "connection",
          connection: editedConnection,
          validation: editedValidation,
          testing: true,
        },
      },
    },
    {
      name: "uses explicit connections and falls back to their last validation",
      dialog: { kind: "none" },
      connection: explicitConnection,
      expected: {
        connection: explicitConnection,
        dialog: {
          kind: "connection",
          connection: explicitConnection,
          validation: explicitConnection.lastValidation,
          testing: true,
        },
      },
    },
  ])("$name", ({ dialog, connection, expected }) => {
    expect(connectionEditorValidationStartState(dialog, connection)).toEqual(expected);
  });
});
