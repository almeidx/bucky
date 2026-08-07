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

describe("object selection copy flow", () => {
  installAppTestHooks();

  it("starts copy-to-prefix plans from the row context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    const objectList = screen.getByLabelText("Object list");

    fireEvent.contextMenu(within(objectList).getByText("manifest.json"), {
      clientX: 140,
      clientY: 150,
    });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["manifest.json"] }),
      ),
    );
    await user.click(within(menu).getByRole("menuitem", { name: "Copy to Prefix" }));

    expect(await screen.findByRole("heading", { name: "Copy" })).toBeInTheDocument();
    expect(screen.getByText(/S3 copy leaves originals in place/u)).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "skip");
    await user.click(screen.getByLabelText("Start copy"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          operation: "copy",
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          destinationPrefix: "archive/",
          remoteConflictPolicy: "skip",
          items: [
            expect.objectContaining({
              sourceKey: "manifest.json",
              destinationKey: "archive/manifest.json",
              deleteOriginalAfterCopy: false,
            }),
          ],
          prefixItems: [],
        }),
      ),
    );
  });

  it("starts recursive prefix copy plans from the row context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(screen.getByText("configs"), { clientX: 96, clientY: 128 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );
    await user.click(within(menu).getByRole("menuitem", { name: "Copy to Prefix" }));

    expect(await screen.findByRole("heading", { name: "Copy" })).toBeInTheDocument();
    expect(screen.getByText(/S3 copy leaves originals in place/u)).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    expect(
      screen.getByText(/Recursive prefix copies enumerate objects as the operation runs/u),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Typed rename confirmation")).toHaveValue("");
    expect(screen.getByLabelText("Start copy")).toBeDisabled();
    await user.type(screen.getByLabelText("Typed rename confirmation"), "configs/");
    expect(screen.getByLabelText("Start copy")).toBeEnabled();
    await user.click(screen.getByLabelText("Start copy"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          operation: "copy",
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          sourcePrefix: "configs/",
          destinationPrefix: "archive/",
          items: [],
          prefixItems: [{ sourcePrefix: "configs/", destinationPrefix: "archive/" }],
        }),
      ),
    );
  });
});
