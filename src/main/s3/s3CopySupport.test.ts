import { S3Client } from "@aws-sdk/client-s3";
import { describe, expect, it } from "vitest";
import {
  copyObjectTaggingDirective,
  ensureObjectTaggingSupported,
  providerCapabilitiesFor,
  providerCapabilitiesForClient,
} from "./s3CopyCapabilities.js";
import { encodeCopySource, encodeTagging, sdkStorageClass } from "./s3CopyEncoding.js";
import {
  isUnsupportedProviderOperationError,
  isUnsupportedServerSideCopyError,
} from "./s3CopyProviderErrors.js";

describe("s3CopySupport", () => {
  it("derives provider capabilities for default and Cloudflare R2 endpoints", () => {
    expect(
      providerCapabilitiesFor({ provider: "custom", endpoint: "https://s3.example.test" }),
    ).toEqual({
      conditionalMultipartCopy: false,
      conditionalSourceDelete: false,
      copyObjectTaggingDirective: true,
      copyObjectTaggingFallback: true,
      objectTagging: true,
      serverSideCopy: true,
      singleCopyObject: true,
    });
    expect(
      providerCapabilitiesFor({
        provider: "custom",
        endpoint: "https://account.r2.cloudflarestorage.com",
      }),
    ).toEqual({
      conditionalMultipartCopy: false,
      conditionalSourceDelete: false,
      copyObjectTaggingDirective: false,
      copyObjectTaggingFallback: true,
      objectTagging: false,
      serverSideCopy: false,
      singleCopyObject: false,
    });
  });

  it.each(["http://127.0.0.1:9000", "https://objects.example.test"])(
    "disables AWS conditional operations for an SDK endpoint override %s",
    async (endpoint) => {
      const connection = { provider: "aws-s3" as const, endpoint: "https://s3.amazonaws.com" };
      const client = new S3Client({ region: "us-east-1", endpoint });
      try {
        expect(await providerCapabilitiesForClient(connection, client)).toEqual(
          expect.objectContaining({
            conditionalSourceDelete: false,
            conditionalMultipartCopy: false,
          }),
        );
      } finally {
        client.destroy();
      }
    },
  );

  it("checks an ambient SDK endpoint before its first request", async () => {
    const client = new S3Client({ region: "us-east-1" });
    client.config.serviceConfiguredEndpoint = async () =>
      "https://account.r2.cloudflarestorage.com";
    try {
      expect(
        await providerCapabilitiesForClient(
          { provider: "aws-s3", endpoint: "https://s3.amazonaws.com" },
          client,
        ),
      ).toEqual(
        expect.objectContaining({
          conditionalSourceDelete: false,
          conditionalMultipartCopy: false,
          serverSideCopy: false,
        }),
      );
    } finally {
      client.destroy();
    }
  });

  it("builds tag-copy directives and rejects unsupported object tagging", () => {
    expect(
      copyObjectTaggingDirective(
        providerCapabilitiesFor({ provider: "aws-s3", endpoint: "https://s3.amazonaws.com" }),
      ),
    ).toEqual({ TaggingDirective: "COPY" });
    expect(
      copyObjectTaggingDirective(
        providerCapabilitiesFor({
          provider: "cloudflare-r2",
          endpoint: "https://account.r2.cloudflarestorage.com",
        }),
      ),
    ).toEqual({});
    expect(() =>
      ensureObjectTaggingSupported({
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
      }),
    ).toThrow("Object tags are not supported by this provider.");
  });

  it("normalizes storage classes, copy sources, and tag query strings", () => {
    expect(sdkStorageClass(" deep-archive ")).toBe("DEEP_ARCHIVE");
    expect(sdkStorageClass("not-a-storage-class")).toBeUndefined();
    expect(encodeCopySource("bucket name", "folder/a b+c.txt")).toBe(
      "bucket name/folder/a%20b%2Bc.txt",
    );
    expect(
      encodeTagging([
        { Key: "team", Value: "platform" },
        { Key: "empty", Value: "" },
      ]),
    ).toBe("team=platform&empty=");
    expect(encodeTagging([])).toBeUndefined();
  });

  it("classifies unsupported copy errors from nested and cyclic provider details", () => {
    const nested = {
      message: "Provider rejected",
      $response: {
        body: "<Error><Code>NotImplemented</Code><Header>x-amz-copy-source</Header></Error>",
      },
    };
    expect(isUnsupportedServerSideCopyError(nested)).toBe(true);

    const cyclic: Record<string, unknown> = {
      code: "NotImplemented",
      operation: "UploadPartCopy",
    };
    cyclic.self = cyclic;
    expect(isUnsupportedServerSideCopyError(cyclic)).toBe(true);
    expect(isUnsupportedProviderOperationError("tagging directive is not supported")).toBe(true);
    expect(isUnsupportedServerSideCopyError(new Error("AccessDenied"))).toBe(false);
  });
});
