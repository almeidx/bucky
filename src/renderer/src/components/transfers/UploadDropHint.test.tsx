/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UploadDropHint } from "./UploadDropHint.js";

describe("UploadDropHint", () => {
  it("uses the alert primitive as a polite live status", () => {
    const { rerender } = render(<UploadDropHint visible={false} />);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    rerender(<UploadDropHint visible />);

    const hint = screen.getByRole("status");
    expect(hint).toHaveAttribute("aria-live", "polite");
    expect(hint.querySelector('[data-slot="alert"]')).toBeInTheDocument();
    expect(hint).toHaveTextContent("Drop files or folders to upload");
  });
});
