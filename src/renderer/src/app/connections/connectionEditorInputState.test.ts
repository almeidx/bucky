import { describe, expect, it } from "vitest";
import type { ConnectionId } from "../../../../shared/types.js";
import type { ConnectionFormValues } from "../../components/connections/connectionFormTypes.js";
import {
  connectionInputFromValues,
  connectionSaveRequest,
  connectionSecretFromValues,
  createConnectionInputFromValues,
  parsePinnedBuckets,
  updateConnectionInputFromValues,
} from "./connectionEditorState.js";

const connectionId = "connection-1" as ConnectionId;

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
