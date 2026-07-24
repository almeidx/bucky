/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { chooseSidebarBucketAction } from "../../components/chrome/sidebarBucketActionsTestHelpers.js";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("manual bucket sidebar save flow", () => {
  installAppTestHooks();

  it("pins a manual bucket without opening it", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          { name: "logs", status: "unverified" as const, manuallyPinned: true },
        ]),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.listPrefix).mockClear();

    await chooseSidebarBucketAction(user, "Add manual bucket");
    expect(screen.getByRole("button", { name: "Save manual bucket" })).toBeDisabled();
    await user.type(screen.getByLabelText("Manual bucket name"), "logs/archive/");
    await user.click(screen.getByRole("button", { name: "Save manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "logs"],
      }),
    );
    expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });
});
