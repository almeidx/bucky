import { describe, expect, expectTypeOf, it } from "vitest";
import { createHarness } from "./connectionImportActionRunnerHarness.js";
import {
  awsCandidate,
  connection,
  httpCandidate,
  rendererSnapshot,
} from "./connectionImportActionRunnerTestFixtures.js";
import {
  awsCandidate as barrelAwsCandidate,
  connection as barrelConnection,
  createHarness as barrelCreateHarness,
  httpCandidate as barrelHttpCandidate,
  rendererSnapshot as barrelRendererSnapshot,
  type ImportCandidates,
  type ImportConnection,
} from "./connectionImportActionRunnerTestHelpers.js";
import type {
  ImportCandidates as LeafImportCandidates,
  ImportConnection as LeafImportConnection,
} from "./connectionImportActionRunnerTestTypes.js";

describe("connectionImportActionRunnerTestHelpers", () => {
  it("keeps the helper barrel exports stable", () => {
    expect(barrelAwsCandidate).toBe(awsCandidate);
    expect(barrelConnection).toBe(connection);
    expect(barrelCreateHarness).toBe(createHarness);
    expect(barrelHttpCandidate).toBe(httpCandidate);
    expect(barrelRendererSnapshot).toBe(rendererSnapshot);
    expectTypeOf<ImportCandidates>().toEqualTypeOf<LeafImportCandidates>();
    expectTypeOf<ImportConnection>().toEqualTypeOf<LeafImportConnection>();
  });
});
