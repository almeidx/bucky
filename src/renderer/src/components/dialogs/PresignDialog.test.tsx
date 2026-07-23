/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dialog, DialogContent } from "../ui/dialog.js";
import { PresignDialog } from "./PresignDialog.js";

describe("PresignDialog", () => {
  afterEach(cleanup);

  it("copies generated URLs without submitting the form again", async () => {
    const user = userEvent.setup();
    const confirmPresign = vi.fn<() => void>();
    const copyPresignedUrl = vi.fn<(url: string) => void>();

    render(
      <Dialog open>
        <DialogContent>
          <PresignDialog
            expires={120}
            filename="manifest.json"
            result={{
              expiresInSeconds: 120,
              url: "https://signed.example.test",
              warnings: [],
            }}
            confirmPresign={confirmPresign}
            copyPresignedUrl={copyPresignedUrl}
            onExpiresChange={() => undefined}
            onFilenameChange={() => undefined}
          />
        </DialogContent>
      </Dialog>,
    );

    expect(screen.getByText("Expiration seconds")).toHaveAttribute(
      "for",
      "presign-expiration-seconds",
    );
    expect(screen.getByText("Download filename")).toHaveAttribute(
      "for",
      "presign-download-filename",
    );

    await user.click(screen.getByLabelText("Copy presigned URL"));

    expect(copyPresignedUrl).toHaveBeenCalledWith("https://signed.example.test");
    expect(confirmPresign).not.toHaveBeenCalled();
  });
});
