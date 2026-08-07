/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  chooseInspectorAction,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("tag dialog validation flow", () => {
  installAppTestHooks();

  it("blocks tag edits that exceed the S3 object tag limit", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Edit tags");
    fireEvent.change(await screen.findByRole("textbox", { name: "Tags" }), {
      target: {
        value: Array.from({ length: 11 }, (_, index) => `key${index}=value`).join("\n"),
      },
    });

    expect(await screen.findByText(/at most 10 tags/u)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Tags" })).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(/at most 10 tags/u);
    expect(screen.getByLabelText("Save Tags")).toBeDisabled();
    await user.click(screen.getByLabelText("Save Tags"));
    expect(api.startTagEdit).not.toHaveBeenCalled();
  });

  it("blocks tag edits with duplicate tag keys before submit", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Edit tags");
    fireEvent.change(await screen.findByRole("textbox", { name: "Tags" }), {
      target: { value: "Env=stage\nenv=prod" },
    });

    expect(
      await screen.findByText("Tag keys are case-insensitive and must be unique."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Save Tags")).toBeDisabled();
    await user.click(screen.getByLabelText("Save Tags"));
    expect(api.startTagEdit).not.toHaveBeenCalled();
  });
});
