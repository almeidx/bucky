/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installAppTestHooks } from "../../test/appTestHarness.js";
import {
  bucket,
  expectSwitchedTabVisible,
  rejectBucketList,
  renderStaleStartupBucketDiscovery,
  resolveBucketList,
} from "./bucketListStaleFlowTestHelpers.js";

describe("bucket list startup stale flow", () => {
  installAppTestHooks();

  it("ignores startup bucket discovery after active tab snapshot changes", async () => {
    const { bucketList, switchActiveTab } = await renderStaleStartupBucketDiscovery();

    switchActiveTab();
    await resolveBucketList(bucketList, [bucket("example-backups"), bucket("stale-bucket")]);

    await expectSwitchedTabVisible();
    expect(screen.queryByLabelText("Open bucket stale-bucket")).not.toBeInTheDocument();
  });

  it("does not surface startup bucket discovery failures after active tab snapshot changes", async () => {
    const { bucketList, switchActiveTab } = await renderStaleStartupBucketDiscovery();

    switchActiveTab();
    await rejectBucketList(bucketList, new Error("Bucket discovery denied."));

    await expectSwitchedTabVisible();
    expect(screen.queryByText("Bucket discovery denied.")).not.toBeInTheDocument();
    expect(screen.queryByText("Bucket discovery failed")).not.toBeInTheDocument();
  });
});
