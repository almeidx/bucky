/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  escapeKeyForDisplay,
  makeObjectRow,
  objectDetailsToInspector,
} from "../../../../../shared/model.js";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object list inspector formatting", () => {
  installAppTestHooks();

  it("renders unusual S3 keys as safe row labels while preserving raw inspector keys", async () => {
    const rawKey = " \u001b[31m\nreport.txt ";
    const row = makeObjectRow({
      key: rawKey,
      prefix: "",
      type: "object",
      size: 9,
    });
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [row],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
        headObject: vi.fn(async (_connection, bucket, key) =>
          objectDetailsToInspector({
            bucket,
            key,
            size: 9,
            lastModified: "2026-06-05T03:15:00.000Z",
            contentType: "text/plain",
          }),
        ),
      },
    });
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    expect(await screen.findByText("\\u0020\\u001b[31m\\nreport.txt\\u0020")).toBeInTheDocument();
    await user.click(screen.getByText(row.displayName));

    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(connectionId, "example-backups", rawKey, false),
    );
    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    await user.click(inspectorView.getByRole("button", { name: "Object address" }));
    expect(inspectorView.getByText(escapeKeyForDisplay(rawKey))).toBeInTheDocument();
    expect(
      inspectorView.getByText(`s3://example-backups/${escapeKeyForDisplay(rawKey)}`),
    ).toBeInTheDocument();

    inspectorView.getByRole("button", { name: "More object actions" }).focus();
    await user.keyboard("{ArrowDown}");
    await user.click(screen.getByRole("menuitem", { name: "Copy S3 URI" }));
    expect(writeText).toHaveBeenLastCalledWith(`s3://example-backups/${rawKey}`);
  });

  it("formats provider timestamps as yyyy-mm-dd hh:mm:ss in the table and inspector", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({
              key: "dated-report.csv",
              prefix: "",
              type: "object",
              size: 64,
              lastModified: "2026-06-13T18:10:42.000Z",
              contentType: "text/csv",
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
            size: 64,
            lastModified: "2026-06-13T18:10:42.000Z",
            contentType: "text/csv",
          }),
        ),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    expect(within(objectList).getByText("2026-06-13 18:10:42")).toBeInTheDocument();

    await user.click(within(objectList).getByText("dated-report.csv"));

    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    expect(
      within(inspectorPane as HTMLElement).getByText("2026-06-13 18:10:42"),
    ).toBeInTheDocument();
  });

  it("keeps unparseable provider timestamps visible instead of blanking them", async () => {
    await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({
              key: "raw-date.txt",
              prefix: "",
              type: "object",
              size: 64,
              lastModified: "not-a-provider-date",
              contentType: "text/plain",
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
            size: 64,
            lastModified: "not-a-provider-date",
            contentType: "text/plain",
          }),
        ),
      },
    });
    const user = userEvent.setup();

    const objectList = await screen.findByRole("grid", { name: "Object list" });
    expect(within(objectList).getByText("not-a-provider-date")).toBeInTheDocument();

    await user.click(within(objectList).getByText("raw-date.txt"));

    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    expect(
      within(inspectorPane as HTMLElement).getByText("not-a-provider-date"),
    ).toBeInTheDocument();
  });
});
