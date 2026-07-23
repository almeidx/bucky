/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../../preload/api.js";
import { makeObjectRow, objectDetailsToInspector } from "../../../../../../shared/model.js";
import type { RendererSnapshot } from "../../../../../../shared/types.js";
import {
  connectionId,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  renderWithMockApi,
} from "../../../../test/appTestHarness.js";

type HeadObject = BuckyApi["headObject"];
type ListPrefix = BuckyApi["listPrefix"];
type OnSnapshotChanged = BuckyApi["onSnapshotChanged"];

describe("optimistic delete prefix inspector cleanup flow", () => {
  installAppTestHooks();

  it("clears descendant inspector details after optimistic prefix delete cleanup", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState({ loaded: true });
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        headObject: vi.fn<HeadObject>(async (_connection, bucket, key) =>
          objectDetailsToInspector({
            bucket,
            key,
            size: 128,
            contentType: "application/json",
          }),
        ),
        listPrefix: vi.fn<ListPrefix>(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({ key: "configs/", prefix: "", type: "prefix" }),
            makeObjectRow({
              key: "configs/app.json",
              prefix: "",
              type: "object",
              size: 128,
              contentType: "application/json",
            }),
            makeObjectRow({ key: "README.md", prefix: "", type: "object", size: 1200 }),
          ],
          isTruncated: false,
          loadedCount: 3,
          statusMessage: "End of prefix.",
        })),
        onSnapshotChanged: vi.fn<OnSnapshotChanged>((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });

    await user.click(within(objectList).getByRole("rowheader", { name: "app.json" }));
    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    await user.click(inspectorView.getByRole("button", { name: "Object address" }));
    expect(
      await inspectorView.findByText("s3://example-backups/configs/app.json"),
    ).toBeInTheDocument();
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    vi.mocked(api.updateTab).mockClear();
    act(() => {
      pushSnapshot?.(
        makeSnapshot({
          ...initialState,
          tabs: [
            {
              ...initialState.tabs[0]!,
              loaded: true,
              selectedKeys: ["configs/"],
              selectedRowIds: ["prefix:configs/"],
            },
          ],
        }),
      );
    });
    await waitFor(() =>
      expect(
        within(objectList).getByRole("rowheader", { name: "configs" }).closest("tr"),
      ).toHaveAttribute("aria-selected", "true"),
    );

    await user.click(screen.getByLabelText("Delete"));
    await user.type(await screen.findByLabelText("Typed delete confirmation"), "configs/");
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: [],
        prefixes: ["configs/"],
      }),
    );
    await waitFor(() =>
      expect(within(objectList).queryByRole("rowheader", { name: "configs" })).toBeNull(),
    );
    expect(within(objectList).queryByRole("rowheader", { name: "app.json" })).toBeNull();
    expect(
      inspectorView.queryByText("s3://example-backups/configs/app.json"),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
  });
});
