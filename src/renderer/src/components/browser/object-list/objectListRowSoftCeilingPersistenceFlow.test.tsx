/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  directJumpToLargePartialPrefix,
  enterRowSoftCeiling,
  openLargePartialPrefix,
  type SetRowSoftCeiling,
} from "./objectListRowSoftCeilingFlowTestHelpers.js";

describe("object list row soft-ceiling persistence flow", () => {
  installAppTestHooks();

  it("keeps the row soft-ceiling dialog open when persistence fails", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: {
        directJump: directJumpToLargePartialPrefix(),
        setRowSoftCeiling: vi.fn<SetRowSoftCeiling>(async () => {
          throw new Error("Config store unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await openLargePartialPrefix(user);

      await enterRowSoftCeiling(user, "6000");
      await user.click(screen.getByRole("button", { name: "Raise row soft ceiling" }));

      await waitFor(() => expect(api.setRowSoftCeiling).toHaveBeenCalledWith(6000));
      await waitFor(() =>
        expect(
          screen.getAllByText("Row soft ceiling save failed: Config store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(screen.getByRole("dialog", { name: "Row Soft Ceiling dialog" })).toBeInTheDocument();
      expect(screen.getByLabelText("New row soft ceiling")).toHaveValue(6000);
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not restore stale active tabs after row soft-ceiling persistence", async () => {
    const staleSnapshot = makeActiveTabSwitchSnapshot(makeState());
    staleSnapshot.config.rowSoftCeiling = 6000;
    const { api } = await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: {
        directJump: directJumpToLargePartialPrefix(),
        setRowSoftCeiling: vi.fn<SetRowSoftCeiling>(async () => staleSnapshot),
      },
    });
    const user = userEvent.setup();

    await openLargePartialPrefix(user);

    await enterRowSoftCeiling(user, "6000");
    await user.click(screen.getByRole("button", { name: "Raise row soft ceiling" }));

    await waitFor(() => expect(api.setRowSoftCeiling).toHaveBeenCalledWith(6000));
    expect(
      screen.queryByRole("dialog", { name: "Row Soft Ceiling dialog" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
  });
});
