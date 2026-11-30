/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import { getDialogState } from "../../state/dialogStore.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import { FirstRunWorkspace } from "./FirstRunWorkspace.js";

afterEach(() => {
	cleanup();
});

function renderFirstRun(capabilities: Partial<RendererSnapshot["capabilities"]> = {}): BuckyApi {
	const base = makeSnapshot(makeState());
	const snapshot = { ...base, capabilities: { ...base.capabilities, ...capabilities } };
	setRendererSnapshot(snapshot);
	const api = installMockApi(snapshot);
	render(<FirstRunWorkspace />);
	return api;
}

describe("FirstRunWorkspace", () => {
	it("focuses the primary action and dispatches both existing connection flows", async () => {
		const user = userEvent.setup();
		const api = renderFirstRun();

		const region = screen.getByRole("region", { name: "Connect your first storage account" });
		const create = screen.getByRole("button", { name: "Create connection" });
		const importConnections = screen.getByRole("button", { name: "Import connections" });
		expect(region).toHaveAccessibleDescription(
			"Create an S3-compatible connection, or import AWS CLI or rclone profiles.",
		);
		expect(create).toHaveFocus();

		await user.click(create);
		expect(getDialogState()).toEqual({ kind: "connection" });

		await user.click(importConnections);
		await vi.waitFor(() => expect(api.importCandidates).toHaveBeenCalledOnce());
	});

	it("keeps import guidance visible when profile discovery is unavailable", () => {
		renderFirstRun({ importAwsReadable: false, importRcloneReadable: false });

		expect(screen.getByRole("button", { name: "Import connections" })).toBeDisabled();
		expect(screen.getByRole("note")).toHaveTextContent(
			"Import becomes available when readable AWS CLI or rclone profiles are detected.",
		);
	});

	it("preserves actionable cleanup feedback without showing default browser status", () => {
		renderFirstRun();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();

		act(() => {
			setObjectPage((current) => ({
				...current,
				status: "Connection removal cleanup failed: State store unavailable.",
			}));
		});

		expect(screen.getByRole("alert")).toHaveTextContent("Connection removal cleanup failed: State store unavailable.");
	});
});
