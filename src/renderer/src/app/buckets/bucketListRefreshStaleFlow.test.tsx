/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installAppTestHooks } from "../../test/appTestHarness.js";
import {
  bucket,
  expectSwitchedTabVisible,
  rejectBucketList,
  renderStaleExplicitBucketRefresh,
  resolveBucketList,
} from "./bucketListStaleFlowTestHelpers.js";

describe("bucket list refresh stale flow", () => {
  installAppTestHooks();

  it("ignores explicit bucket refreshes after active tab snapshot changes", async () => {
    const { bucketRefresh, switchActiveTab } = await renderStaleExplicitBucketRefresh();

    switchActiveTab();
    await resolveBucketList(bucketRefresh, [bucket("example-backups"), bucket("stale-bucket")]);

    await expectSwitchedTabVisible();
    expect(screen.queryByLabelText("Open bucket stale-bucket")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
  });

  it("does not surface explicit bucket refresh failures after active tab snapshot changes", async () => {
    const { bucketRefresh, switchActiveTab } = await renderStaleExplicitBucketRefresh();

    switchActiveTab();
    await rejectBucketList(bucketRefresh, new Error("Bucket discovery denied."));

    await expectSwitchedTabVisible();
    expect(screen.queryByText("Bucket discovery denied.")).not.toBeInTheDocument();
    expect(screen.queryByText("Bucket refresh failed")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
  });
});
