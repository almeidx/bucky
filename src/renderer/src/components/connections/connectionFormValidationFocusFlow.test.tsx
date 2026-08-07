/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import { openNewConnectionForm } from "./connectionFormCreateSaveFlowTestHelpers.js";

describe("connection form validation focus flow", () => {
  installAppTestHooks();

  it("focuses and reveals the first invalid control after a sticky-footer submission", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");

    await openNewConnectionForm(user);
    const displayName = screen.getByLabelText("Display name");
    expect(displayName.closest('[data-slot="scroll-area-viewport"]')).toBeInTheDocument();

    const save = screen.getByRole("button", { name: "Save connection" });
    save.focus();
    expect(save).toHaveFocus();
    scrollIntoView.mockClear();

    await user.keyboard("{Enter}");

    await waitFor(() => expect(displayName).toHaveFocus());
    expect(displayName).toHaveAttribute("aria-invalid", "true");
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
    expect(api.createConnection).not.toHaveBeenCalled();
  });
});
