/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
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
      <DownloadDialog
        alwaysAsk={false}
        conflictPolicy="rename"
        destination="/tmp/downloads"
        model={downloadModel()}
        rememberDefault={false}
        {...actions}
      />,
    );

    fireEvent.change(screen.getByLabelText("Download destination"), {
      target: { value: "/tmp/one-off" },
    });
    await user.click(screen.getByLabelText("Choose download destination"));
    await user.click(screen.getByLabelText("Choose exact download file"));
    await user.selectOptions(screen.getByLabelText("Local conflict policy"), "overwrite");
    await user.click(screen.getByLabelText("Remember as default download directory"));
    await user.click(screen.getByLabelText("Always ask for download destination"));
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
      />,
    );

    expect(screen.queryByLabelText("Choose exact download file")).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Remember as default download directory"),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Always ask for download destination")).toBeInTheDocument();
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
