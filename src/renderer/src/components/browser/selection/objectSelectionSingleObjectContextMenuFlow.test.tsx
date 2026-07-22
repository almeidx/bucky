/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  expectPreviewOverlay,
  installAppTestHooks,
  makeState,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object selection single-object context-menu flow", () => {
  installAppTestHooks();

  it("opens the presign flow from a single-object context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.headObject).mockClear();

    fireEvent.contextMenu(screen.getByText("manifest.json"), { clientX: 140, clientY: 150 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Create Presigned URL" }));

    expect(await screen.findByRole("heading", { name: "Presigned GET" })).toBeInTheDocument();
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    await user.click(screen.getByLabelText("Generate presigned URL"));

    await waitFor(() =>
      expect(api.presign).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        expiresInSeconds: 3600,
        filename: undefined,
      }),
    );
  });

  it("opens the metadata rewrite flow from a single-object context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.headObject).mockClear();

    fireEvent.contextMenu(screen.getByText("manifest.json"), { clientX: 140, clientY: 150 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Edit Metadata" }));

    expect(await screen.findByRole("heading", { name: "Metadata Rewrite" })).toBeInTheDocument();
    expect(screen.getByText(/CopyObject and MetadataDirective=REPLACE/u)).toBeInTheDocument();
    expect(screen.getByLabelText("Content type")).toHaveValue("application/json");
    expect(screen.getByLabelText("User metadata")).toHaveValue("owner=ops");
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
  });

  it("opens object previews from a single-object context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.headObject).mockClear();
    const objectList = screen.getByLabelText("Object list");
    objectList.focus();

    fireEvent.contextMenu(screen.getByText("manifest.json"), { clientX: 140, clientY: 150 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Preview" }));

    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          requestId: expect.stringMatching(/^preview-/u),
        }),
      ),
    );
    expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument();
    const dialog = expectPreviewOverlay();
    await waitFor(() => expect(dialog).toHaveFocus());

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Object preview" })).not.toBeInTheDocument(),
    );
    expect(objectList).toHaveFocus();
  });

  it("shows previews in an overlay without opening the inspector from a single-object context menu", async () => {
    const { api } = await renderWithMockApi({
      appState: makeState({}, { inspectorOpen: false }),
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.setLayout).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    const inspectorPane = document.querySelector("aside.inspector");
    expect(inspectorPane).toHaveAttribute("aria-hidden", "true");

    fireEvent.contextMenu(screen.getByText("manifest.json"), { clientX: 140, clientY: 150 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Preview" }));

    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          requestId: expect.stringMatching(/^preview-/u),
        }),
      ),
    );
    expect(api.setLayout).not.toHaveBeenCalled();
    expect(inspectorPane).toHaveAttribute("aria-hidden", "true");
    expectPreviewOverlay();
  });
});
