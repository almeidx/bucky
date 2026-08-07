/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";
import {
  confirmLoadAllRows,
  loadAllObjectRow,
  loadAllResult,
  loadAllRowsDialogName,
  openLoadAllRowsDialog,
} from "./objectListPrefixLoadAllFlowTestHelpers.js";

describe("object list prefix load-all missing-continuation integration", () => {
  installAppTestHooks();

  it("does not issue load-all requests when a truncated page has no continuation token", async () => {
    const listPrefix = vi.fn(async () =>
      loadAllResult({
        rows: [loadAllObjectRow("first-page.log")],
        isTruncated: true,
        statusMessage: "Loaded first page.",
      }),
    );
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("first-page.log")).toBeInTheDocument();
    expect(screen.getByText("Showing 1 loaded rows; more may exist.")).toBeInTheDocument();

    const dialog = await openLoadAllRowsDialog(user);
    await confirmLoadAllRows(user, dialog);

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: loadAllRowsDialogName })).not.toBeInTheDocument(),
    );
    expect(listPrefix).toHaveBeenCalledTimes(1);
    expect(screen.getByText("first-page.log")).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel load all rows" })).not.toBeInTheDocument();
  });
});
