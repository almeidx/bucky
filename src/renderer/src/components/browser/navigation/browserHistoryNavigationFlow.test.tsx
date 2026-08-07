/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("browser toolbar history navigation flow", () => {
  installAppTestHooks();

  it("tracks prefix history for toolbar Back and Forward navigation", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows:
        request.prefix === ""
          ? [
              {
                id: "prefix:configs/",
                type: "prefix" as const,
                key: "configs/",
                displayName: "configs",
              },
            ]
          : [
              {
                id: `object:${request.prefix}item.json`,
                type: "object" as const,
                key: `${request.prefix}item.json`,
                displayName: "item.json",
                size: 128,
              },
            ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("configs");
    expect(screen.getByLabelText("Back")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByLabelText("Forward")).toHaveAttribute("aria-disabled", "true");

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    await user.dblClick(screen.getByText("configs"));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "configs/",
          historyBack: [
            expect.objectContaining({
              connectionId,
              bucket: "example-backups",
              prefix: "",
            }),
          ],
          historyForward: [],
        }),
      ),
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
    expect(screen.getByLabelText("Back")).toBeEnabled();
    expect(screen.getByLabelText("Forward")).toHaveAttribute("aria-disabled", "true");

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    await user.click(screen.getByLabelText("Back"));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "" })),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "",
          historyBack: [],
          historyForward: [
            expect.objectContaining({
              connectionId,
              bucket: "example-backups",
              prefix: "configs/",
            }),
          ],
        }),
      ),
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    expect(screen.getByLabelText("Back")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByLabelText("Forward")).toBeEnabled();

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    await user.click(screen.getByLabelText("Forward"));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "configs/",
          historyBack: [
            expect.objectContaining({
              connectionId,
              bucket: "example-backups",
              prefix: "",
            }),
          ],
          historyForward: [],
        }),
      ),
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
  });
});
