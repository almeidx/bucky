/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeObjectRow } from "../../../../../shared/modelObjectRows.js";
import type { NormalizedError } from "../../../../../shared/types.js";
import { installAppTestHooks, makeState, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list table a11y state", () => {
  installAppTestHooks();

  it("renders row warning and error indicators without relying on color alone", async () => {
    const rowError: NormalizedError = {
      category: "unknown",
      title: "Malformed row metadata",
      message: "The provider returned malformed object metadata.",
      hint: "Refresh the prefix or inspect the provider response in diagnostics.",
    };
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              ...makeObjectRow({ key: "warned.log", prefix: "", type: "object", size: 12 }),
              status: "warning" as const,
            },
            {
              ...makeObjectRow({ key: "failed.log", prefix: "", type: "object", size: 18 }),
              status: "error" as const,
              error: rowError,
            },
          ],
          isTruncated: false,
          loadedCount: 2,
          statusMessage: "End of prefix.",
        })),
      },
    });

    const objectList = await screen.findByLabelText("Object list");
    expect(objectList).toHaveAttribute("aria-multiselectable", "true");
    expect(screen.getByText("No selection")).toHaveAttribute("aria-atomic", "true");
    expect(screen.getByText("No selection")).toHaveAttribute("aria-live", "polite");
    expect(within(objectList).getByText("Warning")).toBeVisible();
    expect(
      within(objectList).getByText("Error: The provider returned malformed object metadata."),
    ).toBeVisible();

    const warningRow = within(objectList)
      .getByRole("rowheader", { name: /warned\.log/u })
      .closest("tr");
    const errorRow = within(objectList)
      .getByRole("rowheader", { name: /failed\.log/u })
      .closest("tr");
    expect(warningRow).toContainElement(within(objectList).getByText("Warning"));
    expect(errorRow).toContainElement(
      within(objectList).getByText("Error: The provider returned malformed object metadata."),
    );
  });

  it("keeps sortable controls outside the single-tab-stop grid", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    const objectList = await screen.findByLabelText("Object list");
    expect(await within(objectList).findByText("manifest.json")).toBeInTheDocument();
    expect(objectList).toHaveAttribute("aria-colcount", "4");
    expect(objectList).toHaveAttribute("aria-rowcount", "4");

    const headerRow = within(objectList).getAllByRole("row")[0]!;
    expect(headerRow).toHaveAttribute("aria-rowindex", "1");
    expect(
      within(objectList)
        .getAllByRole("columnheader")
        .map((header) => header.getAttribute("aria-colindex")),
    ).toEqual(["1", "2", "3", "4"]);

    for (const label of ["Name", "Type", "Size", "Last modified"]) {
      expect(screen.getByRole("button", { name: `Sort by ${label}, ascending` })).toBeVisible();
    }
    expect(within(objectList).queryByRole("button")).not.toBeInTheDocument();
    expect(within(objectList).queryByRole("button", { name: "Sort by lastModified" })).toBeNull();
    expect(within(objectList).queryByRole("button", { name: "Sort by storage class" })).toBeNull();
    expect(within(objectList).queryByText("Modified")).not.toBeInTheDocument();
    expect(within(objectList).queryByText("Storage class")).not.toBeInTheDocument();

    vi.mocked(api.updateTab).mockClear();
    await user.click(screen.getByRole("button", { name: "Sort by Last modified, ascending" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          sort: { column: "lastModified", direction: "asc", complete: true },
        }),
      ),
    );
    expect(within(objectList).getByText("Last modified").closest("th")).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
  });

  it("ignores restored storage-class sort state in the object list", async () => {
    const state = makeState({
      sort: { column: "storageClass", direction: "asc", complete: true },
    });
    await renderWithMockApi({
      appState: state,
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({
              key: "z-live.log",
              prefix: "",
              type: "object",
              size: 12,
              lastModified: "2026-06-05T03:15:00.000Z",
              storageClass: "STANDARD",
              contentType: "text/plain",
            }),
            makeObjectRow({
              key: "a-archive.log",
              prefix: "",
              type: "object",
              size: 14,
              lastModified: "2026-06-05T03:16:00.000Z",
              storageClass: "DEEP_ARCHIVE",
              contentType: "text/plain",
            }),
          ],
          isTruncated: false,
          loadedCount: 2,
          statusMessage: "End of prefix.",
        })),
      },
    });

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    expect(await within(objectList).findByText("z-live.log")).toBeInTheDocument();
    const visibleNames = within(objectList)
      .getAllByRole("rowheader")
      .map((header) => header.textContent);

    expect(visibleNames).toEqual(["z-live.log", "a-archive.log"]);
    expect(within(objectList).queryByRole("button", { name: "Sort by storage class" })).toBeNull();
    expect(within(objectList).queryByText("DEEP_ARCHIVE")).not.toBeInTheDocument();
  });
});
