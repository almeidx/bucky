/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DownloadPathLayout } from "../../../../shared/types.js";
import { Dialog, DialogContent } from "../ui/dialog.js";
import { DownloadDialog } from "./DownloadDialog.js";
import type { DownloadConflictPolicy, DownloadDialogModel } from "./dialogContentState.js";

describe("DownloadDialog", () => {
  afterEach(cleanup);

  it("wires destination, option, and submit controls through the dialog facade", async () => {
    const user = userEvent.setup();
    const actions = {
      chooseDestination: vi.fn<() => void>(),
      chooseFileDestination: vi.fn<() => void>(),
      confirmDownload: vi.fn<() => void>(),
      onAlwaysAskChange: vi.fn<(alwaysAsk: boolean) => void>(),
      onConflictPolicyChange: vi.fn<(policy: DownloadConflictPolicy) => void>(),
      onDestinationChange: vi.fn<(destination: string) => void>(),
      onPathLayoutChange: vi.fn<(pathLayout: DownloadPathLayout) => void>(),
      onRememberDefaultChange: vi.fn<(rememberDefault: boolean) => void>(),
    };

    render(
      <Dialog open>
        <DialogContent>
          <DownloadDialog
            alwaysAsk={false}
            conflictPolicy="rename"
            destination="/tmp/downloads"
            model={downloadModel()}
            pathLayout="selection"
            rememberDefault={false}
            {...actions}
          />
        </DialogContent>
      </Dialog>,
    );

    const destination = screen.getByLabelText("Download destination");
    const conflictPolicy = screen.getByLabelText("If a file already exists");
    const keepBucketPath = screen.getByRole("checkbox", {
      name: "Keep the full path from the bucket root",
    });
    const rememberDefault = screen.getByRole("checkbox", {
      name: "Remember as default download directory",
    });
    const alwaysAsk = screen.getByRole("checkbox", { name: "Always ask before downloads" });
    const startDownload = screen.getByRole("button", { name: "Start download" });

    expect(destination).toHaveAttribute("id", "download-destination");
    expect(destination).toHaveAccessibleDescription("Saves as /tmp/downloads/app.log");
    expect(conflictPolicy).toBeInstanceOf(HTMLSelectElement);
    expect(conflictPolicy).toHaveAttribute("id", "download-conflict-policy");
    expect(keepBucketPath).toHaveAttribute("aria-checked", "false");
    expect(keepBucketPath).toHaveAccessibleDescription("Recreates logs/ inside the destination.");
    expect(rememberDefault).toHaveAttribute("data-slot", "checkbox");
    expect(rememberDefault).toHaveAttribute("aria-checked", "false");
    expect(document.querySelector("input#remember-default-download-directory")).toHaveAttribute(
      "name",
      "rememberDefault",
    );
    expect(document.querySelector("input#always-ask-download-destination")).toHaveAttribute(
      "name",
      "alwaysAsk",
    );
    expect(alwaysAsk.closest('[data-slot="field"]')).toHaveAttribute(
      "data-orientation",
      "horizontal",
    );
    expect(startDownload).toHaveClass("bg-primary");
    expect(screen.getByText("Always ask before downloads", { selector: "label" })).toHaveAttribute(
      "for",
      "always-ask-download-destination",
    );

    fireEvent.change(destination, {
      target: { value: "/tmp/one-off" },
    });
    await user.click(screen.getByRole("button", { name: "Browse" }));
    await user.click(screen.getByRole("button", { name: "Save as file" }));
    await user.click(keepBucketPath);
    await user.selectOptions(conflictPolicy, "overwrite");
    await user.click(rememberDefault);
    await user.click(alwaysAsk);
    await user.click(screen.getByLabelText("Start download"));

    expect(actions.onDestinationChange).toHaveBeenCalledWith("/tmp/one-off");
    expect(actions.chooseDestination).toHaveBeenCalledTimes(1);
    expect(actions.chooseFileDestination).toHaveBeenCalledTimes(1);
    expect(actions.onPathLayoutChange).toHaveBeenCalledWith("bucket");
    expect(actions.onConflictPolicyChange).toHaveBeenCalledWith("overwrite");
    expect(actions.onRememberDefaultChange).toHaveBeenCalledWith(true);
    expect(actions.onAlwaysAskChange).toHaveBeenCalledWith(true);
    expect(actions.confirmDownload).toHaveBeenCalledTimes(1);
  });

  it("reflects a bucket layout as a checked path option", () => {
    render(
      <Dialog open>
        <DialogContent>
          <DownloadDialog
            alwaysAsk={false}
            conflictPolicy="rename"
            destination="/tmp/downloads"
            model={downloadModel({
              destinationDescription: "Saves as /tmp/downloads/logs/app.log",
            })}
            pathLayout="bucket"
            rememberDefault={false}
            chooseDestination={() => undefined}
            chooseFileDestination={() => undefined}
            confirmDownload={() => undefined}
            onAlwaysAskChange={() => undefined}
            onConflictPolicyChange={() => undefined}
            onDestinationChange={() => undefined}
            onPathLayoutChange={() => undefined}
            onRememberDefaultChange={() => undefined}
          />
        </DialogContent>
      </Dialog>,
    );

    expect(
      screen.getByRole("checkbox", { name: "Keep the full path from the bucket root" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(screen.getByLabelText("Download destination")).toHaveAccessibleDescription(
      "Saves as /tmp/downloads/logs/app.log",
    );
  });

  it("hides exact-file, path layout, and remember-default controls when the model disables them", () => {
    render(
      <Dialog open>
        <DialogContent>
          <DownloadDialog
            alwaysAsk={false}
            conflictPolicy="rename"
            destination=""
            model={downloadModel({
              destinationDescription: undefined,
              pathLayoutOption: undefined,
              showRememberDefault: false,
              showSaveAsFileButton: false,
            })}
            pathLayout="selection"
            rememberDefault={false}
            chooseDestination={() => undefined}
            chooseFileDestination={() => undefined}
            confirmDownload={() => undefined}
            onAlwaysAskChange={() => undefined}
            onConflictPolicyChange={() => undefined}
            onDestinationChange={() => undefined}
            onPathLayoutChange={() => undefined}
            onRememberDefaultChange={() => undefined}
          />
        </DialogContent>
      </Dialog>,
    );

    expect(screen.queryByRole("button", { name: "Save as file" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "Keep the full path from the bucket root" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "Remember as default download directory" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Download destination")).not.toHaveAttribute("aria-describedby");
    expect(
      screen.getByRole("checkbox", { name: "Always ask before downloads" }),
    ).toBeInTheDocument();
  });

  it("freezes the complete visible request while configured submission is pending", async () => {
    const submission = Promise.withResolvers<void>();
    render(
      <Dialog open>
        <DialogContent>
          <DownloadDialog
            alwaysAsk={false}
            conflictPolicy="rename"
            destination="/tmp/captured-downloads"
            model={downloadModel()}
            pathLayout="selection"
            rememberDefault
            chooseDestination={() => undefined}
            chooseFileDestination={() => undefined}
            confirmDownload={() => submission.promise}
            onAlwaysAskChange={() => undefined}
            onConflictPolicyChange={() => undefined}
            onDestinationChange={() => undefined}
            onPathLayoutChange={() => undefined}
            onRememberDefaultChange={() => undefined}
          />
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByLabelText("Start download"));
    const destination = screen.getByLabelText("Download destination");
    await waitFor(() => expect(destination.closest("form")).toHaveAttribute("aria-busy", "true"));

    expect(destination).toBeDisabled();
    expect(destination).toHaveValue("/tmp/captured-downloads");
    expect(destination.closest('[data-slot="field"]')).toHaveAttribute("data-disabled", "true");
    expect(screen.getByRole("button", { name: "Browse" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save as file" })).toBeDisabled();
    expect(screen.getByLabelText("If a file already exists")).toBeDisabled();
    expect(
      screen.getByRole("checkbox", { name: "Keep the full path from the bucket root" }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("checkbox", { name: "Always ask before downloads" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(
      screen.getByRole("checkbox", { name: "Remember as default download directory" }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Starting download" })).toBeDisabled();

    await act(async () => {
      submission.resolve();
      await submission.promise;
    });
  });
});

function downloadModel(overrides: Partial<DownloadDialogModel> = {}): DownloadDialogModel {
  return {
    conflictPolicyOptions: [
      { label: "Keep both", value: "rename" },
      { label: "Overwrite", value: "overwrite" },
      { label: "Skip", value: "skip" },
    ],
    destinationDescription: "Saves as /tmp/downloads/app.log",
    destinationPlaceholder: "Choose a download folder",
    pathLayoutOption: {
      description: "Recreates logs/ inside the destination.",
      label: "Keep the full path from the bucket root",
    },
    showRememberDefault: true,
    showSaveAsFileButton: true,
    startButton: {
      ariaLabel: "Start download",
      label: "Start",
    },
    summary: "1 file",
    ...overrides,
  };
}
