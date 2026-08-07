/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { installAppTestHooks } from "../../test/appTestHarness.js";
import {
  exactObjectPath,
  expectReportsBucketActiveAndVerified,
  renderExactObjectJump,
  submitExactObjectJump,
} from "./directJumpExactObjectFlowTestHelpers.js";

type ListBuckets = Pick<BuckyApi, "listBuckets">["listBuckets"];

describe("direct jump exact object bucket fallback flow", () => {
  installAppTestHooks();

  it("keeps a direct-jump bucket visible when bucket discovery fails", async () => {
    const listBuckets = vi.fn<ListBuckets>(async () => {
      throw new Error("Bucket discovery denied.");
    });
    const { api, user } = await renderExactObjectJump({ api: { listBuckets } });

    await submitExactObjectJump(user);

    await waitFor(() => expect(api.listBuckets).toHaveBeenCalledTimes(2));
    await expectReportsBucketActiveAndVerified();
    await user.click(screen.getByRole("button", { name: "Object address" }));
    expect(await screen.findByText(exactObjectPath)).toBeInTheDocument();
    expect(screen.queryByText("Bucket discovery denied.")).not.toBeInTheDocument();
  });
});
