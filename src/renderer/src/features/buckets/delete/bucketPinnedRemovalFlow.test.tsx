/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState } from "../../../../../shared/types.js";
import {
	connectionId,
	installAppTestHooks,
	makeSnapshot,
	makeState,
	renderWithMockApi,
} from "../../../test/appTestHarness.js";

const missingPinnedBucketName = "missing-archive";

function connectionWithMissingPinnedBucket(state: AppState = makeState()) {
	const connection = makeSnapshot(state).config.connections[0]!;
	return {
		...connection,
		pinnedBuckets: ["example-backups", missingPinnedBucketName],
	};
}

function missingPinnedBucketList() {
	return [
		{ name: "example-backups", status: "verified" as const, manuallyPinned: false },
		{
			name: missingPinnedBucketName,
			status: "error" as const,
			manuallyPinned: true,
			error: {
				category: "not-found" as const,
				title: "Bucket not found",
				message: "Bucket missing-archive was not found.",
				hint: "Remove the pin or check the bucket name.",
			},
		},
	];
}

async function openPinnedRemovalDialog(user: UserEvent): Promise<HTMLElement> {
	fireEvent.contextMenu(await screen.findByLabelText(`Open bucket ${missingPinnedBucketName}`), {
		clientX: 96,
		clientY: 220,
	});

	const menu = await screen.findByRole("menu", {
		name: `Bucket actions for ${missingPinnedBucketName}`,
	});
	const removePin = within(menu).getByRole("menuitem", { name: "Remove Pinned Bucket" });
	await user.click(removePin);

	return screen.findByRole("alertdialog", { name: "Remove Pinned Bucket" });
}

async function typePinnedRemovalConfirmation(
	user: UserEvent,
	dialog: HTMLElement,
	bucketName = missingPinnedBucketName,
): Promise<void> {
	await user.type(within(dialog).getByLabelText("Confirmation"), bucketName);
}

async function confirmPinnedRemoval(user: UserEvent, dialog: HTMLElement): Promise<void> {
	await user.click(within(dialog).getByRole("button", { name: "Confirm remove pinned bucket" }));
}

describe("bucket pinned removal flow", () => {
	installAppTestHooks();

	it("removes a missing pinned bucket without calling provider delete", async () => {
		const { api } = await renderPinnedRemoval();
		const user = userEvent.setup();

		const dialog = await openPinnedRemovalDialog(user);
		expect(within(dialog).getByText(/remote bucket and its contents are unchanged/u)).toBeInTheDocument();
		await typePinnedRemovalConfirmation(user, dialog);
		await confirmPinnedRemoval(user, dialog);

		await expectPinRemovalPersisted(api);
		expect(api.deleteBucket).not.toHaveBeenCalled();
		expect(screen.queryByLabelText("Open bucket missing-archive")).not.toBeInTheDocument();
		expect(screen.getByText("Removed pinned bucket missing-archive.")).toBeInTheDocument();
	});
});

async function renderPinnedRemoval(): Promise<{ api: BuckyApi }> {
	return renderWithMockApi({
		config: {
			connections: [connectionWithMissingPinnedBucket()],
		},
		api: {
			listBuckets: vi.fn<BuckyApi["listBuckets"]>(async () => missingPinnedBucketList()),
		},
	});
}

async function expectPinRemovalPersisted(api: BuckyApi): Promise<void> {
	await waitFor(() =>
		expect(api.updateConnection).toHaveBeenCalledWith(
			expect.objectContaining({
				id: connectionId,
				pinnedBuckets: ["example-backups"],
			}),
		),
	);
}
