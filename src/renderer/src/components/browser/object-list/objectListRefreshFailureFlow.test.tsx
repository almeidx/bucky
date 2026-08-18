/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { deferred, installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list refresh failure flow", () => {
  installAppTestHooks();

  it("uses a generic fallback when prefix loading fails with an unstructured error", async () => {
    const listPrefix = vi.fn(() => Promise.reject("provider failed"));
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByRole("button", { name: "Refresh to load" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh to load" }));
    expect(await screen.findAllByText("Prefix load failed.")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Retry refresh" })).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("keeps loaded rows visible when manual refresh fails", async () => {
    const refreshResult = deferred<Awaited<ReturnType<BuckyApi["listPrefix"]>>>();
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:manifest.json",
            type: "object" as const,
            key: "manifest.json",
            displayName: "manifest.json",
            size: 3481,
          },
          {
            id: "object:README.md",
            type: "object" as const,
            key: "README.md",
            displayName: "README.md",
            size: 1200,
          },
        ],
        isTruncated: false,
        loadedCount: 2,
        statusMessage: "End of prefix.",
      })
      .mockImplementationOnce(() => refreshResult.promise);
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    const refreshButton = screen.getByRole("button", { name: "Refresh" });
    expect(refreshButton.querySelector("svg")).toHaveClass("motion-safe:animate-spin");
    await act(async () => {
      refreshResult.reject(new Error("Provider offline"));
      await refreshResult.promise.catch(() => undefined);
    });

    expect(await screen.findByText("Provider offline")).toBeInTheDocument();
    expect(refreshButton).toHaveAttribute("aria-disabled", "false");
    expect(refreshButton.querySelector("svg")).not.toHaveClass("motion-safe:animate-spin");
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(screen.getByText("README.md")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("offers an in-pane retry when manual refresh fails on an empty prefix", async () => {
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "",
        rows: [],
        isTruncated: false,
        loadedCount: 0,
        statusMessage: "End of prefix.",
      })
      .mockRejectedValueOnce(new Error("Provider offline"))
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:manifest.json",
            type: "object" as const,
            key: "manifest.json",
            displayName: "manifest.json",
            size: 3481,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      });
    await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findAllByText("End of prefix.")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Refresh to load" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refresh" }));

    expect(await screen.findAllByText("Provider offline")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Retry refresh" }));

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(3);
  });
});
