/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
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
            rememberDefault={false}
            {...actions}
          />
        </DialogContent>
      </Dialog>,
    );

    const destination = screen.getByLabelText("Download destination");
    const conflictPolicy = screen.getByLabelText("Local conflict policy");
    const rememberDefault = screen.getByRole("checkbox", {
      name: "Remember as default download directory",
    });
    const alwaysAsk = screen.getByRole("checkbox", { name: "Always ask before downloads" });
    const startDownload = screen.getByRole("button", { name: "Start download" });

    expect(destination).toHaveAttribute("id", "download-destination");
    expect(conflictPolicy).toBeInstanceOf(HTMLSelectElement);
    expect(conflictPolicy).toHaveAttribute("id", "download-conflict-policy");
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
    await user.selectOptions(conflictPolicy, "overwrite");
    await user.click(rememberDefault);
    await user.click(alwaysAsk);
    await user.click(screen.getByLabelText("Start download"));

    expect(actions.onDestinationChange).toHaveBeenCalledWith("/tmp/one-off");
    expect(actions.chooseDestination).toHaveBeenCalledTimes(1);
    expect(actions.chooseFileDestination).toHaveBeenCalledTimes(1);
    expect(actions.onConflictPolicyChange).toHaveBeenCalledWith("overwrite");
    expect(actions.onRememberDefaultChange).toHaveBeenCalledWith(true);
    expect(actions.onAlwaysAskChange).toHaveBeenCalledWith(true);
    expect(actions.confirmDownload).toHaveBeenCalledTimes(1);
  });

  it("hides exact-file and remember-default controls when the model disables them", () => {
    render(
      <Dialog open>
        <DialogContent>
          <DownloadDialog
            alwaysAsk={false}
            conflictPolicy="rename"
            destination=""
            model={downloadModel({
              exactFilePathMessage: undefined,
              showRememberDefault: false,
              showSaveAsFileButton: false,
            })}
            rememberDefault={false}
            chooseDestination={() => undefined}
            chooseFileDestination={() => undefined}
            confirmDownload={() => undefined}
            onAlwaysAskChange={() => undefined}
            onConflictPolicyChange={() => undefined}
            onDestinationChange={() => undefined}
            onRememberDefaultChange={() => undefined}
          />
        </DialogContent>
      </Dialog>,
    );

    expect(screen.queryByRole("button", { name: "Save as file" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "Remember as default download directory" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Always ask before downloads" }),
    ).toBeInTheDocument();
  });
});

function downloadModel(overrides: Partial<DownloadDialogModel> = {}): DownloadDialogModel {
  return {
    conflictPolicyOptions: [
      { label: "Rename conflicting files", value: "rename" },
      { label: "Overwrite conflicting files", value: "overwrite" },
      { label: "Skip conflicting files", value: "skip" },
      { label: "Cancel conflicting files", value: "cancel" },
    ],
    destinationPlaceholder: "Choose a download directory",
    exactFilePathMessage: "Exact file path selected.",
    hasSingleObjectSelection: true,
    prefixCount: 0,
    selectedItemCount: 1,
    showRememberDefault: true,
    showSaveAsFileButton: true,
    startButton: {
      ariaLabel: "Start download",
      label: "Start",
    },
    summary: "1 selected item(s).",
    ...overrides,
  };
}
