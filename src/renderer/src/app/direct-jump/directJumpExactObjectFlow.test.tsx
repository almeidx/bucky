/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { NormalizedError } from "../../../../shared/types.js";
import { makeManifestDetails } from "../../test/appTestFixtures.js";
import { connectionId, installAppTestHooks } from "../../test/appTestHarness.js";
import {
  exactObjectBucket,
  exactObjectDirectJump,
  exactObjectKey,
  exactObjectPath,
  exactObjectPrefix,
  expectReportsBucketActiveAndVerified,
  renderExactObjectJump,
  submitExactObjectJump,
} from "./directJumpExactObjectFlowTestHelpers.js";

type HeadObject = Pick<BuckyApi, "headObject">["headObject"];
type ListBuckets = Pick<BuckyApi, "listBuckets">["listBuckets"];

const resolvedTab = expect.objectContaining({
  bucket: exactObjectBucket,
  prefix: exactObjectPrefix,
  selectedKeys: [exactObjectKey],
});

describe("direct jump exact object flow", () => {
  installAppTestHooks();

  it("loads inspector details after an exact-object direct jump", async () => {
    const { api, user } = await renderExactObjectJump();

    await submitExactObjectJump(user);

    await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(resolvedTab));
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        exactObjectBucket,
        exactObjectKey,
        false,
      ),
    );
    await expectReportsBucketActiveAndVerified();
    await user.click(screen.getByRole("button", { name: "Object address" }));
    expect(await screen.findByText(exactObjectPath)).toBeInTheDocument();
  });

  it("clears stale inspector details when exact-object direct jump details fail", async () => {
    const detailsError: NormalizedError = {
      category: "access-denied",
      title: "Permission denied",
      message: "The provider denied head object.",
      hint: "Check that the credentials allow s3:GetObject for the object key.",
    };
    const headObject = vi
      .fn<HeadObject>()
      .mockResolvedValueOnce(makeManifestDetails())
      .mockRejectedValueOnce(detailsError);
    const { api, user } = await renderExactObjectJump({
      api: { directJump: exactObjectDirectJump(), headObject },
    });

    await user.click(screen.getByText("manifest.json"));
    expect(await screen.findByRole("heading", { name: "manifest.json" })).toBeInTheDocument();

    await submitExactObjectJump(user);

    expect(await screen.findByRole("alert")).toHaveTextContent("The provider denied head object.");
    expect(screen.queryByRole("heading", { name: "manifest.json" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue(exactObjectPrefix);
    expect(screen.getByRole("rowheader", { name: "report.csv" })).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(resolvedTab));
  });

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
