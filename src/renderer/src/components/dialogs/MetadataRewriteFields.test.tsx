/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DialogStateUpdater, MetadataDialogState } from "../../state/dialogStore.js";
import { makeMetadataDialog } from "./metadataDialogStateTestFixtures.js";
import { MetadataRewriteFields } from "./MetadataRewriteFields.js";
import { metadataDialogUserMetadataWarnings } from "./metadataRewriteValidationState.js";
import { useMetadataRewriteForm } from "./useMetadataRewriteForm.js";

describe("MetadataRewriteFields", () => {
  afterEach(() => {
    cleanup();
  });

  it("associates every metadata control with its explicit label", () => {
    const dialog = makeMetadataDialog({
      contentType: "application/json",
      userMetadata: "owner=ops",
    });
    const { container } = render(<MetadataRewriteFieldsProbe dialog={dialog} />);

    const expectedControls = [
      {
        id: "metadata-rewrite-content-type",
        label: "Content type",
        value: "application/json",
      },
      {
        id: "metadata-rewrite-content-disposition",
        label: "Content disposition",
        value: "",
      },
      {
        id: "metadata-rewrite-content-encoding",
        label: "Content encoding",
        value: "",
      },
      {
        id: "metadata-rewrite-cache-control",
        label: "Cache control",
        value: "",
      },
      {
        id: "metadata-rewrite-user-metadata",
        label: "User metadata",
        value: "owner=ops",
      },
    ] as const;

    for (const { id, label, value } of expectedControls) {
      const control = screen.getByRole("textbox", { name: label });
      const explicitLabel = container.querySelector<HTMLLabelElement>(`label[for="${id}"]`);
      expect(explicitLabel).toHaveTextContent(label);
      expect(control).toHaveAttribute("aria-label", label);
      expect(control).toHaveValue(value);
    }
  });

  it("bridges field edits back into the matching metadata dialog", () => {
    const setDialog = vi.fn<(value: DialogStateUpdater) => void>();
    const dialog = makeMetadataDialog();
    render(<MetadataRewriteFieldsProbe dialog={dialog} setDialog={setDialog} />);

    fireEvent.change(screen.getByLabelText("Content type"), {
      target: { value: "application/problem+json" },
    });
    fireEvent.change(screen.getByLabelText("User metadata"), {
      target: { value: "owner=ops" },
    });

    expect(applyUpdate(setDialog.mock.calls[0]![0], dialog).contentType).toBe(
      "application/problem+json",
    );
    expect(applyUpdate(setDialog.mock.calls[1]![0], dialog).userMetadata).toBe("owner=ops");
  });
});

function MetadataRewriteFieldsProbe({
  dialog,
  setDialog = () => {},
}: {
  dialog: MetadataDialogState;
  setDialog?(value: DialogStateUpdater): void;
}): ReactElement {
  const form = useMetadataRewriteForm({
    confirmMetadata: () => {},
    dialog,
  });
  return (
    <MetadataRewriteFields
      disabled={false}
      dialog={dialog}
      form={form}
      setDialog={setDialog}
      userMetadataWarnings={metadataDialogUserMetadataWarnings(dialog)}
    />
  );
}

function applyUpdate(
  update: DialogStateUpdater,
  current: MetadataDialogState,
): MetadataDialogState {
  const next = typeof update === "function" ? update(current) : update;
  if (next.kind !== "metadata") {
    throw new Error("Expected metadata dialog update.");
  }
  return next;
}
