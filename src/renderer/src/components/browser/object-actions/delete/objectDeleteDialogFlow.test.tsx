/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../../preload/api.js";
import {
  chooseInspectorAction,
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../../../test/appTestHarness.js";
import { expectStartedDelete } from "./objectDeleteFlowTestHelpers.js";

type BucketVersioning = BuckyApi["bucketVersioning"];
type ListPrefix = BuckyApi["listPrefix"];
type User = ReturnType<typeof userEvent.setup>;

function versionedApi(status: string) {
  return { bucketVersioning: vi.fn<BucketVersioning>(async () => status) };
}

async function selectTwoObjectRows(user: User): Promise<void> {
  await screen.findByText("manifest.json");
  const objectList = screen.getByLabelText("Object list");
  objectList.focus();
  await user.keyboard("{ArrowDown}");
  await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
  await screen.findByRole("heading", { name: "2 selected" });
}

describe("object delete dialog flow", () => {
  installAppTestHooks();

  it("opens a cancellable checking state before versioning resolves", async () => {
    const versioning = Promise.withResolvers<string | undefined>();
    const { api } = await renderWithMockApi({
      api: { bucketVersioning: vi.fn<BucketVersioning>(() => versioning.promise) },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Delete object");

    const dialog = await screen.findByRole("alertdialog", { name: "Delete" });
    expect(within(dialog).getByText("Checking bucket versioning…")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Checking bucket versioning")).toBeDisabled();
    expect(within(dialog).getByLabelText("Cancel delete")).toBeEnabled();
    await user.click(within(dialog).getByLabelText("Cancel delete"));
    versioning.resolve("Enabled");
    await versioning.promise;

    expect(api.startDelete).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog", { name: "Delete" })).not.toBeInTheDocument();
  });

  it.each([
    {
      name: "single-object",
      open: async (user: User) => {
        await selectManifest(user);
        await chooseInspectorAction(user, "Delete object");
      },
      dialogTexts: [] as string[],
      keys: ["manifest.json"],
    },
    {
      name: "multi-object",
      open: async (user: User) => {
        await selectTwoObjectRows(user);
        await user.click(screen.getByLabelText("Delete"));
      },
      dialogTexts: ["Review the captured delete request.", "manifest.json", "README.md"],
      keys: ["manifest.json", "README.md"],
    },
  ])(
    "shows delete-marker warnings for versioned $name deletes",
    async ({ open, dialogTexts, keys }) => {
      const { api } = await renderWithMockApi({ api: versionedApi("Enabled") });
      const user = userEvent.setup();

      await open(user);

      expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups");
      expect(await screen.findByText(/Delete creates a delete marker/u)).toBeInTheDocument();
      const deleteDialogView = within(screen.getByRole("alertdialog", { name: "Delete" }));
      for (const text of dialogTexts) {
        expect(deleteDialogView.getByText(text)).toBeInTheDocument();
      }
      expect(screen.queryByLabelText("Confirmation")).not.toBeInTheDocument();
      await user.click(screen.getByLabelText("Confirm delete"));

      await expectStartedDelete(api, keys, []);
    },
  );

  it.each(["Enabled", "Suspended"])(
    "shows delete-marker warnings for %s bucket prefix deletes",
    async (versioningStatus) => {
      const { api } = await renderWithMockApi({ api: versionedApi(versioningStatus) });
      const user = userEvent.setup();

      await user.click(await screen.findByText("configs"));
      await user.click(screen.getByLabelText("Delete"));

      expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups");
      expect(await screen.findByText(/Delete creates a delete marker/u)).toBeInTheDocument();
      expect(
        screen.getByText("Prefix contents are discovered during execution."),
      ).toBeInTheDocument();
      expect(screen.getByLabelText("Confirm delete")).toBeDisabled();
      const confirmation = screen.getByLabelText("Confirmation");
      expect(confirmation).toHaveAttribute("aria-invalid", "false");
      expect(screen.queryByText("Confirmation does not match.")).not.toBeInTheDocument();
      await user.type(confirmation, "wrong/");
      expect(screen.getByLabelText("Confirm delete")).toBeDisabled();
      expect(confirmation).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByText("Confirmation does not match.")).toBeInTheDocument();
      await user.keyboard("{Enter}");
      expect(api.startDelete).not.toHaveBeenCalled();
      await user.clear(confirmation);
      expect(confirmation).toHaveAttribute("aria-invalid", "false");
      expect(screen.queryByText("Confirmation does not match.")).not.toBeInTheDocument();
      await user.type(confirmation, "configs/");
      expect(screen.getByLabelText("Confirm delete")).toBeEnabled();
      await user.click(screen.getByLabelText("Confirm delete"));

      await expectStartedDelete(api, [], ["configs/"]);
    },
  );

  it("keeps recursive delete typed confirmation empty when versioning detection fails", async () => {
    const { api } = await renderWithMockApi({
      api: {
        bucketVersioning: vi.fn<BucketVersioning>(async () =>
          Promise.reject(new Error("Versioning denied")),
        ),
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByText("configs"));
    await user.click(screen.getByLabelText("Delete"));

    expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups");
    expect(await screen.findByText(/Type the exact prefix shown above/u)).toBeInTheDocument();
    expect(screen.getByText(/Bucket versioning could not be checked/u)).toBeInTheDocument();
    expect(screen.queryByText(/Delete creates a delete marker/u)).not.toBeInTheDocument();
    const typedConfirmation = screen.getByLabelText("Confirmation");
    expect(typedConfirmation).toHaveValue("");
    expect(screen.getByLabelText("Confirm delete")).toBeDisabled();

    await user.type(typedConfirmation, "configs/");
    expect(screen.getByLabelText("Confirm delete")).toBeEnabled();
    await user.keyboard("{Enter}");

    await expectStartedDelete(api, [], ["configs/"]);
  });

  it("requires an empty typed bucket confirmation for multi-prefix deletes", async () => {
    const { api } = await renderWithMockApi({
      api: {
        bucketVersioning: vi.fn<BucketVersioning>(async () => undefined),
        listPrefix: vi.fn<ListPrefix>(async () => ({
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
    expect(await screen.findByText(/Type the bucket name shown above/u)).toBeInTheDocument();
    expect(
      screen.getByText("Bucket versioning check complete. Delete is available."),
    ).toBeInTheDocument();
    const typedConfirmation = screen.getByLabelText("Confirmation");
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
