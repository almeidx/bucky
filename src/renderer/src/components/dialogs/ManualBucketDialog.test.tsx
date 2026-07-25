/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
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
    expect(input).toHaveAttribute("aria-describedby", "manual-bucket-name-error");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a bucket name or an S3 URI containing one.",
    );

    await user.type(input, "logs");

    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(input).not.toHaveAttribute("aria-describedby");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save manual bucket" })).toHaveClass("bg-secondary");
    const saveAndOpen = screen.getByRole("button", { name: "Save and open manual bucket" });
    expect(saveAndOpen).toBeEnabled();
    expect(saveAndOpen).toHaveClass("bg-primary");
  });

  it("describes blocked submission and returns focus to the invalid bucket field", () => {
    const saveManualBucket = vi.fn<() => Promise<void>>(async () => undefined);

    render(
      <Dialog defaultOpen>
        <DialogContent>
          <ManualBucketDialog
            dialog={manualBucketDialog("")}
            saveManualBucket={saveManualBucket}
            setDialog={() => undefined}
          />
        </DialogContent>
      </Dialog>,
    );

    const input = screen.getByLabelText("Manual bucket name");
    const form = input.closest("form");
    expect(form).toBeInstanceOf(HTMLFormElement);

    fireEvent.submit(form as HTMLFormElement);

    expect(input).toHaveFocus();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "manual-bucket-name-error");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a bucket name or an S3 URI containing one.",
    );
    expect(saveManualBucket).not.toHaveBeenCalled();
  });
});
