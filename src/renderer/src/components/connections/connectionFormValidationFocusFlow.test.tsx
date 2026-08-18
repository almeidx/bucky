/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  fillNewConnectionForm,
  openNewConnectionForm,
} from "./connectionFormCreateSaveFlowTestHelpers.js";

describe("connection form validation focus flow", () => {
  installAppTestHooks();

  it("focuses and reveals the first invalid control after a sticky-footer submission", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    const displayName = screen.getByLabelText("Display name");
    const viewport = displayName.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
    const field = displayName.closest<HTMLElement>('[data-slot="field"]');
    const dialog = screen.getByRole("dialog", { name: "New Connection" });
    expect(viewport).toBeInTheDocument();
    expect(field).toBeInTheDocument();
    viewport!.scrollTop = 250;
    vi.spyOn(viewport!, "getBoundingClientRect").mockReturnValue(verticalRect(100, 400));
    vi.spyOn(field!, "getBoundingClientRect").mockReturnValue(verticalRect(20, 80));

    const save = screen.getByRole("button", { name: "Save connection" });
    save.focus();
    expect(save).toHaveFocus();

    await user.keyboard("{Enter}");

    await waitFor(() => expect(displayName).toHaveFocus());
    expect(displayName).toHaveAttribute("aria-invalid", "true");
    expect(viewport).toHaveProperty("scrollTop", 162);
    expect(dialog).toHaveProperty("scrollTop", 0);
    expect(api.createConnection).not.toHaveBeenCalled();
  });

  it("scrolls the form body when the first invalid credential is below the viewport", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    await fillNewConnectionForm(user, {
      accessKeyId: "FAKE_ACCESS_KEY",
      displayName: "Archive",
      endpoint: "https://objects.example.test",
    });

    const secretAccessKey = screen.getByLabelText("Secret access key");
    const viewport = secretAccessKey.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
    const field = secretAccessKey.closest<HTMLElement>('[data-slot="field"]');
    const dialog = screen.getByRole("dialog", { name: "New Connection" });
    viewport!.scrollTop = 0;
    vi.spyOn(viewport!, "getBoundingClientRect").mockReturnValue(verticalRect(100, 400));
    vi.spyOn(field!, "getBoundingClientRect").mockReturnValue(verticalRect(620, 690));

    await user.click(screen.getByRole("button", { name: "Save connection" }));

    await waitFor(() => expect(secretAccessKey).toHaveFocus());
    expect(secretAccessKey).toHaveAttribute("aria-invalid", "true");
    expect(viewport).toHaveProperty("scrollTop", 298);
    expect(dialog).toHaveProperty("scrollTop", 0);
    expect(api.createConnection).not.toHaveBeenCalled();
  });
});

function verticalRect(top: number, bottom: number): DOMRect {
  return {
    bottom,
    height: bottom - top,
    left: 0,
    right: 600,
    top,
    width: 600,
    x: 0,
    y: top,
    toJSON: () => ({}),
  };
}
