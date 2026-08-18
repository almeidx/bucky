import { describe, expect, it } from "vitest";
import type { ImportCandidate } from "../../../../shared/types.js";
import { buildConnectionImportSectionModel } from "./connectionImportSectionModel.js";

describe("connectionImportSectionModel", () => {
  it("builds the unavailable scan button and warning", () => {
    expect(
      buildConnectionImportSectionModel({
        importAvailable: false,
        importLoading: false,
        importUnavailableMessage: "AWS CLI import files are unavailable.",
      }),
    ).toEqual({
      candidateRows: [],
      emptyMessage: undefined,
      errorMessage: undefined,
      httpWarning: undefined,
      scanButton: {
        ariaLabel: "Import connections",
        disabled: true,
        label: "Import unavailable",
        loading: false,
      },
      statusMessage: undefined,
      unavailableWarning: "AWS CLI import files are unavailable.",
    });
  });

  it("builds loading and empty import states", () => {
    expect(
      buildConnectionImportSectionModel({
        importAvailable: true,
        importCandidates: [],
        importLoading: true,
        importUnavailableMessage: "",
      }),
    ).toMatchObject({
      emptyMessage: undefined,
      scanButton: {
        ariaLabel: "Scanning profiles",
        disabled: true,
        label: "Scanning",
        loading: true,
      },
    });
    expect(
      buildConnectionImportSectionModel({
        importAvailable: true,
        importCandidates: [],
        importLoading: false,
        importUnavailableMessage: "",
      }),
    ).toMatchObject({
      emptyMessage: "No importable profiles found",
      scanButton: {
        disabled: false,
        label: "Scan again",
        loading: false,
      },
    });
  });

  it("builds candidate rows with source, provider, credential, and availability metadata", () => {
    expect(
      buildConnectionImportSectionModel({
        importAvailable: true,
        importCandidates: [
          candidate({ id: "aws:prod", maskedAccessKeyId: "AKIA...VIEW" }),
          candidate({ displayName: "Rclone local", id: "rclone:local", source: "rclone" }),
        ],
        importError: "Import failed.",
        importLoading: false,
        importUnavailableMessage: "",
        importingCandidateId: "rclone:local",
      }),
    ).toMatchObject({
      candidateRows: [
        {
          ariaLabel: "Select AWS prod from AWS CLI, AWS S3",
          available: true,
          credentialLabel: "Access key AKIA...VIEW",
          id: "aws:prod",
          providerLabel: "AWS S3",
          sourceLabel: "AWS CLI",
          title: "AWS prod",
        },
        {
          ariaLabel: "Select Rclone local from rclone, Custom S3-compatible",
          available: true,
          credentialLabel: "Access key not found",
          id: "rclone:local",
          providerLabel: "Custom S3-compatible",
          sourceLabel: "rclone",
          title: "Rclone local",
        },
      ],
      errorMessage: "Import failed.",
    });
  });

  it("builds a redacted HTTP import warning", () => {
    expect(
      buildConnectionImportSectionModel({
        importAvailable: true,
        importHttpWarningCandidate: candidate({
          displayName: "Local object store",
          endpoint:
            "HTTP://AKIA_IMPORT:RAW_IMPORT_SECRET@127.0.0.1:9000/private?X-Amz-Signature=RAW_IMPORT_SIGNATURE&safe=1",
          id: "rclone:local",
        }),
        importLoading: false,
        importUnavailableMessage: "",
        importingCandidateId: "rclone:local",
      }).httpWarning,
    ).toEqual({
      endpointPreview: "http://127.0.0.1:9000",
      message:
        "Local object store uses an unencrypted HTTP endpoint. Imported credentials may be sent without TLS when this connection is used.",
    });
  });
});

function candidate(patch: Partial<ImportCandidate> = {}): ImportCandidate {
  return {
    displayName: "AWS prod",
    hasSecret: true,
    id: "aws:prod",
    profileName: "prod",
    region: "us-east-1",
    source: "aws",
    ...patch,
  };
}
