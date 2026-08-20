/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { makeObjectRow } from "../../../../../shared/modelObjectRows.js";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

type User = ReturnType<typeof userEvent.setup>;

describe("object selection transfer flow", () => {
  installAppTestHooks();

  it("starts copy-to-prefix plans from the row context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    const objectList = screen.getByLabelText("Object list");

    const menu = await openRowContextMenu(within(objectList).getByText("manifest.json"), 140, 150);
    await expectSelectedKeys(api, ["manifest.json"]);
    await user.click(within(menu).getByRole("menuitem", { name: "Copy to Prefix" }));

    expect(await screen.findByRole("heading", { name: "Copy" })).toBeInTheDocument();
    expect(screen.getByText(/S3 copy leaves originals in place/u)).toBeInTheDocument();
    await typeDestinationPrefix(user, "archive/");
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

  it.each([
    {
      operation: "copy",
      menuItem: "Copy to Prefix",
      startLabel: "Start copy",
      recursiveNotice: /Recursive prefix copies enumerate objects as the operation runs/u,
      openDialog: async () => {
        expect(await screen.findByRole("heading", { name: "Copy" })).toBeInTheDocument();
        expect(screen.getByText(/S3 copy leaves originals in place/u)).toBeInTheDocument();
      },
      configureDialog: async () => undefined,
      rejectWrongConfirmation: async () => undefined,
      submit: async (user: User) => user.click(screen.getByLabelText("Start copy")),
      expectedPlan: {
        operation: "copy",
        sourceBucket: "example-backups",
        destinationBucket: "example-backups",
        sourcePrefix: "configs/",
        destinationPrefix: "archive/",
        items: [],
        prefixItems: [{ sourcePrefix: "configs/", destinationPrefix: "archive/" }],
      },
    },
    {
      operation: "rename",
      menuItem: "Rename or Move",
      startLabel: "Start rename or move",
      recursiveNotice: /Recursive prefix moves enumerate objects as the operation runs/u,
      openDialog: async () => {
        const dialog = await screen.findByRole("dialog", { name: "Rename / Move" });
        expect(dialog).toHaveAccessibleDescription(
          "Move the selected objects and review conflict handling before starting.",
        );
        expect(
          screen.getByText(
            "Move the selected objects and review conflict handling before starting.",
          ),
        ).toHaveClass("sr-only");
        expect(screen.getByText(/not atomic/u)).toBeInTheDocument();
        expect(screen.getByText(/partial failure may leave data in both/u)).toBeInTheDocument();
      },
      configureDialog: async (user: User) => {
        await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");
        expect(
          screen.getByText(/Overwrite policy may replace existing destination objects/u),
        ).toBeInTheDocument();
        expect(screen.getByText("prefix archive/")).toBeInTheDocument();
      },
      rejectWrongConfirmation: async (user: User, api: BuckyApi) => {
        await user.type(screen.getByLabelText("Typed rename confirmation"), "wrong/");
        expect(screen.getByLabelText("Start rename or move")).toBeDisabled();
        await user.keyboard("{Enter}");
        expect(api.startRename).not.toHaveBeenCalled();
        await user.clear(screen.getByLabelText("Typed rename confirmation"));
      },
      submit: async (user: User) => user.keyboard("{Enter}"),
      expectedPlan: {
        sourceBucket: "example-backups",
        destinationBucket: "example-backups",
        sourcePrefix: "configs/",
        destinationPrefix: "archive/",
        remoteConflictPolicy: "overwrite",
        items: [],
        prefixItems: [{ sourcePrefix: "configs/", destinationPrefix: "archive/" }],
      },
    },
  ])(
    "starts recursive prefix $operation plans from the row context menu",
    async ({
      menuItem,
      startLabel,
      recursiveNotice,
      openDialog,
      configureDialog,
      rejectWrongConfirmation,
      submit,
      expectedPlan,
    }) => {
      const { api } = await renderWithMockApi();
      const user = userEvent.setup();
      await screen.findByText("configs");
      vi.mocked(api.updateTab).mockClear();

      const menu = await openRowContextMenu(screen.getByText("configs"), 96, 128);
      await expectSelectedKeys(api, ["configs/"]);
      await user.click(within(menu).getByRole("menuitem", { name: menuItem }));

      await openDialog();
      await typeDestinationPrefix(user, "archive/");
      await configureDialog(user);
      expect(screen.getByText(recursiveNotice)).toBeInTheDocument();
      expect(screen.getByLabelText("Typed rename confirmation")).toHaveValue("");
      expect(screen.getByLabelText(startLabel)).toBeDisabled();
      await rejectWrongConfirmation(user, api);
      await user.type(screen.getByLabelText("Typed rename confirmation"), "configs/");
      expect(screen.getByLabelText(startLabel)).toBeEnabled();
      await submit(user);

      await waitFor(() =>
        expect(api.startRename).toHaveBeenCalledWith(
          connectionId,
          expect.objectContaining(expectedPlan),
        ),
      );
    },
  );

  it("moves selected folder-marker rows as object keys when an implied prefix shares the key", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({ key: "logs/", prefix: "", type: "prefix" }),
            makeObjectRow({ key: "logs/", prefix: "", type: "folder-marker", size: 0 }),
            makeObjectRow({ key: "report.txt", prefix: "", type: "object", size: 512 }),
          ],
          isTruncated: false,
          loadedCount: 3,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("report.txt");
    const objectList = screen.getByLabelText("Object list");
    const markerRow = within(objectList).getByText("Folder marker").closest("tr");
    expect(markerRow).toBeInstanceOf(HTMLElement);

    const menu = await openRowContextMenu(markerRow as HTMLElement, 140, 150);
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["logs/"],
          selectedRowIds: ["folder-marker:logs/"],
        }),
      ),
    );
    await user.click(within(menu).getByRole("menuitem", { name: "Rename or Move" }));

    expect(await screen.findByRole("heading", { name: "Rename / Move" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Typed rename confirmation")).not.toBeInTheDocument();
    await typeDestinationPrefix(user, "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");
    expect(screen.getByText("archive/logs/")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Start rename or move"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          destinationPrefix: "archive/",
          items: [
            expect.objectContaining({
              sourceKey: "logs/",
              destinationKey: "archive/logs/",
            }),
          ],
          prefixItems: [],
        }),
      ),
    );
  });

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

    await expectSelectedKeys(api, ["configs/"]);

    fireEvent.click(within(objectList).getByText("database"), { ctrlKey: true });

    await expectSelectedKeys(api, ["configs/", "database/"]);

    const menu = await openRowContextMenu(within(objectList).getByText("database"), 96, 128);
    await user.click(within(menu).getByRole("menuitem", { name: "Rename or Move" }));

    expect(await screen.findByRole("heading", { name: "Rename / Move" })).toBeInTheDocument();
    await typeDestinationPrefix(user, "archive/");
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

  it("starts downloads and opens download options from the row context menu", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    const objectList = screen.getByLabelText("Object list");
    const manifestRow = () => within(objectList).getByText("manifest.json");

    let menu = await openRowContextMenu(manifestRow(), 140, 150);
    await expectSelectedKeys(api, ["manifest.json"]);
    await user.click(within(menu).getByRole("menuitem", { name: "Download" }));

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
        conflictPolicy: "ask",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument(),
    );

    vi.mocked(api.localPathExists).mockClear();
    vi.mocked(api.startDownload).mockClear();

    menu = await openRowContextMenu(manifestRow(), 140, 150);
    await user.click(within(menu).getByRole("menuitem", { name: "Download Options" }));

    expect(await screen.findByLabelText("Download destination")).toHaveValue(
      "/tmp/default-downloads",
    );
    expect(screen.getByLabelText("Local conflict policy")).toHaveValue("rename");
    expect(api.localPathExists).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
  });
});

async function openRowContextMenu(
  row: HTMLElement,
  clientX: number,
  clientY: number,
): Promise<HTMLElement> {
  fireEvent.contextMenu(row, { clientX, clientY });
  return screen.findByRole("menu", { name: "Selection actions" });
}

async function expectSelectedKeys(api: BuckyApi, selectedKeys: string[]): Promise<void> {
  await waitFor(() =>
    expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ selectedKeys })),
  );
}

async function typeDestinationPrefix(user: User, prefix: string): Promise<void> {
  await user.clear(screen.getByLabelText("Destination prefix"));
  await user.type(screen.getByLabelText("Destination prefix"), prefix);
}
