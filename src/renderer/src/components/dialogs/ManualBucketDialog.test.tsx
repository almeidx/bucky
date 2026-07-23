/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { Dialog, DialogContent } from "#components/ui/dialog";
import { manualBucketDialog } from "../../app/buckets/manualBucketActionRunnerTestFixtures.js";
import { ManualBucketDialog } from "./ManualBucketDialog.js";

describe("ManualBucketDialog", () => {
  afterEach(cleanup);

  it("labels the bucket field and exposes its touched validation state", async () => {
    const user = userEvent.setup();

    render(
      <Dialog defaultOpen>
        <DialogContent>
          <ManualBucketDialog
            dialog={manualBucketDialog("")}
            saveManualBucket={() => Promise.resolve()}
            setDialog={() => undefined}
          />
        </DialogContent>
      </Dialog>,
    );

    const input = screen.getByLabelText("Manual bucket name");

    expect(screen.getByText("Bucket name")).toHaveAttribute("for", "manual-bucket-name");
    expect(input).toHaveAttribute("aria-invalid", "false");

    await user.click(input);
    await user.tab();

    expect(input).toHaveAttribute("aria-invalid", "true");

    await user.type(input, "logs");

    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(screen.getByRole("button", { name: "Save and open manual bucket" })).toBeEnabled();
  });
});
