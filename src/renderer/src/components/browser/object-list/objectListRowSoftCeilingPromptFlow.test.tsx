/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";
import {
  directJumpToLargePartialPrefix,
  enterRowSoftCeiling,
  openLargePartialPrefix,
} from "./objectListRowSoftCeilingFlowTestHelpers.js";

describe("object list row soft-ceiling prompt flow", () => {
  installAppTestHooks();

  it("shows the row soft-ceiling guard when direct jump loads a large partial prefix", async () => {
    await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { directJump: directJumpToLargePartialPrefix() },
    });
    const user = userEvent.setup();

    await openLargePartialPrefix(user);

    expect(screen.getByText("Loaded 2 rows; row soft ceiling reached.")).toBeInTheDocument();
    expect(
      screen.getByText(
        "2 rows are loaded and more rows are available. Continuing may use substantial memory.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("a.log")).toBeInTheDocument();
    expect(screen.getByText("b.log")).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
  });

  it("requires a higher row soft ceiling before enabling persistence", async () => {
    const { api } = await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { directJump: directJumpToLargePartialPrefix() },
    });
    const user = userEvent.setup();

    await openLargePartialPrefix(user);
    await enterRowSoftCeiling(user, "2");

    expect(screen.getByRole("button", { name: "Raise row soft ceiling" })).toBeDisabled();

    await enterRowSoftCeiling(user, "6000");

    expect(screen.getByRole("button", { name: "Raise row soft ceiling" })).toBeEnabled();
    expect(api.setRowSoftCeiling).not.toHaveBeenCalled();
  });
});
