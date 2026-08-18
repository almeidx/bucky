/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { deferred, installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list refresh cancellation flow", () => {
  installAppTestHooks();

  it("cancels an in-progress prefix refresh without replacing visible rows", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const refreshResult = deferred<ListPrefixResult>();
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
      .mockImplementationOnce(() => refreshResult.promise);
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("initial.log")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    const refreshButton = screen.getByRole("button", { name: "Refresh" });
    expect(refreshButton).toHaveAttribute("aria-disabled", "true");
    expect(refreshButton.querySelector("svg")).toHaveClass("motion-safe:animate-spin");
    await user.click(refreshButton);
    expect(listPrefix).toHaveBeenCalledTimes(2);
    const requestId = listPrefix.mock.calls[1]?.[0].requestId;
    await user.click(await screen.findByLabelText("Cancel prefix load"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    expect(await screen.findByText("Canceling prefix load.")).toBeInTheDocument();
    expect(screen.getByText("initial.log")).toBeInTheDocument();
    expect(refreshButton).toHaveAttribute("aria-disabled", "true");
    expect(refreshButton.querySelector("svg")).not.toHaveClass("motion-safe:animate-spin");

    refreshResult.resolve({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:late-refresh.log",
          type: "object" as const,
          key: "late-refresh.log",
          displayName: "late-refresh.log",
          size: 2,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    });

    expect(await screen.findByText("Prefix load canceled.")).toBeInTheDocument();
    expect(screen.getByText("initial.log")).toBeInTheDocument();
    expect(screen.queryByText("late-refresh.log")).not.toBeInTheDocument();
    expect(refreshButton).toHaveAttribute("aria-disabled", "false");
  });

  it("keeps prefix refresh cancellation visible when the canceled request rejects", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const refreshResult = deferred<ListPrefixResult>();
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
      .mockImplementationOnce(() => refreshResult.promise);
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("initial.log")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    const requestId = listPrefix.mock.calls[1]?.[0].requestId;
    await user.click(await screen.findByLabelText("Cancel prefix load"));

    expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
    expect(await screen.findByText("Canceling prefix load.")).toBeInTheDocument();

    await act(async () => {
      refreshResult.reject(new Error("Provider aborted the prefix request."));
      await refreshResult.promise.catch(() => undefined);
    });

    expect(await screen.findByText("Prefix load canceled.")).toBeInTheDocument();
    expect(screen.getByText("initial.log")).toBeInTheDocument();
    expect(screen.queryByText("Provider aborted the prefix request.")).not.toBeInTheDocument();
  });
});
