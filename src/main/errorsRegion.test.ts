import { describe, expect, it } from "vitest";
import { normalizeError } from "./errors.js";

describe("normalizeError region metadata", () => {
  it("extracts bucket region from AWS-style error fields and headers", () => {
    expect(
      normalizeError({
        name: "AuthorizationHeaderMalformed",
        message: "wrong region",
        Region: "eu-west-1",
      }).correctRegion,
    ).toBe("eu-west-1");
    expect(
      normalizeError({
        name: "PermanentRedirect",
        message: "bucket is in another region",
        $response: {
          headers: {
            "x-amz-bucket-region": "ap-southeast-2",
          },
        },
      }).correctRegion,
    ).toBe("ap-southeast-2");
    const genericRegion = normalizeError({
      name: "ProviderError",
      message: "region mismatch",
      $response: {
        headers: {
          "x-amz-bucket-region": ["eu-central-1"],
        },
      },
    });
    expect(genericRegion.category).toBe("region-mismatch");
    expect(genericRegion.correctRegion).toBe("eu-central-1");
    expect(
      normalizeError({
        name: "PermanentRedirect",
        message: "bucket is in another region",
        $response: {
          headers: {
            "X-Amz-Bucket-Region": "us-west-2",
          },
        },
      }).correctRegion,
    ).toBe("us-west-2");
    expect(
      normalizeError({
        name: "AuthorizationHeaderMalformed",
        message: "wrong region",
        BucketRegion: 123 as unknown as string,
        Region: " ",
      }).correctRegion,
    ).toBeUndefined();
    expect(
      normalizeError({
        name: "PermanentRedirect",
        message: "bucket is in another region",
        $response: {
          headers: {
            "x-amz-bucket-region": [" eu-west-3 "],
          },
        },
      }).correctRegion,
    ).toBe("eu-west-3");
    expect(
      normalizeError({
        name: "PermanentRedirect",
        message: "bucket is in another region",
        $response: {
          headers: {
            date: "Fri, 12 Jun 2026 10:00:00 GMT",
            "x-amz-bucket-region": [" ", 123, " eu-north-1 "],
          },
        },
      }).correctRegion,
    ).toBe("eu-north-1");
    expect(
      normalizeError({
        name: "PermanentRedirect",
        message: "bucket is in another region",
        $response: {
          headers: {
            date: "Fri, 12 Jun 2026 10:00:00 GMT",
          },
        },
      }).correctRegion,
    ).toBeUndefined();
    expect(
      normalizeError({
        name: "PermanentRedirect",
        message: "bucket is in another region",
        $response: {
          headers: {
            "x-amz-bucket-region": [" ", 123],
          },
        },
      }).correctRegion,
    ).toBeUndefined();
  });
});
