/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CreateObjectDialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { CreateObjectDialog } from "./CreateObjectDialog.js";
import { DialogFrame } from "./DialogFrame.js";

afterEach(cleanup);

describe("CreateObjectDialog", () => {
  it("focuses and describes the name field, then exposes clear validation", async () => {
    const confirmCreateObject = vi.fn<() => Promise<void>>(async () => undefined);
    const user = userEvent.setup();
    render(<DialogHarness confirmCreateObject={confirmCreateObject} />);

    const dialog = screen.getByRole("dialog", { name: "New Folder" });
    expect(dialog).toHaveAccessibleDescription(
      "Creates an S3 folder marker without overwriting an existing object.",
    );
    const input = screen.getByLabelText("Folder name");
    expect(input).toHaveAccessibleDescription(
      "Stored with a trailing slash and shown as a folder.",
    );
    await waitFor(() => expect(input).toHaveFocus());

    const form = input.closest("form");
    expect(form).toBeInstanceOf(HTMLFormElement);
    fireEvent.submit(form as HTMLFormElement);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a folder name.");
    expect(confirmCreateObject).not.toHaveBeenCalled();

    await user.type(input, "nested/name");
    expect(screen.getByRole("alert")).toHaveTextContent("Names cannot contain a slash.");
    expect(screen.getByRole("button", { name: "New Folder" })).toBeDisabled();

    await user.clear(input);
    await user.type(input, "notes");
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "New Folder" }));
    expect(confirmCreateObject).toHaveBeenCalledOnce();
  });

  it("disables dismissal and duplicate submits while creation is pending", async () => {
    let resolveCreate: (() => void) | undefined;
    const pending = new Promise<void>((resolve) => {
      resolveCreate = resolve;
    });
    const confirmCreateObject = vi.fn<() => Promise<void>>(() => pending);
    const user = userEvent.setup();
    render(
      <DialogHarness
        confirmCreateObject={confirmCreateObject}
        initialName="notes.txt"
        kind="text-file"
      />,
    );

    await user.click(screen.getByRole("button", { name: "New Text File" }));

    expect(screen.getByLabelText("File name").closest("form")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Creating text file" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(confirmCreateObject).toHaveBeenCalledOnce();

    resolveCreate?.();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "New Text File" })).toBeEnabled(),
    );
  });
});

function DialogHarness({
  confirmCreateObject,
  initialName = "",
  kind = "folder",
}: {
  confirmCreateObject(): Promise<void>;
  initialName?: string;
  kind?: CreateObjectDialogState["objectKind"];
}) {
  const [dialog, setDialogState] = useState<CreateObjectDialogState>({
    kind: "create-object",
    objectKind: kind,
    name: initialName,
    source: {
      tabId: "tab-1" as CreateObjectDialogState["source"]["tabId"],
      connectionId: "connection-1" as CreateObjectDialogState["source"]["connectionId"],
      bucket: "example-backups",
      prefix: "",
    },
  });
  const setDialog = (update: DialogStateUpdater): void => {
    setDialogState((current) => {
      const next = typeof update === "function" ? update(current) : update;
      return next.kind === "create-object" ? next : current;
    });
  };
  return (
    <DialogFrame dialog={dialog} setDialog={setDialog}>
      <CreateObjectDialog
        confirmCreateObject={confirmCreateObject}
        dialog={dialog}
        setDialog={setDialog}
      />
    </DialogFrame>
  );
}
