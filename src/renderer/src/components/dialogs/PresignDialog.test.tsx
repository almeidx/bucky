/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dialog, DialogContent } from "../ui/dialog.js";
import { PresignDialog } from "./PresignDialog.js";
import { PresignDialogResult } from "./PresignDialogResult.js";

describe("PresignDialog", () => {
  afterEach(cleanup);

  it("announces each generated URL without exposing it and copies the latest result", async () => {
    const user = userEvent.setup();
    const confirmPresign = vi.fn<() => void>();
    const copyPresignedUrl = vi.fn<(url: string) => void>();

    const resultView = (url?: string) => (
      <Dialog open>
        <DialogContent>
          <PresignDialog
            expires={120}
            filename="manifest.json"
            result={url ? { expiresInSeconds: 120, url, warnings: [] } : undefined}
            confirmPresign={confirmPresign}
            copyPresignedUrl={copyPresignedUrl}
            onExpiresChange={() => undefined}
            onFilenameChange={() => undefined}
          />
        </DialogContent>
      </Dialog>
    );
    const { rerender } = render(resultView());

    expect(screen.getByText("Expiration seconds")).toHaveAttribute(
      "for",
      "presign-expiration-seconds",
    );
    expect(screen.getByText("Download filename")).toHaveAttribute(
      "for",
      "presign-download-filename",
    );
    const resultStatus = screen.getByRole("status", { name: "Presigned URL status" });
    expect(resultStatus).toBeEmptyDOMElement();

    rerender(resultView("https://signed.example.test/first"));
    await waitFor(() => expect(resultStatus).toHaveTextContent("Presigned URL generated."));
    expect(resultStatus).not.toHaveTextContent("https://signed.example.test");
    let mutationCount = 0;
    const observer = new MutationObserver((mutations) => {
      mutationCount += mutations.length;
    });
    observer.observe(resultStatus, { childList: true, subtree: true });

    rerender(resultView("https://signed.example.test/second"));
    await waitFor(() => expect(mutationCount).toBeGreaterThan(0));
    expect(resultStatus).toHaveTextContent("Presigned URL generated.");
    expect(resultStatus).not.toHaveTextContent("https://signed.example.test");
    observer.disconnect();

    await user.click(screen.getByLabelText("Copy presigned URL"));

    expect(copyPresignedUrl).toHaveBeenCalledWith("https://signed.example.test/second");
    expect(confirmPresign).not.toHaveBeenCalled();
  });

  it("uses the default alert for successful-result expiry and credential caveats", () => {
    const warning =
      "This connection uses temporary credentials; the URL expires when the session token expires.";

    render(
      <PresignDialogResult
        result={{
          expiresInSeconds: 120,
          url: "https://signed.example.test/result",
          warnings: [warning],
        }}
        copyPresignedUrl={vi.fn<(url: string) => void>()}
      />,
    );

    const alert = screen.getByText(warning).closest('[data-slot="alert"]');
    expect(alert).toHaveClass("text-card-foreground");
    expect(alert).not.toHaveClass("text-destructive");
  });
});
