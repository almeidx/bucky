/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ConnectionId, HeadObjectDetails, ObjectRow } from "../../../../../shared/types.js";
import { resetObjectDetails, setInspector } from "../../../state/objectDetailsStore.js";
import { resetRequestLifecycle, setObjectDetailsRequest } from "../../../state/requestLifecycleStore.js";
import { connectionId as fixtureConnectionId } from "../../../test/appTestFixtures.js";
import { InspectorPanel } from "./InspectorPanel.js";
import { objectDetails, seedSelection, selectedRow as seededRow } from "./inspectorTestHelpers.js";

const connectionId = "connection-inspector" as ConnectionId;
const bucket = "logs";
const selectedRow: ObjectRow = {
	id: "object:logs/app.log",
	type: "object",
	key: "logs/app.log",
	displayName: "app.log",
};
const details: HeadObjectDetails = {
	bucket,
	key: selectedRow.key,
	escapedKey: selectedRow.key,
	s3Uri: `s3://${bucket}/${selectedRow.key}`,
	metadata: {},
};

afterEach(() => {
	cleanup();
	resetObjectDetails();
	resetRequestLifecycle();
});

describe("InspectorPanel", () => {
	it("keeps the inspector landmark and composes its empty state inside a scroll area", () => {
		render(<InspectorPanel inspectorOpen selectedRows={[]} />);

		const inspector = screen.getByRole("complementary");
		expect(inspector).toHaveClass("inspector");
		expect(inspector.querySelector('[data-slot="scroll-area"]')).toBeInTheDocument();

		const emptyState = within(inspector).getByText("Select an object").closest('[data-slot="empty"]');
		expect(emptyState).toBeInTheDocument();
		expect(within(inspector).queryByText("Object details will appear here.")).not.toBeInTheDocument();
	});

	it("renders the object details it reads from the object details store", () => {
		setInspector(details);

		render(<InspectorPanel bucket={bucket} inspectorOpen selectedRows={[selectedRow]} />);

		expect(screen.getByRole("heading", { name: selectedRow.displayName })).toBeInTheDocument();
	});

	it("renders the detail failure it reads from the request lifecycle store", () => {
		setObjectDetailsRequest({
			bucket,
			connectionId,
			key: selectedRow.key,
			requestId: 1,
			status: "error",
			message: "Head request failed.",
		});

		render(<InspectorPanel bucket={bucket} connectionId={connectionId} inspectorOpen selectedRows={[selectedRow]} />);

		expect(screen.getByText("Head request failed.")).toBeInTheDocument();
	});

	it("retries loading the details that failed", () => {
		const api = seedSelection();
		setObjectDetailsRequest({
			bucket: objectDetails.bucket,
			connectionId: fixtureConnectionId,
			key: objectDetails.key,
			requestId: 1,
			status: "error",
			message: "Head request failed.",
		});
		render(
			<InspectorPanel
				bucket={objectDetails.bucket}
				connectionId={fixtureConnectionId}
				inspectorOpen
				selectedRows={[seededRow]}
			/>,
		);

		fireEvent.click(screen.getByRole("button", { name: `Retry loading details for ${objectDetails.key}` }));

		expect(api.headObject).toHaveBeenCalledWith(fixtureConnectionId, objectDetails.bucket, objectDetails.key, false);
	});
});
