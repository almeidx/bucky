/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list prefix startup failure flow", () => {
  installAppTestHooks();

  it("falls back to refresh affordance when active-tab startup load fails", async () => {
    let attempts = 0;
    const listPrefix = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error("Provider offline");
      }
      return {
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
      };
    });
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findAllByText("Refresh to load.")).toHaveLength(2);
    const refreshButton = screen.getByRole("button", { name: "Refresh to load" });
    expect(screen.queryByText("Provider offline")).not.toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(1);
    expect(api.updateTab).not.toHaveBeenCalled();

    await user.click(refreshButton);

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ loaded: true })),
    );
  });
});
