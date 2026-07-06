import { describe, expect, it } from "vitest";
import { DEFAULT_PRESIGN_SECONDS, MAX_SIGV4_PRESIGN_SECONDS } from "../../../shared/constants.js";
import { boundedPresignExpiry, stringOrUndefined, suggestedRowSoftCeiling } from "./appHelpers.js";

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
