import { describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../../../shared/types.js";
import { connectionEditorValidationStartState } from "./connectionEditorValidationStartState.js";

const connectionId = "connection-1" as ConnectionId;

describe("connectionEditorValidationStartState", () => {
  it("returns undefined when no explicit or edited connection is available", () => {
    expect(connectionEditorValidationStartState({ kind: "none" })).toBeUndefined();
  });

  it("uses the edited connection and preserves the current dialog validation", () => {
    const connection = connectionMetadata();
    const validation = {
      checkedAt: "2026-07-02T00:00:00.000Z",
      message: "Last check failed.",
      ok: false,
    };

    expect(
      connectionEditorValidationStartState({
        kind: "connection",
        connection,
        validation,
      }),
    ).toEqual({
      connection,
      dialog: {
        kind: "connection",
        connection,
        validation,
        testing: true,
      },
    });
  });

  it("uses explicit connections and falls back to their last validation", () => {
    const connection = connectionMetadata({
      lastValidation: {
        checkedAt: "2026-07-02T00:00:00.000Z",
        message: "Connection verified.",
        ok: true,
      },
    });

    expect(connectionEditorValidationStartState({ kind: "none" }, connection)).toEqual({
      connection,
      dialog: {
        kind: "connection",
        connection,
        validation: connection.lastValidation,
        testing: true,
      },
    });
  });
});

function connectionMetadata(patch: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
  return {
    acceptedHttpWarning: false,
    acceptedTlsWarning: false,
    addressing: "virtual",
    bucketRegions: {},
    createdAt: "2026-07-02T00:00:00.000Z",
    displayName: "AWS",
    endpoint: "https://s3.amazonaws.com",
    id: connectionId,
    maskedAccessKeyId: "AKIA...TEST",
    pinnedBuckets: [],
    provider: "aws-s3",
    region: "us-east-1",
    secretStorage: "keyring",
    skipTlsVerify: false,
    status: "verified",
    updatedAt: "2026-07-02T00:00:00.000Z",
    ...patch,
  };
}
