/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { NormalizedError } from "../../../../shared/types.js";
import { installAppTestHooks } from "../../test/appTestHarness.js";
import { makeManifestDetails } from "../../test/appTestFixtures.js";
import {
  exactObjectBucket,
  exactObjectDirectJump,
  exactObjectKey,
  exactObjectPath,
  exactObjectPrefix,
  renderExactObjectJump,
  submitExactObjectJump,
} from "./directJumpExactObjectFlowTestHelpers.js";

type HeadObject = Pick<BuckyApi, "headObject">["headObject"];

describe("direct jump exact object details failure flow", () => {
  installAppTestHooks();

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
    expect(await screen.findByText("s3://example-backups/manifest.json")).toBeInTheDocument();

    await submitExactObjectJump(user);

    expect(await screen.findByText("The provider denied head object.")).toBeInTheDocument();
    expect(screen.queryByText("s3://example-backups/manifest.json")).not.toBeInTheDocument();
    expect(screen.getByText(exactObjectPath)).toBeInTheDocument();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: exactObjectBucket,
          prefix: exactObjectPrefix,
          selectedKeys: [exactObjectKey],
        }),
      ),
    );
  });
});
