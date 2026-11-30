/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { makeObjectRow } from "../../../../../shared/modelObjectRows.js";
import {
	chooseInspectorAction,
	emitNativeMenuCommand,
	installAppTestHooks,
	makeState,
	renderWithMockApi,
	selectManifest,
} from "../../../test/appTestHarness.js";
import { expectStartedDelete, selectTwoObjectRows } from "./objectDeleteFlowTestHelpers.js";

type ListPrefix = BuckyApi["listPrefix"];

describe("optimistic delete flow", () => {
	installAppTestHooks();

	it("removes queued multi-object deletes from the loaded rows immediately", async () => {
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();
		const objectList = await selectTwoObjectRows(user);

		await user.click(screen.getByLabelText("Delete"));
		expect(await screen.findByText("Review the captured delete request.")).toBeInTheDocument();
		await user.click(screen.getByLabelText("Confirm delete"));

		await expectStartedDelete(api, ["manifest.json", "README.md"], []);
		await waitFor(() =>
			expect(within(objectList).queryByRole("rowheader", { name: "manifest.json" })).not.toBeInTheDocument(),
		);
		expect(within(objectList).queryByRole("rowheader", { name: "README.md" })).toBeNull();
		expect(within(objectList).getByRole("rowheader", { name: "configs" })).toBeInTheDocument();
		expect(screen.queryByRole("heading", { name: "2 selected" })).not.toBeInTheDocument();
		expect(screen.queryByText("s3://example-backups/manifest.json")).not.toBeInTheDocument();
		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					selectedKeys: [],
					selectedRowIds: [],
				}),
			),
		);
	});

	it("does not report optimistic delete row removal when refresh already removed the row", async () => {
		const refreshedRows = [makeObjectRow({ key: "README.md", prefix: "", type: "object", size: 1200 })];
		const refreshedPage = {
			bucket: "example-backups",
			prefix: "",
			rows: refreshedRows,
			isTruncated: false,
			loadedCount: 1,
			statusMessage: "End of prefix.",
		};
		const refresh = Promise.withResolvers<typeof refreshedPage>();
		const listPrefix = vi
			.fn<ListPrefix>()
			.mockResolvedValueOnce({
				bucket: "example-backups",
				prefix: "",
				rows: [makeObjectRow({ key: "manifest.json", prefix: "", type: "object", size: 3481 }), ...refreshedRows],
				isTruncated: false,
				loadedCount: 2,
				statusMessage: "End of prefix.",
			})
			.mockImplementationOnce(() => refresh.promise);
		const { api } = await renderWithMockApi({ api: { listPrefix } });
		const user = userEvent.setup();
		const objectList = await screen.findByRole("grid", { name: "Object list" });

		await selectManifest(user);
		await emitNativeMenuCommand(api, "refresh");
		await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
		await chooseInspectorAction(user, "Delete object");
		const dialog = await screen.findByRole("alertdialog", { name: "Delete" });

		await act(async () => {
			refresh.resolve(refreshedPage);
			await refresh.promise;
		});
		await waitFor(() =>
			expect(
				within(objectList).queryByRole("rowheader", { hidden: true, name: "manifest.json" }),
			).not.toBeInTheDocument(),
		);
		expect(within(objectList).getByRole("rowheader", { hidden: true, name: "README.md" })).toBeInTheDocument();
		expect(within(dialog).getByText("Review the captured delete request.")).toBeInTheDocument();
		vi.mocked(api.updateTab).mockClear();

		await user.click(within(dialog).getByLabelText("Confirm delete"));

		await expectStartedDelete(api, ["manifest.json"], []);
		expect(screen.queryByText(/Delete queued; removed/u)).not.toBeInTheDocument();
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(within(objectList).getByRole("rowheader", { name: "README.md" })).toBeInTheDocument();
	});

	it("deletes selected folder-marker rows as object keys when an implied prefix shares the key", async () => {
		const { api } = await renderWithMockApi({
			api: {
				listPrefix: vi.fn<ListPrefix>(async () => ({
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

		const prefixRow = within(objectList).getByText("Prefix").closest("tr");
		const markerRow = within(objectList).getByText("Folder marker").closest("tr");
		expect(prefixRow).toBeInstanceOf(HTMLElement);
		expect(markerRow).toBeInstanceOf(HTMLElement);

		fireEvent.click(markerRow as HTMLElement);

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					selectedKeys: ["logs/"],
					selectedRowIds: ["folder-marker:logs/"],
				}),
			),
		);
		expect(prefixRow).toHaveAttribute("aria-selected", "false");
		expect(markerRow).toHaveAttribute("aria-selected", "true");

		await user.click(screen.getByLabelText("Delete"));

		expect(await screen.findByText("Review the captured delete request.")).toBeInTheDocument();
		expect(screen.queryByLabelText("Confirmation")).not.toBeInTheDocument();
		await user.click(screen.getByLabelText("Confirm delete"));

		await expectStartedDelete(api, ["logs/"], []);
		await waitFor(() => expect(within(objectList).queryByText("Folder marker")).not.toBeInTheDocument());
		expect(within(objectList).getByText("Prefix")).toBeInTheDocument();
	});

	it("cleans restored legacy selected-key deletes without selected row ids", async () => {
		const { api } = await renderWithMockApi({
			appState: makeState({ loaded: true, selectedKeys: ["manifest.json", "README.md"] }),
		});
		const user = userEvent.setup();
		const objectList = await screen.findByRole("grid", { name: "Object list" });

		expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();
		vi.mocked(api.updateTab).mockClear();

		await user.click(screen.getByLabelText("Delete"));
		expect(await screen.findByText("Review the captured delete request.")).toBeInTheDocument();
		await user.click(screen.getByLabelText("Confirm delete"));

		await expectStartedDelete(api, ["manifest.json", "README.md"], []);
		expect(api.startDelete).toHaveBeenCalledOnce();
		await waitFor(() =>
			expect(within(objectList).queryByRole("rowheader", { name: "manifest.json" })).not.toBeInTheDocument(),
		);
		expect(within(objectList).queryByRole("rowheader", { name: "README.md" })).toBeNull();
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
