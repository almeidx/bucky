import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import type { RendererSnapshot } from "../../../../../shared/types.js";
import { makeSnapshot, makeState, renderWithMockApi } from "../../../test/appTestHarness.js";

type SnapshotCallback = (snapshot: RendererSnapshot) => void;
type SnapshotChanged = (callback: SnapshotCallback) => () => void;

export async function renderFocusedObjectList(options: { clearPreview?: boolean } = {}) {
  const { api } = await renderWithMockApi();
  const user = userEvent.setup();
  await screen.findByText("manifest.json");
  vi.mocked(api.updateTab).mockClear();
  vi.mocked(api.headObject).mockClear();
  if (options.clearPreview) {
    vi.mocked(api.preview).mockClear();
  }
  const objectList = screen.getByLabelText("Object list");
  objectList.focus();
  return { api, objectList, user };
}

export async function renderSnapshotBackedObjectList() {
  let pushSnapshot: SnapshotCallback | undefined;
  const { api } = await renderWithMockApi({
    api: {
      onSnapshotChanged: vi.fn<SnapshotChanged>((callback) => {
        pushSnapshot = callback;
        return () => undefined;
      }),
    },
  });
  const user = userEvent.setup();

  await screen.findByText("manifest.json");
  vi.mocked(api.updateTab).mockClear();
  await waitFor(() => expect(pushSnapshot).toBeDefined());
  const objectList = screen.getByLabelText("Object list");

  function pushRestoredSelection(selectedKeys: string[], selectedRowIds: string[]): void {
    act(() => {
      pushSnapshot?.(
        makeSnapshot(
          makeState({
            loaded: true,
            selectedKeys,
            selectedRowIds,
          }),
        ),
      );
    });
  }

  async function expectRowSelected(name: string): Promise<void> {
    await waitFor(() =>
      expect(objectListRow(objectList, name)).toHaveAttribute("aria-selected", "true"),
    );
  }

  return {
    api,
    expectRowSelected,
    objectList,
    pushRestoredSelection,
    user,
  };
}

export function objectListRow(objectList: HTMLElement, name: string): HTMLTableRowElement {
  const row = within(objectList).getByRole("rowheader", { name }).closest("tr");
  expect(row).toBeInstanceOf(HTMLTableRowElement);
  return row as HTMLTableRowElement;
}

export function objectListCell(row: HTMLTableRowElement, columnIndex = 1): HTMLTableCellElement {
  const cell = row.querySelector<HTMLTableCellElement>(`[aria-colindex="${columnIndex}"]`);
  expect(cell).toBeInstanceOf(HTMLTableCellElement);
  return cell as HTMLTableCellElement;
}
