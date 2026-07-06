/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list filter loaded rows flow", () => {
  installAppTestHooks();

  it("filters loaded rows through loaded-row scoped filter fields", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    expect(screen.queryByPlaceholderText("Search current bucket")).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Filter current bucket")).not.toBeInTheDocument();
    expect(screen.getAllByPlaceholderText("Filter loaded rows")).toHaveLength(1);
    expect(screen.getByLabelText("Toolbar filter loaded rows")).toBeInTheDocument();
    expect(screen.queryByLabelText("Filter loaded rows")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Toolbar filter loaded rows"), "readme");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ filterText: "readme" }),
      ),
    );
    expect(screen.getByText("README.md")).toBeInTheDocument();
    expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
    expect(screen.queryByText("configs")).not.toBeInTheDocument();
  });
});
