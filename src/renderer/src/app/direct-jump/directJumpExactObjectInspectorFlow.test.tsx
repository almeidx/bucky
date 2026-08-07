/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks } from "../../test/appTestHarness.js";
import {
  exactObjectBucket,
  exactObjectKey,
  exactObjectPath,
  exactObjectPrefix,
  expectReportsBucketActiveAndVerified,
  renderExactObjectJump,
  submitExactObjectJump,
} from "./directJumpExactObjectFlowTestHelpers.js";

describe("direct jump exact object inspector flow", () => {
  installAppTestHooks();

  it("loads inspector details after an exact-object direct jump", async () => {
    const { api, user } = await renderExactObjectJump();

    await submitExactObjectJump(user);

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: exactObjectBucket,
          prefix: exactObjectPrefix,
          selectedKeys: [exactObjectKey],
        }),
      ),
    );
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
});
