/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import { act, cleanup, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HeadObjectDetails } from "../../../shared/types.js";
import { makeSnapshot } from "../components/app/appRenderPropsStateTestFixtures.js";
import {
	browserConnection,
	browserObjectPage,
	browserTab,
	browserViewObjectRows,
} from "../components/browser/shell/browserViewModelStateTestHelpers.js";
import { resetObjectDetails, setInspector } from "../state/objectDetailsStore.js";
import { resetObjectPage, setObjectPage } from "../state/objectPageStore.js";
import { rendererSnapshotStore, resetRendererSnapshot, setRendererSnapshot } from "../state/rendererSnapshotStore.js";
import { useClipboardActions, type ClipboardActions } from "./useClipboardActions.js";

type ClipboardActionsOptions = Parameters<typeof useClipboardActions>[0];

describe("useClipboardActions", () => {
	beforeEach(() => {
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: { writeText: vi.fn(async () => undefined) },
		});
	});

	afterEach(() => {
		cleanup();
		resetObjectDetails();
		resetObjectPage();
		resetRendererSnapshot();
		vi.restoreAllMocks();
	});

	it("copies default selected rows from renderer and object-page stores", async () => {
		const rows = browserViewObjectRows();
		const selectedRow = rows.find((row) => row.id === "object:alpha.txt");
		if (!selectedRow) {
			throw new Error("Expected alpha row fixture.");
		}
		const connection = browserConnection();
		const tab = browserTab({ selectedRowIds: [selectedRow.id] });
		setRendererSnapshot(makeSnapshot(connection, tab));
		setObjectPage(browserObjectPage(rows));
		const actions = renderClipboardActions();

		await act(async () => {
			await actions.copySelection("uri");
		});

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith("s3://example-backups/alpha.txt");
	});

	it("copies an unsigned URL using the selected file and connection endpoint", async () => {
		const rows = browserViewObjectRows();
		const selectedRow = rows.find((row) => row.id === "object:alpha.txt")!;
		const connection = browserConnection();
		connection.endpoint = "https://objects.example.test";
		connection.addressing = "path";
		setRendererSnapshot(makeSnapshot(connection, browserTab({ selectedRowIds: [selectedRow.id] })));
		setObjectPage(browserObjectPage(rows));
		const actions = renderClipboardActions();
		await act(async () => {
			await actions.copySelection("public-url");
		});
		expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
			"https://objects.example.test/example-backups/alpha.txt",
		);
	});

	it("copies inspector identity fields from the object-details store", async () => {
		const details: HeadObjectDetails = {
			bucket: "example-backups",
			escapedKey: "docs/report.txt",
			key: "docs/report.txt",
			metadata: {},
			s3Uri: "s3://example-backups/docs/report.txt",
		};
		setRendererSnapshot(makeSnapshot(browserConnection(), browserTab()));
		setInspector(details);
		const actions = renderClipboardActions();

		await act(async () => {
			await actions.copyInspectorRawKey();
			await actions.copyInspectorS3Uri();
		});

		expect(navigator.clipboard.writeText).toHaveBeenNthCalledWith(1, "docs/report.txt");
		expect(navigator.clipboard.writeText).toHaveBeenNthCalledWith(2, "s3://example-backups/docs/report.txt");
	});

	it("copies inspector field values with their display label", async () => {
		setRendererSnapshot(makeSnapshot(browserConnection(), browserTab()));
		const actions = renderClipboardActions();

		await act(async () => {
			await actions.copyInspectorField("ETag", '"d41d8cd98f00b204e9800998ecf8427e"');
		});

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith('"d41d8cd98f00b204e9800998ecf8427e"');
	});

	it("uses explicit context-menu rows and source over store defaults", async () => {
		const rows = browserViewObjectRows();
		const row = rows[0];
		if (!row) {
			throw new Error("Expected object row fixture.");
		}
		const connection = browserConnection();
		const tab = browserTab({ selectedRowIds: [] });
		setRendererSnapshot(makeSnapshot(connection, tab));
		setObjectPage(browserObjectPage(rows));
		const actions = renderClipboardActions();

		await act(async () => {
			await actions.copySelection("uri", [row], {
				bucket: "logs",
				connectionId: connection.id,
				prefix: "",
				tabId: tab.id,
			});
		});

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith("s3://logs/beta.txt");
	});

	it("does not copy keys when URI context has no bucket", async () => {
		const rows = browserViewObjectRows();
		const selectedRow = rows[0]!;
		const connection = browserConnection();
		const tab = browserTab({ bucket: undefined, selectedRowIds: [selectedRow.id] });
		setRendererSnapshot(makeSnapshot(connection, tab));
		setObjectPage(browserObjectPage(rows));
		const actions = renderClipboardActions();

		await act(async () => {
			await actions.copySelection("uri");
		});

		expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
	});
});

function renderClipboardActions(options: ClipboardActionsOptions = clipboardActionsOptions()): ClipboardActions {
	let actions: ClipboardActions | undefined;
	render(
		<ClipboardActionsProbe
			onActions={(nextActions) => {
				actions = nextActions;
			}}
			options={options}
		/>,
	);
	if (!actions) {
		throw new Error("Clipboard actions were not rendered.");
	}
	return actions;
}

function ClipboardActionsProbe({
	onActions,
	options,
}: {
	onActions: (actions: ClipboardActions) => void;
	options: ClipboardActionsOptions;
}): ReactElement | null {
	onActions(useClipboardActions(options));
	return null;
}

function clipboardActionsOptions(): ClipboardActionsOptions {
	return {
		latestActiveTab: () => {
			const snapshot = rendererSnapshotStore.state.snapshot;
			return snapshot?.state.tabs.find((tab) => tab.id === snapshot.state.activeTabId);
		},
		setObjectPage,
	};
}
