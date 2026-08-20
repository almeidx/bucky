/* oxlint-disable vitest/require-mock-type-parameters */
import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { vi } from "vitest";
import type { BuckyApi } from "../../../../../../preload/api.js";
import { makeObjectRow } from "../../../../../../shared/modelObjectRows.js";
import type { ObjectRow } from "../../../../../../shared/types.js";
import { renderWithMockApi } from "../../../../test/appTestHarness.js";

export const renameFileDialogName = "Rename File";

type SourceObjectRowOverrides = Partial<Parameters<typeof makeObjectRow>[0]>;

export function sourceObjectRow(overrides: SourceObjectRowOverrides = {}): ObjectRow {
  return makeObjectRow({
    key: "api/meta.json",
    prefix: "api/",
    type: "object",
    size: 42,
    contentType: "application/json",
    ...overrides,
  });
}

export function destinationObjectRow(): ObjectRow {
  return makeObjectRow({
    key: "api/schema.json",
    prefix: "api/",
    type: "object",
    size: 84,
    contentType: "application/json",
  });
}

export async function renderSingleFileRenameRows(
  rows: ObjectRow[],
  apiOverrides: Partial<BuckyApi> = {},
  prefix = "api/",
): Promise<{ api: BuckyApi }> {
  return renderWithMockApi({
    state: { prefix },
    api: {
      listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
        bucket: request.bucket,
        prefix: request.prefix,
        rows,
        isTruncated: false,
        loadedCount: rows.length,
        statusMessage: "End of prefix.",
      })),
      ...apiOverrides,
    },
  });
}

export async function findObjectList(): Promise<HTMLElement> {
  return screen.findByRole("grid", { name: "Object list" });
}

export async function selectSourceRow(
  user: UserEvent,
  objectList: HTMLElement,
  rowName = "meta.json",
): Promise<void> {
  await user.click(within(objectList).getByRole("rowheader", { name: rowName }));
}

export function clearRenameMocks(api: BuckyApi): void {
  vi.mocked(api.startRename).mockClear();
  vi.mocked(api.updateTab).mockClear();
}

export async function openRenameFileDialogWithF2(user: UserEvent): Promise<HTMLElement> {
  await user.keyboard("{F2}");
  return screen.findByRole("dialog", { name: renameFileDialogName });
}

export async function typeRenameTarget(
  user: UserEvent,
  dialog: HTMLElement,
  targetName: string,
): Promise<void> {
  const nameInput = within(dialog).getByLabelText("New name");
  await user.clear(nameInput);
  await user.type(nameInput, targetName);
}

export async function submitRenameFile(user: UserEvent, dialog: HTMLElement): Promise<void> {
  await user.click(within(dialog).getByLabelText("Rename file"));
}
