/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConnectionImportSection } from "./ConnectionImportSection.js";

describe("ConnectionImportSection", () => {
  it("opens the dedicated import flow from the manual form", async () => {
    const onLoadImports = vi.fn<() => Promise<void>>(async () => undefined);
    const user = userEvent.setup();
    render(
      <ConnectionImportSection
        importAvailable={true}
        importUnavailableMessage=""
        onLoadImports={onLoadImports}
      />,
    );

    const importButton = screen.getByRole("button", { name: "Import connections" });
    expect(importButton).toBeEnabled();
    expect(importButton).toHaveAttribute("id", "connection-import-launcher");

    await user.click(importButton);

    expect(onLoadImports).toHaveBeenCalledOnce();
  });

  it("keeps unavailable capability guidance associated with the launcher", () => {
    render(
      <ConnectionImportSection
        importAvailable={false}
        importUnavailableMessage="AWS CLI and rclone files are unavailable."
        onLoadImports={vi.fn<() => Promise<void>>()}
      />,
    );

    expect(screen.getByRole("button", { name: "Import connections" })).toHaveTextContent(
      "Import unavailable",
    );
    expect(screen.getByRole("button", { name: "Import connections" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "AWS CLI and rclone files are unavailable.",
    );
  });
});
