/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DialogStateUpdater, MetadataDialogState } from "../../state/dialogStore.js";
import { makeMetadataDialog } from "./metadataDialogStateTestFixtures.js";
import { MetadataRewriteFields } from "./MetadataRewriteFields.js";
import { useMetadataRewriteForm } from "./useMetadataRewriteForm.js";

describe("MetadataRewriteFields", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders text and user-metadata fields through separate field leaves", () => {
    const dialog = makeMetadataDialog({
      contentType: "application/json",
      userMetadata: "owner=ops",
    });
    render(<MetadataRewriteFieldsProbe dialog={dialog} />);

    expect(screen.getByLabelText("Content type")).toHaveValue("application/json");
    expect(screen.getByLabelText("Content disposition")).toHaveValue("");
    expect(screen.getByLabelText("Content encoding")).toHaveValue("");
    expect(screen.getByLabelText("Cache control")).toHaveValue("");
    expect(screen.getByLabelText("User metadata")).toHaveValue("owner=ops");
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
  return <MetadataRewriteFields dialog={dialog} form={form} setDialog={setDialog} />;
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
