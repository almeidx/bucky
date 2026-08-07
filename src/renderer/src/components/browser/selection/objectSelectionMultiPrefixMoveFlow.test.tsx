/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object selection multi-prefix move flow", () => {
  installAppTestHooks();

  it("requires an empty typed bucket confirmation for multi-prefix rename plans", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "prefix:configs/",
              type: "prefix" as const,
              key: "configs/",
              displayName: "configs",
            },
            {
              id: "prefix:database/",
              type: "prefix" as const,
              key: "database/",
              displayName: "database",
            },
            {
              id: "object:manifest.json",
              type: "object" as const,
              key: "manifest.json",
              displayName: "manifest.json",
              size: 3481,
            },
          ],
          isTruncated: false,
          loadedCount: 3,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("database");
    const objectList = screen.getByLabelText("Object list");
    fireEvent.click(within(objectList).getByText("configs"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );

    fireEvent.click(within(objectList).getByText("database"), { ctrlKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/", "database/"] }),
      ),
    );

    fireEvent.contextMenu(within(objectList).getByText("database"), { clientX: 96, clientY: 128 });
    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Rename or Move" }));

    expect(await screen.findByRole("heading", { name: "Rename / Move" })).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    expect(screen.getByText(/Type the bucket name before starting/u)).toBeInTheDocument();
    const typedConfirmation = screen.getByLabelText("Typed rename confirmation");
    expect(typedConfirmation).toHaveValue("");
    expect(screen.getByLabelText("Start rename or move")).toBeDisabled();

    await user.type(typedConfirmation, "configs/");
    expect(screen.getByLabelText("Start rename or move")).toBeDisabled();
    await user.clear(typedConfirmation);
    await user.type(typedConfirmation, "example-backups");
    expect(screen.getByLabelText("Start rename or move")).toBeEnabled();
    await user.click(screen.getByLabelText("Start rename or move"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          sourcePrefix: "configs/",
          destinationPrefix: "archive/",
          remoteConflictPolicy: "cancel",
          items: [],
          prefixItems: [
            { sourcePrefix: "configs/", destinationPrefix: "archive/" },
            { sourcePrefix: "database/", destinationPrefix: "archive/" },
          ],
        }),
      ),
    );
  });
});
