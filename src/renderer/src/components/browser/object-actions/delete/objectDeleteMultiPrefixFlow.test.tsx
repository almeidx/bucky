/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../../test/appTestHarness.js";
import { expectStartedDelete } from "./objectDeleteFlowTestHelpers.js";

describe("object delete multi-prefix flow", () => {
  installAppTestHooks();

  it("requires an empty typed bucket confirmation for multi-prefix deletes", async () => {
    const { api } = await renderWithMockApi({
      api: {
        bucketVersioning: vi.fn(async () => undefined),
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

    await user.click(screen.getByLabelText("Delete"));

    expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups");
    expect(await screen.findByText(/Type the bucket name before deleting/u)).toBeInTheDocument();
    const typedConfirmation = screen.getByLabelText("Typed delete confirmation");
    expect(typedConfirmation).toHaveValue("");
    expect(screen.getByLabelText("Confirm delete")).toBeDisabled();

    await user.type(typedConfirmation, "configs/");
    expect(screen.getByLabelText("Confirm delete")).toBeDisabled();
    await user.keyboard("{Enter}");
    expect(api.startDelete).not.toHaveBeenCalled();
    await user.clear(typedConfirmation);
    await user.type(typedConfirmation, "example-backups");
    expect(screen.getByLabelText("Confirm delete")).toBeEnabled();
    await user.keyboard("{Enter}");

    await expectStartedDelete(api, [], ["configs/", "database/"]);
  });
});
