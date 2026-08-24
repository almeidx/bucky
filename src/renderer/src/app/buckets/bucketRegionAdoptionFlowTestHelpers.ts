import { screen } from "@testing-library/react";
import { expect } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";

export const USE_DETECTED_BUCKET_REGION_LABEL = "Save and Retry";

export function makeRegionMismatchError(overrides: Partial<NormalizedError> = {}): NormalizedError {
  return {
    category: "region-mismatch",
    title: "Bucket region mismatch",
    message: "The bucket appears to live in a different region.",
    hint: "Adopt the detected bucket region when prompted, then retry.",
    correctRegion: "eu-west-1",
    ...overrides,
  };
}

export async function findRegionAdoptionPrompt(region = "eu-west-1"): Promise<HTMLElement> {
  return screen.findByText(region);
}

export function expectNoRegionAdoptionPrompt(region = "eu-west-1"): void {
  expect(screen.queryByText(region)).toBeNull();
  expect(screen.queryByRole("button", { name: USE_DETECTED_BUCKET_REGION_LABEL })).toBeNull();
}
