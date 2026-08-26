/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { setDraggingUpload } from "../../state/appUiStore.js";
import { UploadDropHint } from "./UploadDropHint.js";

describe("UploadDropHint", () => {
  it("uses the alert primitive as a polite live status while a drag is in flight", () => {
    render(<UploadDropHint />);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    act(() => setDraggingUpload(true));

    const hint = screen.getByRole("status");
    expect(hint).toHaveAttribute("aria-live", "polite");
    expect(hint).toHaveAttribute("aria-atomic", "true");
    expect(hint).toHaveAttribute("data-slot", "alert");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(hint).toHaveTextContent("Drop files or folders to upload");

    act(() => setDraggingUpload(false));

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
