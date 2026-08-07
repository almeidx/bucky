/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeObjectRow, objectDetailsToInspector } from "../../../../../shared/model.js";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list type labels", () => {
  installAppTestHooks();

  it("labels image objects by detected image subtype", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({
              key: "diagrams/topology.png",
              prefix: "",
              type: "object",
              size: 2048,
              contentType: "image/png",
            }),
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
      },
    });

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    expect(within(objectList).getByText("PNG image")).toBeInTheDocument();
  });

  it("labels text objects by detected text subtype", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({
              key: "exports/snapshot.csv",
              prefix: "",
              type: "object",
              size: 512,
              contentType: "text/csv; charset=utf-8",
            }),
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
      },
    });

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    expect(within(objectList).getByText("Csv text")).toBeInTheDocument();
  });

  it("renders ambiguous object, prefix, and folder-marker rows with distinct type labels", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({ key: "foo", prefix: "", type: "object", size: 12 }),
            makeObjectRow({ key: "foo/", prefix: "", type: "prefix" }),
            makeObjectRow({ key: "foo/", prefix: "", type: "folder-marker", size: 0 }),
          ],
          isTruncated: false,
          loadedCount: 3,
          statusMessage: "End of prefix.",
        })),
      },
    });

    const objectList = await screen.findByLabelText("Object list");
    const rowViews = within(objectList).getAllByRole("row");

    expect(rowViews.some((row) => within(row).queryByText("Object") !== null)).toBe(true);
    expect(rowViews.some((row) => within(row).queryByText("Prefix") !== null)).toBe(true);
    expect(rowViews.some((row) => within(row).queryByText("Folder marker") !== null)).toBe(true);
    expect(within(objectList).getAllByText("foo")).toHaveLength(3);
  });

  it("renders MDX objects with a document type label", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({
              key: "guide.mdx",
              prefix: "",
              type: "object",
              size: 256,
              contentType: "application/octet-stream",
            }),
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
        headObject: vi.fn(async (_connection, bucket, key) =>
          objectDetailsToInspector({
            bucket,
            key,
            size: 256,
            lastModified: "2026-06-13T18:10:42.000Z",
            contentType: "application/octet-stream",
          }),
        ),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByLabelText("Object list");
    expect(within(objectList).getByText("guide.mdx")).toBeInTheDocument();
    expect(within(objectList).getByText("MDX")).toBeInTheDocument();
    expect(within(objectList).queryByText("Object")).not.toBeInTheDocument();

    await user.click(within(objectList).getByText("guide.mdx"));

    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    expect(within(inspectorPane as HTMLElement).getByText("MDX")).toBeInTheDocument();
  });
});
