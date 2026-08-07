/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  confirmLoadAllRows,
  loadAllBucketName,
  loadAllObjectRow,
  loadAllResult,
  openLoadAllRowsDialog,
  type ListPrefixRequest,
  type ListPrefixResult,
} from "./objectListPrefixLoadAllFlowTestHelpers.js";

describe("object list prefix load-all direct-jump guard integration", () => {
  installAppTestHooks();

  it("ignores stale load-all responses after a direct path jump", async () => {
    const nextPage = deferred<ListPrefixResult>();
    const listPrefix = vi.fn(async (request: ListPrefixRequest) => {
      if (request.continuationToken) {
        return nextPage.promise;
      }
      return loadAllResult({
        rows: [loadAllObjectRow("a.bin")],
        continuationToken: "page-2",
        isTruncated: true,
        statusMessage: "Loaded first page.",
      });
    });
    const directJump = vi.fn(async () => ({
      bucket: loadAllBucketName,
      prefix: "logs/",
      treatedAs: "prefix" as const,
      rows: loadAllResult({
        prefix: "logs/",
        rows: [loadAllObjectRow("logs/run.log", 32, "logs/")],
      }),
    }));
    await renderWithMockApi({ api: { directJump, listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("a.bin");
    const dialog = await openLoadAllRowsDialog(user);
    await confirmLoadAllRows(user, dialog);
    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");

    expect(await screen.findByText("run.log")).toBeInTheDocument();
    expect(directJump).toHaveBeenCalledWith(connectionId, loadAllBucketName, "logs/");
    expect(screen.queryByRole("button", { name: "Cancel load all rows" })).not.toBeInTheDocument();
    await act(async () => {
      nextPage.resolve(loadAllResult({ rows: [loadAllObjectRow("d.bin", 4)] }));
      await nextPage.promise;
    });

    expect(screen.queryByText("d.bin")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Load all context changed. Open the load-all action again to continue."),
    ).not.toBeInTheDocument();
    expect(screen.getByText("run.log")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
  });
});
