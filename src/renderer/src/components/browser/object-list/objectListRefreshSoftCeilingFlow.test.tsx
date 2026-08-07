/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list refresh soft ceiling flow", () => {
  installAppTestHooks();

  it("shows the row soft-ceiling guard when manual refresh loads a large partial prefix", async () => {
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:initial.log",
            type: "object" as const,
            key: "initial.log",
            displayName: "initial.log",
            size: 1,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      })
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:a.log",
            type: "object" as const,
            key: "a.log",
            displayName: "a.log",
            size: 1,
          },
          {
            id: "object:b.log",
            type: "object" as const,
            key: "b.log",
            displayName: "b.log",
            size: 2,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 2,
        statusMessage: "Loaded first page.",
      });
    await renderWithMockApi({
      config: { rowSoftCeiling: 2 },
      api: { listPrefix },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("initial.log")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh" }));

    expect(await screen.findByText("Row Soft Ceiling")).toBeInTheDocument();
    expect(screen.getByText("Loaded 2 rows; row soft ceiling reached.")).toBeInTheDocument();
    expect(screen.getByText("a.log")).toBeInTheDocument();
    expect(screen.getByText("b.log")).toBeInTheDocument();
    expect(screen.queryByText("initial.log")).not.toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });
});
