/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { HeadObjectDetails } from "../../../../../shared/types.js";
import {
	connectionId,
	installAppTestHooks,
	chooseInspectorAction,
	renderWithMockApi,
	selectManifest,
} from "../../../test/appTestHarness.js";

async function openMetadataValidationDialog(options: { api?: Partial<BuckyApi> } = {}) {
	const { api } = await renderWithMockApi({ api: options.api });
	const user = userEvent.setup();
	await selectManifest(user);

	await chooseInspectorAction(user, "Rewrite metadata");

	return { api, user };
}

async function expectMetadataRewriteBlocked(options: {
	api: BuckyApi;
	user: UserEvent;
	warning: RegExp | string;
}): Promise<void> {
	expect(await screen.findByText(options.warning)).toBeInTheDocument();
	expect(screen.getByRole("button", { name: "Rewrite metadata" })).toBeDisabled();

	await options.user.click(screen.getByRole("button", { name: "Rewrite metadata" }));

	expect(options.api.startMetadataRewrite).not.toHaveBeenCalled();
}

function metadataObjectDetails(patch: Partial<HeadObjectDetails> = {}): HeadObjectDetails {
	return {
		bucket: "example-backups",
		key: "manifest.json",
		escapedKey: "manifest.json",
		s3Uri: "s3://example-backups/manifest.json",
		size: 3481,
		lastModified: "2026-06-05T03:15:00.000Z",
		etag: "3fb17d47-1",
		storageClass: "Standard",
		contentType: "application/json",
		contentDisposition: "",
		contentEncoding: "",
		cacheControl: "",
		metadata: { owner: "ops" },
		detectedRegion: "us-east-1",
		...patch,
	};
}

describe("metadata dialog validation flow", () => {
	installAppTestHooks();

	it.each([
		{
			case: "empty",
			value: "=ops",
			message: "User metadata keys cannot be empty.",
		},
		{
			case: "duplicate",
			value: "x-amz-meta-owner=ops\nOwner=platform",
			message: "User metadata keys are case-insensitive and must be unique.",
		},
	])("blocks metadata rewrites with $case user metadata keys before submit", async ({ value, message }) => {
		const { api, user } = await openMetadataValidationDialog();
		const userMetadata = await screen.findByLabelText("User metadata");
		fireEvent.change(userMetadata, { target: { value } });
		fireEvent.change(screen.getByLabelText("Content type"), {
			target: { value: "application/vnd.bucky+json" },
		});

		expect(screen.queryByText("No metadata changes were provided.")).not.toBeInTheDocument();
		await expectMetadataRewriteBlocked({ api, user, warning: message });
		const error = screen.getByText(message);
		expect(error).toHaveAttribute("id", "metadata-rewrite-user-metadata-error");
		expect(userMetadata).toHaveAttribute("aria-invalid", "true");
		expect(userMetadata).toHaveAttribute("aria-describedby", error.id);
		expect(screen.getAllByText(message)).toHaveLength(1);

		fireEvent.change(userMetadata, { target: { value: "owner=ops" } });
		expect(userMetadata).toHaveAttribute("aria-invalid", "false");
		expect(userMetadata).not.toHaveAttribute("aria-describedby");
		expect(screen.queryByText(message)).not.toBeInTheDocument();
	});

	it("blocks metadata rewrite for archive objects that require restore first", async () => {
		const { api, user } = await openMetadataValidationDialog({
			api: {
				headObject: vi.fn(async () =>
					metadataObjectDetails({
						storageClass: "DEEP_ARCHIVE",
						metadata: { owner: "ops" },
					}),
				),
			},
		});

		fireEvent.change(screen.getByLabelText("Content type"), {
			target: { value: "application/vnd.bucky+json" },
		});

		expect(screen.queryByText("No metadata changes were provided.")).not.toBeInTheDocument();
		await expectMetadataRewriteBlocked({
			api,
			user,
			warning: /restored first/u,
		});
	});

	it("allows metadata rewrites that clear existing metadata fields", async () => {
		const { api, user } = await openMetadataValidationDialog();
		expect(screen.queryByText("No metadata changes were provided.")).not.toBeInTheDocument();
		expect(await screen.findByRole("button", { name: "Rewrite metadata" })).toBeDisabled();

		fireEvent.change(screen.getByLabelText("Content type"), { target: { value: "" } });
		fireEvent.change(screen.getByLabelText("User metadata"), { target: { value: "" } });

		expect(screen.queryByText("No metadata changes were provided.")).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Rewrite metadata" })).toBeEnabled();
		await user.click(screen.getByRole("button", { name: "Rewrite metadata" }));

		await waitFor(() =>
			expect(api.startMetadataRewrite).toHaveBeenCalledWith({
				connectionId,
				bucket: "example-backups",
				key: "manifest.json",
				storageClass: "Standard",
				contentType: undefined,
				contentDisposition: undefined,
				contentEncoding: undefined,
				cacheControl: undefined,
				userMetadata: {},
			}),
		);
		expect(api.startMetadataRewrite).toHaveBeenCalledOnce();
	});
});
