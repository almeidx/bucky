import { describe, expect, it } from "vitest";
import { DEFAULT_PRESIGN_SECONDS, MAX_SIGV4_PRESIGN_SECONDS } from "../../../shared/constants.js";
import type { ConnectionId, ConnectionMetadata, NormalizedError } from "../../../shared/types.js";
import { shouldOfferRegionAdoption } from "../app/region-adoption/regionAdoptionPromptState.js";
import {
  isImportCapabilityWarning,
  isSecretStorageCapabilityWarning,
  isSetupOnlyCapabilityWarning,
} from "../components/chrome/statusWarningModel.js";
import {
  bucketDiscoveryErrorMessage,
  normalizedProviderError,
  objectDetailsErrorMarksBucketError,
  userActionErrorMessage,
} from "../app/state/appErrorState.js";
import { stringOrUndefined } from "../app/connections/connectionEditorInputState.js";
import { boundedPresignExpiry } from "../components/dialogs/presignSubmitPlanning.js";
import { suggestedRowSoftCeiling } from "../components/dialogs/rowSoftCeilingState.js";

const connectionId = "connection-1" as ConnectionId;

function normalized(
  category: NormalizedError["category"],
  message = "Provider failed.",
): NormalizedError {
  return {
    category,
    title: "Provider failed",
    message,
    hint: "Try again.",
  };
}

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

describe("appHelpers capability warning exports", () => {
  it("identifies import setup warnings from supported source labels", () => {
    expect(isImportCapabilityWarning("AWS CLI import files are unreadable or absent.")).toBe(true);
    expect(isImportCapabilityWarning("rclone import source file unavailable.")).toBe(true);
    expect(isImportCapabilityWarning("Desktop integration fallback active.")).toBe(false);
  });

  it("identifies secret-storage setup warnings", () => {
    expect(isSecretStorageCapabilityWarning("Secure credential storage is unavailable.")).toBe(
      true,
    );
    expect(
      isSecretStorageCapabilityWarning("Using disclosed plaintext fallback for secrets."),
    ).toBe(true);
    expect(isSecretStorageCapabilityWarning("AWS CLI import files are unreadable.")).toBe(false);
  });

  it("groups setup-only capability warnings", () => {
    expect(isSetupOnlyCapabilityWarning("AWS CLI import files are unreadable or absent.")).toBe(
      true,
    );
    expect(isSetupOnlyCapabilityWarning("Secure credential storage is unavailable.")).toBe(true);
    expect(isSetupOnlyCapabilityWarning("Desktop integration fallback active.")).toBe(false);
  });
});

describe("appHelpers error message exports", () => {
  it("narrows normalized provider errors by category and message shape", () => {
    const networkError: NormalizedError = {
      category: "network",
      title: "Network unavailable",
      message: "Cannot reach S3.",
      hint: "Check the endpoint.",
    };

    expect(normalizedProviderError(networkError)).toBe(networkError);
    expect(normalizedProviderError({ category: "network" })).toBeUndefined();
    expect(normalizedProviderError(new Error("Cannot reach S3."))).toBeUndefined();
    expect(normalizedProviderError(undefined)).toBeUndefined();
  });

  it("formats bucket discovery failures", () => {
    expect(
      bucketDiscoveryErrorMessage({
        category: "credentials-unavailable",
        message: "Credentials are missing.",
      }),
    ).toBe("Credentials are missing.");
    expect(bucketDiscoveryErrorMessage(new Error("Provider failed."))).toBe("Provider failed.");
    expect(bucketDiscoveryErrorMessage("closed")).toBe("Bucket discovery failed.");
  });

  it("marks provider-wide object detail failures as bucket errors", () => {
    expect(objectDetailsErrorMarksBucketError(normalized("region-mismatch"))).toBe(true);
    expect(objectDetailsErrorMarksBucketError(normalized("signature"))).toBe(true);
    expect(objectDetailsErrorMarksBucketError(normalized("not-found"))).toBe(false);
  });

  it("normalizes user action error messages", () => {
    expect(userActionErrorMessage(normalized("session-expired", " Session expired. "))).toBe(
      "Session expired.",
    );
    expect(userActionErrorMessage(new Error(" Disk full. "))).toBe("Disk full.");
    expect(userActionErrorMessage(" Permission denied. ")).toBe("Permission denied.");
    expect(userActionErrorMessage({})).toBe("Action failed.");
  });
});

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

describe("appHelpers value normalizer exports", () => {
  it("bounds presign expiry to valid SigV4 seconds", () => {
    expect(boundedPresignExpiry(Number.NaN)).toBe(DEFAULT_PRESIGN_SECONDS);
    expect(boundedPresignExpiry(0)).toBe(1);
    expect(boundedPresignExpiry(90.8)).toBe(90);
    expect(boundedPresignExpiry(MAX_SIGV4_PRESIGN_SECONDS + 1)).toBe(MAX_SIGV4_PRESIGN_SECONDS);
  });

  it("suggests a larger row soft ceiling from loaded count and current ceiling", () => {
    expect(suggestedRowSoftCeiling(2_000, 3_000)).toBe(6_000);
    expect(suggestedRowSoftCeiling(10_000, 2_000)).toBe(11_000);
  });

  it("trims optional strings to undefined when empty", () => {
    expect(stringOrUndefined(" value ")).toBe("value");
    expect(stringOrUndefined(" \n ")).toBeUndefined();
    expect(stringOrUndefined(undefined)).toBeUndefined();
  });
});
