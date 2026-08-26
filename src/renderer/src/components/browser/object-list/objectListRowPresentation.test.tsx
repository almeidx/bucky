/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import {
  escapeKeyForDisplay,
  makeObjectRow,
  objectDetailsToInspector,
} from "../../../../../shared/modelObjectRows.js";
import type { ObjectRow } from "../../../../../shared/types.js";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import { prefixResult } from "./objectListPrefixListingFlowTestHelpers.js";

installAppTestHooks();

function listPrefixWithRows(rows: ObjectRow[]) {
  return vi.fn<BuckyApi["listPrefix"]>(async () => prefixResult(rows));
}

function headObjectDetails(details: { size: number; lastModified?: string; contentType: string }) {
  return vi.fn<BuckyApi["headObject"]>(async (_connection, bucket, key) =>
    objectDetailsToInspector({ bucket, key, ...details }),
  );
}

function inspectorPane(): HTMLElement {
  const pane = document.querySelector(".inspector");
  expect(pane).toBeInstanceOf(HTMLElement);
  return pane as HTMLElement;
}

const contentTypeLabelCases = [
  {
    labelKind: "image subtype",
    label: "PNG image",
    key: "diagrams/topology.png",
    size: 2048,
    contentType: "image/png",
  },
  {
    labelKind: "text subtype",
    label: "Csv text",
    key: "exports/snapshot.csv",
    size: 512,
    contentType: "text/csv; charset=utf-8",
  },
] as const;

const timestampCases = [
  {
    name: "formats provider timestamps as yyyy-mm-dd hh:mm:ss in the table and inspector",
    key: "dated-report.csv",
    lastModified: "2026-06-13T18:10:42.000Z",
    contentType: "text/csv",
    expectedDisplay: "2026-06-13 18:10:42",
  },
  {
    name: "keeps unparseable provider timestamps visible instead of blanking them",
    key: "raw-date.txt",
    lastModified: "not-a-provider-date",
    contentType: "text/plain",
    expectedDisplay: "not-a-provider-date",
  },
] as const;

describe("object list type labels", () => {
  it.each(contentTypeLabelCases)(
    "labels objects by detected $labelKind",
    async ({ contentType, key, label, size }) => {
      await renderWithMockApi({
        api: {
          listPrefix: listPrefixWithRows([
            makeObjectRow({ key, prefix: "", type: "object", size, contentType }),
          ]),
        },
      });

      const objectList = await screen.findByRole("grid", { name: "Object list" });
      expect(within(objectList).getByText(label)).toBeInTheDocument();
    },
  );

  it("renders ambiguous object, prefix, and folder-marker rows with distinct type labels", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: listPrefixWithRows([
          makeObjectRow({ key: "foo", prefix: "", type: "object", size: 12 }),
          makeObjectRow({ key: "foo/", prefix: "", type: "prefix" }),
          makeObjectRow({ key: "foo/", prefix: "", type: "folder-marker", size: 0 }),
        ]),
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
        listPrefix: listPrefixWithRows([
          makeObjectRow({
            key: "guide.mdx",
            prefix: "",
            type: "object",
            size: 256,
            contentType: "application/octet-stream",
          }),
        ]),
        headObject: headObjectDetails({
          size: 256,
          lastModified: "2026-06-13T18:10:42.000Z",
          contentType: "application/octet-stream",
        }),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByLabelText("Object list");
    expect(within(objectList).getByText("guide.mdx")).toBeInTheDocument();
    expect(within(objectList).getByText("MDX")).toBeInTheDocument();
    expect(within(objectList).queryByText("Object")).not.toBeInTheDocument();

    await user.click(within(objectList).getByText("guide.mdx"));

    expect(within(inspectorPane()).getByText("MDX")).toBeInTheDocument();
  });
});

describe("object list inspector formatting", () => {
  it("renders unusual S3 keys as safe row labels while preserving raw inspector keys", async () => {
    const rawKey = " \u001b[31m\nreport.txt ";
    const row = makeObjectRow({ key: rawKey, prefix: "", type: "object", size: 9 });
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: listPrefixWithRows([row]),
        headObject: headObjectDetails({
          size: 9,
          lastModified: "2026-06-05T03:15:00.000Z",
          contentType: "text/plain",
        }),
      },
    });
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    expect(await screen.findByText("\\u0020\\u001b[31m\\nreport.txt\\u0020")).toBeInTheDocument();
    await user.click(screen.getByText(row.displayName));

    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(connectionId, "example-backups", rawKey, false),
    );
    const inspectorView = within(inspectorPane());
    await user.click(inspectorView.getByRole("button", { name: "Object address" }));
    expect(inspectorView.getAllByText(escapeKeyForDisplay(rawKey))).not.toHaveLength(0);
    expect(
      inspectorView.getByText(`s3://example-backups/${escapeKeyForDisplay(rawKey)}`),
    ).toBeInTheDocument();

    await user.click(inspectorView.getByRole("button", { name: "Copy key" }));
    expect(writeText).toHaveBeenLastCalledWith(rawKey);

    await user.click(inspectorView.getByRole("button", { name: "Copy S3 URI" }));
    expect(writeText).toHaveBeenLastCalledWith(`s3://example-backups/${rawKey}`);
  });

  it.each(timestampCases)("$name", async ({ contentType, expectedDisplay, key, lastModified }) => {
    await renderWithMockApi({
      api: {
        listPrefix: listPrefixWithRows([
          makeObjectRow({ key, prefix: "", type: "object", size: 64, lastModified, contentType }),
        ]),
        headObject: headObjectDetails({ size: 64, lastModified, contentType }),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    expect(within(objectList).getByText(expectedDisplay)).toBeInTheDocument();

    await user.click(within(objectList).getByText(key));

    expect(within(inspectorPane()).getByText(expectedDisplay)).toBeInTheDocument();
  });
});
