import { describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../../../shared/types.js";
import { buildSidebarConnectionSectionModel } from "./sidebarConnectionSectionModel.js";

const connectionId = "connection-1" as ConnectionId;

describe("sidebarConnectionSectionModel", () => {
  it("builds numeric count labels and active connection rows", () => {
    const first = connection();
    const second = connection({
      displayName: "Archive",
      id: "connection-2" as ConnectionId,
      provider: "backblaze-b2",
      region: "us-west-004",
    });

    expect(
      buildSidebarConnectionSectionModel({
        activeConnection: second,
        connections: [first, second],
      }),
    ).toEqual({
      countLabel: "2",
      rows: [
        {
          active: false,
          credentialSummary: "AKIA...TEST",
          displayName: "AWS",
          errorDetail: undefined,
          id: connectionId,
          providerSummary: "AWS S3 · us-east-1",
          status: "verified",
        },
        {
          active: true,
          credentialSummary: "AKIA...TEST",
          displayName: "Archive",
          errorDetail: undefined,
          id: "connection-2",
          providerSummary: "Backblaze B2 S3 · us-west-004",
          status: "verified",
        },
      ],
    });
  });

  it("renders singular and zero numeric connection counts", () => {
    expect(buildSidebarConnectionSectionModel({ connections: [connection()] }).countLabel).toBe(
      "1",
    );
    expect(buildSidebarConnectionSectionModel({ connections: [] }).countLabel).toBe("0");
  });

  it("omits region separators for regionless custom connections", () => {
    expect(
      buildSidebarConnectionSectionModel({
        connections: [
          connection({
            maskedAccessKeyId: "",
            provider: "custom",
            region: "",
            status: "unverified",
          }),
        ],
      }).rows[0],
    ).toMatchObject({
      credentialSummary: "custom",
      providerSummary: "Custom S3-compatible",
    });
  });

  it("uses loading status while a connection validation is running", () => {
    expect(
      buildSidebarConnectionSectionModel({
        connections: [connection({ status: "verified" })],
        testingConnectionId: connectionId,
      }).rows[0],
    ).toMatchObject({
      credentialSummary: "AKIA...TEST",
      errorDetail: undefined,
      status: "loading",
    });
  });

  it("marks only the connection whose switch is pending", () => {
    const secondId = "connection-2" as ConnectionId;
    const model = buildSidebarConnectionSectionModel({
      connections: [connection(), connection({ id: secondId })],
      switchingConnectionId: secondId,
    });

    expect(model.rows[0]).not.toHaveProperty("switching");
    expect(model.rows[1]).toMatchObject({ id: secondId, switching: true });
  });

  it("prefers provider error details before validation fallback messages", () => {
    expect(
      buildSidebarConnectionSectionModel({
        connections: [
          connection({
            lastValidation: {
              checkedAt: "2026-06-21T00:00:00.000Z",
              message: "Validation failed.",
              ok: false,
              error: {
                category: "access-denied",
                hint: "Check credentials.",
                message: "Provider denied validation.",
                title: "Access denied",
              },
            },
            status: "error",
          }),
        ],
      }).rows[0]?.errorDetail,
    ).toBe("Provider denied validation.");
    expect(
      buildSidebarConnectionSectionModel({
        connections: [
          connection({
            lastValidation: {
              checkedAt: "2026-06-21T00:00:00.000Z",
              message: "Validation failed without provider detail.",
              ok: false,
            },
            status: "error",
          }),
        ],
      }).rows[0]?.errorDetail,
    ).toBe("Validation failed without provider detail.");
  });
});

function connection(patch: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
  return {
    acceptedHttpWarning: false,
    acceptedTlsWarning: false,
    addressing: "virtual",
    bucketRegions: {},
    createdAt: "2026-06-21T00:00:00.000Z",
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
    updatedAt: "2026-06-21T00:00:00.000Z",
    ...patch,
  };
}
