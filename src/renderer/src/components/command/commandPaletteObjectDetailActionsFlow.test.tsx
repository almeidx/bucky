/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  expectPreviewOverlay,
  installAppTestHooks,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import { openCommandPaletteForSelectedManifest } from "./commandPaletteObjectActionsFlowTestHelpers.js";

describe("command palette object detail actions flow", () => {
  installAppTestHooks();

  it("invokes single-object actions from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await openCommandPaletteForSelectedManifest(user);
    vi.mocked(api.headObject).mockClear();

    expect(await screen.findByText("Preview Object")).toBeInTheDocument();
    expect(screen.getByText("Edit Tags")).toBeInTheDocument();
    expect(screen.getByText("Edit Metadata")).toBeInTheDocument();
    expect(screen.getByText("Create Presigned URL")).toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "Create Presigned URL" }));

    expect(await screen.findByRole("heading", { name: "Presigned GET" })).toBeInTheDocument();
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
  });

  it("opens the metadata rewrite flow from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await openCommandPaletteForSelectedManifest(user);
    vi.mocked(api.headObject).mockClear();

    await user.click(screen.getByRole("option", { name: "Edit Metadata" }));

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

  it("opens the tag edit flow from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await openCommandPaletteForSelectedManifest(user);
    vi.mocked(api.headObject).mockClear();

    await user.click(screen.getByRole("option", { name: "Edit Tags" }));

    expect(await screen.findByText(/Tags are written in place/u)).toBeInTheDocument();
    expect(screen.getByText(/does not rewrite the object or change the ETag/u)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Tags" })).toHaveValue("env=prod\nteam=platform");
    await user.click(screen.getByRole("button", { name: "Close dialog" }));
    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    await user.click(inspectorView.getByRole("button", { name: "Provider data" }));
    expect(inspectorView.getByText("Tags")).toBeInTheDocument();
    expect(inspectorView.getByText("env=prod, team=platform")).toBeInTheDocument();
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        true,
      ),
    );
  });

  it("opens object previews from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await openCommandPaletteForSelectedManifest(user);
    vi.mocked(api.headObject).mockClear();

    await user.click(screen.getByRole("option", { name: "Preview Object" }));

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
          bucket: "example-backups",
          connectionId,
          key: "manifest.json",
          requestId: expect.stringMatching(/^preview-/u),
        }),
      ),
    );
    expectPreviewOverlay();
  });
});
