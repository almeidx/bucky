import { describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../../shared/types.js";
import { shouldOfferRegionAdoption } from "./appHelpers.js";

const connectionId = "connection-1" as ConnectionId;

describe("appHelpers region adoption export", () => {
  it("offers region adoption when the reported region differs from effective config", () => {
    expect(shouldOfferRegionAdoption(connection(), "reports", "eu-west-1")).toBe(true);
    expect(
      shouldOfferRegionAdoption(
        connection({ bucketRegions: { reports: "ap-south-1" } }),
        "reports",
        "eu-west-1",
      ),
    ).toBe(true);
  });

  it("suppresses adoption for missing inputs, same regions, and local providers", () => {
    expect(shouldOfferRegionAdoption(undefined, "reports", "eu-west-1")).toBe(false);
    expect(shouldOfferRegionAdoption(connection(), "", "eu-west-1")).toBe(false);
    expect(shouldOfferRegionAdoption(connection(), "reports", " ")).toBe(false);
    expect(
      shouldOfferRegionAdoption(connection({ region: "EU-WEST-1" }), "reports", "eu-west-1"),
    ).toBe(false);
    expect(
      shouldOfferRegionAdoption(connection({ provider: "cloudflare-r2" }), "reports", "eu-west-1"),
    ).toBe(false);
    expect(
      shouldOfferRegionAdoption(connection({ provider: "minio" }), "reports", "eu-west-1"),
    ).toBe(false);
  });
});

function connection(patch: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
  return {
    acceptedHttpWarning: false,
    acceptedTlsWarning: false,
    addressing: "virtual",
    bucketRegions: {},
    createdAt: "2026-06-25T00:00:00.000Z",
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
    updatedAt: "2026-06-25T00:00:00.000Z",
    ...patch,
  };
}
