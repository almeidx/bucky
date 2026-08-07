/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("direct jump history flow", () => {
  installAppTestHooks();

  it("preserves existing history when direct path jumps stay on the current prefix", async () => {
    const historyBack = [{ connectionId, bucket: "example-backups", prefix: "" }];
    const historyForward = [{ connectionId, bucket: "example-backups", prefix: "archive/" }];
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "configs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "configs/",
        rows: [
          {
            id: "object:configs/app.json",
            type: "object" as const,
            key: "configs/app.json",
            displayName: "app.json",
            size: 100,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({
      state: {
        prefix: "configs/",
        historyBack,
        historyForward,
      },
      api: { directJump },
    });
    const user = userEvent.setup();
    const pathInput = await screen.findByLabelText("Path or S3 URI");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();

    expect(pathInput).toHaveValue("configs/");
    await user.clear(pathInput);
    await user.type(pathInput, "configs/{Enter}");

    await waitFor(() =>
      expect(directJump).toHaveBeenCalledWith(connectionId, "example-backups", "configs/"),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "configs/",
          historyBack,
          historyForward,
          selectedKeys: [],
          loaded: true,
        }),
      ),
    );
    const nextTab = vi.mocked(api.updateTab).mock.lastCall?.[0];
    expect(nextTab?.historyBack).toHaveLength(1);
    expect(nextTab?.historyForward).toHaveLength(1);
    expect(screen.getByLabelText("Back")).toBeEnabled();
    expect(screen.getByLabelText("Forward")).toBeEnabled();
    expect(await screen.findByText("app.json")).toBeInTheDocument();
  });

  it("initializes empty history for same-prefix direct path jumps without restored history", async () => {
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "configs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "configs/",
        rows: [
          {
            id: "object:configs/app.json",
            type: "object" as const,
            key: "configs/app.json",
            displayName: "app.json",
            size: 100,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({
      state: {
        prefix: "configs/",
      },
      api: { directJump },
    });
    const user = userEvent.setup();
    const pathInput = await screen.findByLabelText("Path or S3 URI");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();

    await user.clear(pathInput);
    await user.type(pathInput, "configs/{Enter}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "configs/",
          historyBack: [],
          historyForward: [],
          selectedKeys: [],
          loaded: true,
        }),
      ),
    );
    expect(screen.getByLabelText("Back")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByLabelText("Forward")).toHaveAttribute("aria-disabled", "true");
    expect(await screen.findByText("app.json")).toBeInTheDocument();
  });
});
