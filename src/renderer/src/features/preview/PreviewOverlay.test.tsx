/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { PreviewResult } from "../../../../shared/types.js";
import { setPreview, setPreviewTarget } from "../../state/objectDetailsStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { setPreviewRequest } from "../../state/requestLifecycleStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import { PreviewOverlay } from "./PreviewOverlay.js";

function previewResult(patch: Partial<PreviewResult> = {}): PreviewResult {
	return {
		bytesFetched: 12,
		kind: "text",
		text: "ok",
		title: "manifest.json",
		...patch,
	};
}

describe("PreviewOverlay", () => {
	it("renders nothing without preview state", () => {
		render(<PreviewOverlay />);

		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});

	it("downloads the previewed object from the location it was previewed in", async () => {
		const snapshot = makeSnapshot(makeState());
		snapshot.config.defaultDownloadDirectory = "/downloads";
		const api = installMockApi(structuredClone(snapshot));
		setRendererSnapshot(snapshot);
		setPreview(previewResult({ kind: "unsupported", text: undefined, title: "archive.bin" }));
		setPreviewTarget({
			key: "archive.bin",
			source: { tabId, connectionId, bucket: "example-backups", prefix: "" },
		});

		render(<PreviewOverlay />);

		expect(screen.getByRole("dialog", { name: "archive.bin" })).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "archive.bin" })).toBeInTheDocument();

		fireEvent.click(screen.getByRole("button", { name: "Download object" }));

		await waitFor(() =>
			expect(api.startDownload).toHaveBeenCalledWith(
				expect.objectContaining({
					connectionId,
					bucket: "example-backups",
					keys: ["archive.bin"],
					prefixes: [],
				}),
			),
		);
	});

	it("shows a pending preview request with its cancel action", () => {
		setPreviewRequest({ canceling: false, key: "logs/app.log", requestId: "preview-1" });

		render(<PreviewOverlay />);

		expect(screen.getByRole("dialog", { name: "logs/app.log" })).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "logs/app.log" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Cancel preview" })).toBeEnabled();
	});
});
