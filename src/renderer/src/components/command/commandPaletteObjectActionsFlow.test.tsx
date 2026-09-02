/* @vitest-environment happy-dom */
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
  runPaletteCommand,
  selectManifest,
} from "../../test/appTestHarness.js";
import {
  openCommandPalette,
  openCommandPaletteForSelectedManifest,
} from "./commandPaletteObjectActionsFlowTestHelpers.js";

describe("command palette object actions flow", () => {
  installAppTestHooks();

  it("invokes selection actions from the command palette", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    await openCommandPaletteForSelectedManifest(user);

    expect(await screen.findByText("Selection")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Download Selection" })).toHaveAccessibleDescription(
      "Uses your saved download destination when available.",
    );
    expect(screen.getByText("Download Options")).toBeInTheDocument();
    expect(screen.getByText("Copy Keys")).toBeInTheDocument();
    expect(screen.getByText("Copy S3 URIs")).toBeInTheDocument();
    expect(screen.getByText("Copy selection")).toBeInTheDocument();
    expect(await screen.findByText("Delete Selection")).toBeInTheDocument();
    expect(screen.getByText("Move selection")).toBeInTheDocument();
    expect(screen.getByText("Preview Object")).toBeInTheDocument();
    expect(screen.getByText("Edit Tags")).toBeInTheDocument();
    expect(screen.getByText("Rewrite metadata")).toBeInTheDocument();
    expect(screen.getByText("Create Presigned URL")).toBeInTheDocument();

    await user.click(screen.getByRole("option", { name: "Copy Keys" }));
    expect(writeText).toHaveBeenLastCalledWith("manifest.json");

    await openCommandPalette(user);
    await user.click(screen.getByRole("option", { name: "Copy S3 URIs" }));
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/manifest.json");

    await openCommandPalette(user);
    await user.click(screen.getByRole("option", { name: "Download Options" }));

    expect(await screen.findByRole("heading", { name: "Download" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Download" })).not.toBeInTheDocument(),
    );
  });

  it("starts selected downloads from the command palette", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
    });
    const user = userEvent.setup();

    await openCommandPaletteForSelectedManifest(user);
    await user.click(screen.getByRole("option", { name: "Download Selection" }));

    await waitFor(() =>
      expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
    );
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/default-downloads",
        destinationKind: "directory",
        pathLayout: "selection",
        conflictPolicy: "ask",
      }),
    );
    expect(screen.queryByRole("dialog", { name: "Download" })).not.toBeInTheDocument();
  });

  it("selects all loaded rows from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    await openCommandPalette(user);
    await user.click(screen.getByRole("option", { name: "Select All Loaded" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "manifest.json", "README.md"],
          selectedRowIds: ["prefix:configs/", "object:manifest.json", "object:README.md"],
        }),
      ),
    );
    expect(await screen.findByRole("heading", { name: "3 selected" })).toBeInTheDocument();
  });

  it("invokes single-object detail actions from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await openCommandPaletteForSelectedManifest(user);
    vi.mocked(api.headObject).mockClear();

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
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Presigned GET" })).not.toBeInTheDocument(),
    );

    await runPaletteCommand(user, "Rewrite metadata", "metadata");

    expect(await screen.findByRole("heading", { name: "Rewrite metadata" })).toBeInTheDocument();
    expect(
      screen.getByText("Rewrites this object").closest('[data-slot="alert"]'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Content type")).toHaveValue("application/json");
    expect(screen.getByLabelText("User metadata")).toHaveValue("owner=ops");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Rewrite metadata" })).not.toBeInTheDocument(),
    );

    await runPaletteCommand(user, "Edit Tags", "tags");

    expect(await screen.findByText(/without rewriting it/u)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Tags" })).toHaveValue("env=prod\nteam=platform");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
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

    vi.mocked(api.preview).mockClear();
    await runPaletteCommand(user, "Preview Object", "preview");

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
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "manifest.json" })).not.toBeInTheDocument(),
    );
  });

  it("opens selection mutation dialogs from the command palette", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await openCommandPaletteForSelectedManifest(user);
    await user.click(screen.getByRole("option", { name: "Move selection" }));

    expect(await screen.findByRole("heading", { name: "Move objects" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Destination prefix")).toHaveFocus());
    expect(screen.getByLabelText("Destination bucket")).toHaveValue("example-backups");
    expect(screen.getByLabelText("Remote conflict policy")).toHaveValue("cancel");
    expect(
      screen.getByText(/Move copies each object, then deletes its original/u),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Confirmation")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Move objects" })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(screen.getByRole("grid", { name: "Object list" })).toHaveFocus());

    await openCommandPaletteForSelectedManifest(user);
    await user.click(screen.getByRole("option", { name: "Delete Selection" }));

    const deleteDialog = await screen.findByRole("alertdialog", { name: "Delete" });
    expect(
      within(deleteDialog).getByText("Review the captured delete request."),
    ).toBeInTheDocument();
    expect(within(deleteDialog).getByText("manifest.json")).toBeInTheDocument();
    expect(within(deleteDialog).getByLabelText("Confirm delete")).toBeEnabled();
    await user.click(within(deleteDialog).getByLabelText("Cancel delete"));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog", { name: "Delete" })).not.toBeInTheDocument(),
    );
  });

  it("keeps delete confirmation focus ahead of palette restoration", async () => {
    const versioning = Promise.withResolvers<string | undefined>();
    await renderWithMockApi({
      api: { bucketVersioning: vi.fn(() => versioning.promise) },
    });
    const user = userEvent.setup();
    await selectManifest(user);
    const objectList = screen.getByLabelText("Object list");
    objectList.focus();

    await openCommandPalette(user);
    await user.click(screen.getByRole("option", { name: "Delete Selection" }));

    const deleteDialog = await screen.findByRole("alertdialog", { name: "Delete" });
    const cancel = within(deleteDialog).getByLabelText("Cancel delete");
    await waitFor(() => expect(cancel).toHaveFocus());

    await user.click(cancel);
    await waitFor(() => expect(objectList).toHaveFocus());
    versioning.resolve(undefined);
    await versioning.promise;
  });
});
