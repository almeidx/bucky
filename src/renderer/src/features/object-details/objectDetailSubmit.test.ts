/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { DEFAULT_PRESIGN_SECONDS, MAX_SIGV4_PRESIGN_SECONDS } from "../../../../shared/constants.js";
import type {
	BrowseTabState,
	ConnectionId,
	NormalizedError,
	OperationReport,
	PresignResult,
	TabId,
} from "../../../../shared/types.js";
import { resetAppSession } from "../../state/appSession.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState, MetadataDialogState } from "../../state/dialogState.js";
import { getDialogState, setDialog } from "../../state/dialogStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeOperationReport, makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import { confirmMetadata, confirmPresign, confirmTags } from "./objectDetailSubmit.js";

const tabId = "tab-1" as TabId;
const connectionId = "connection-1" as ConnectionId;
const source: DialogSource = {
	tabId,
	connectionId,
	bucket: "example-backups",
	prefix: "docs/",
};

function metadataDialog(patch: Partial<MetadataDialogState> = {}): MetadataDialogState {
	return {
		kind: "metadata",
		source,
		key: "docs/report.json",
		contentType: "",
		contentDisposition: "",
		contentEncoding: "",
		cacheControl: "",
		userMetadata: "",
		storageClass: "Standard",
		original: { userMetadata: {} },
		...patch,
	};
}

function tagDialog(
	patch: Partial<Extract<DialogState, { kind: "tags" }>> = {},
): Extract<DialogState, { kind: "tags" }> {
	return {
		kind: "tags",
		source,
		key: "docs/report.json",
		tags: "env=stage",
		original: { env: "prod" },
		...patch,
	};
}

function presignDialog(
	patch: Partial<Extract<DialogState, { kind: "presign" }>> = {},
): Extract<DialogState, { kind: "presign" }> {
	return {
		kind: "presign",
		source,
		key: "docs/report.json",
		expires: 900,
		filename: "report.json",
		...patch,
	};
}

function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: tabId,
		connectionId,
		bucket: source.bucket,
		prefix: source.prefix,
		filterText: "",
		selectedKeys: ["docs/report.json"],
		selectedRowIds: ["object:docs/report.json"],
		loaded: true,
		historyBack: [],
		historyForward: [],
		...overrides,
	};
}

function presignResult(): PresignResult {
	return {
		url: "https://signed.example.test/docs/report.json",
		expiresInSeconds: 120,
		warnings: [],
	};
}

const readyPage: ObjectPageState = {
	rows: [],
	isTruncated: false,
	loading: false,
	status: "Ready.",
	fullyLoaded: true,
};

const otherConnectionId = "other-connection" as ConnectionId;

/** Opens `dialog` over a tab showing the listing the dialog fixtures were opened from. */
function openDialog<Dialog extends DialogState>(dialog: Dialog, api: Partial<BuckyApi> = {}) {
	showTab();
	setObjectPage(readyPage);
	setDialog(dialog);
	return { api: installMockApi(undefined, api), dialog };
}

function showTab(overrides: Partial<BrowseTabState> = {}): void {
	setRendererSnapshot(makeSnapshot(makeState(activeTab(overrides))));
}

describe("confirmMetadata", () => {
	const staleStatus = "Metadata rewrite selection changed. Select the object again to rewrite metadata.";
	const changedDialog = () => metadataDialog({ contentType: "application/problem+json" });

	function failingStart(beforeFailure?: () => void): Partial<BuckyApi> {
		return {
			startMetadataRewrite: vi.fn<BuckyApi["startMetadataRewrite"]>(async () => {
				beforeFailure?.();
				throw new Error("Metadata queue unavailable.");
			}),
		};
	}

	function pendingStart() {
		const pending = Promise.withResolvers<OperationReport>();
		return {
			pending,
			api: { startMetadataRewrite: vi.fn<BuckyApi["startMetadataRewrite"]>(() => pending.promise) },
		};
	}

	it("ignores non-metadata dialogs", async () => {
		const { api, dialog } = openDialog({ kind: "none" });

		await confirmMetadata();

		expect(api.startMetadataRewrite).not.toHaveBeenCalled();
		expect(getDialogState()).toBe(dialog);
		expect(getObjectPage()).toBe(readyPage);
	});

	it("closes stale metadata dialogs before starting rewrites", async () => {
		const { api } = openDialog(changedDialog());
		showTab({ prefix: "archive/" });

		await confirmMetadata();

		expect(api.startMetadataRewrite).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(staleStatus);
	});

	it.each([
		{
			name: "no changes",
			blocked: metadataDialog({
				contentType: "application/json",
				original: { contentType: "application/json", userMetadata: {} },
			}),
		},
		{
			name: "the same user metadata in another order",
			blocked: metadataDialog({
				contentType: " application/json ",
				userMetadata: "project=bucky\nOwner=ops",
				original: { contentType: "application/json", userMetadata: { Owner: "ops", project: "bucky" } },
			}),
		},
		{
			name: "duplicate user metadata keys",
			blocked: metadataDialog({ contentType: "application/problem+json", userMetadata: "Owner=ops\nowner=dev" }),
		},
		{
			name: "an empty user metadata key",
			blocked: metadataDialog({ userMetadata: "x-amz-meta-=" }),
		},
		{
			name: "a storage class that must be restored first",
			blocked: metadataDialog({ contentType: "application/problem+json", storageClass: "GLACIER" }),
		},
	])("blocks metadata rewrite submissions with $name", async ({ blocked }) => {
		const { api, dialog } = openDialog(blocked);

		await confirmMetadata();

		expect(api.startMetadataRewrite).not.toHaveBeenCalled();
		expect(getDialogState()).toBe(dialog);
		expect(getObjectPage()).toBe(readyPage);
	});

	it("starts metadata rewrites with normalized values and closes matching dialogs", async () => {
		const { api } = openDialog(
			metadataDialog({
				contentType: " application/problem+json ",
				contentDisposition: ' attachment; filename="report.json" ',
				contentEncoding: " gzip ",
				cacheControl: " max-age=3600 ",
				userMetadata: "x-amz-meta-owner=ops\nteam=platform",
			}),
		);

		await confirmMetadata();

		expect(api.startMetadataRewrite).toHaveBeenCalledOnce();
		expect(api.startMetadataRewrite).toHaveBeenCalledWith({
			connectionId,
			bucket: source.bucket,
			key: "docs/report.json",
			storageClass: "Standard",
			contentType: "application/problem+json",
			contentDisposition: 'attachment; filename="report.json"',
			contentEncoding: "gzip",
			cacheControl: "max-age=3600",
			userMetadata: { owner: "ops", team: "platform" },
		});
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("records active metadata rewrite start failures without closing dialogs", async () => {
		const { api, dialog } = openDialog(changedDialog(), failingStart());

		await confirmMetadata();

		expect(api.startMetadataRewrite).toHaveBeenCalledOnce();
		expect(getDialogState()).toEqual({
			...dialog,
			error: "Metadata rewrite start failed: Metadata queue unavailable.",
		});
		expect(getObjectPage().status).toBe("Metadata rewrite start failed: Metadata queue unavailable.");
	});

	it("closes stale metadata dialogs instead of surfacing rejected start failures", async () => {
		const { api } = openDialog(
			changedDialog(),
			failingStart(() => showTab({ connectionId: otherConnectionId })),
		);

		await confirmMetadata();

		expect(api.startMetadataRewrite).toHaveBeenCalledOnce();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(staleStatus);
	});

	it("leaves another metadata dialog open when the submitted rewrite completes", async () => {
		const { pending, api } = pendingStart();
		openDialog(changedDialog(), api);
		const other = metadataDialog({ key: "docs/other.json" });

		const submission = confirmMetadata();
		setDialog(other);
		pending.resolve(makeOperationReport("operation-1", "metadata-rewrite"));
		await submission;

		expect(getDialogState()).toBe(other);
	});

	it("leaves another metadata dialog open when the submitted rewrite turns stale", async () => {
		const { pending, api } = pendingStart();
		openDialog(changedDialog(), api);
		const other = metadataDialog({ key: "docs/other.json" });

		const submission = confirmMetadata();
		setDialog(other);
		showTab({ connectionId: otherConnectionId });
		pending.reject(new Error("Metadata queue unavailable."));
		await submission;

		expect(getDialogState()).toBe(other);
		expect(getObjectPage().status).toBe(staleStatus);
	});
});

describe("confirmTags", () => {
	const staleStatus = "Tag edit selection changed. Select the object again to edit tags.";

	function failingStart(beforeFailure?: () => void): Partial<BuckyApi> {
		return {
			startTagEdit: vi.fn<BuckyApi["startTagEdit"]>(async () => {
				beforeFailure?.();
				throw new Error("Tag queue unavailable.");
			}),
		};
	}

	function pendingStart() {
		const pending = Promise.withResolvers<OperationReport>();
		return { pending, api: { startTagEdit: vi.fn<BuckyApi["startTagEdit"]>(() => pending.promise) } };
	}

	it("ignores non-tag dialogs", async () => {
		const { api, dialog } = openDialog({ kind: "none" });

		await confirmTags();

		expect(api.startTagEdit).not.toHaveBeenCalled();
		expect(getDialogState()).toBe(dialog);
		expect(getObjectPage()).toBe(readyPage);
	});

	it("closes stale tag dialogs before starting edits", async () => {
		const { api } = openDialog(tagDialog());
		showTab({ prefix: "archive/" });

		await confirmTags();

		expect(api.startTagEdit).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(staleStatus);
	});

	it.each([
		{ name: "invalid", blocked: tagDialog({ tags: "Env=prod\nenv=dev" }) },
		{
			name: "semantically unchanged",
			blocked: tagDialog({
				tags: " team = platform \n env = prod ",
				original: { env: "prod", team: "platform" },
			}),
		},
	])("blocks $name tag submissions without closing dialogs", async ({ blocked }) => {
		const { api, dialog } = openDialog(blocked);

		await confirmTags();

		expect(api.startTagEdit).not.toHaveBeenCalled();
		expect(getDialogState()).toBe(dialog);
		expect(getObjectPage()).toBe(readyPage);
	});

	it("starts tag edits with parsed tags and closes matching dialogs", async () => {
		const { api } = openDialog(tagDialog({ tags: "env=stage\nempty" }));

		await confirmTags();

		expect(api.startTagEdit).toHaveBeenCalledOnce();
		expect(api.startTagEdit).toHaveBeenCalledWith({
			connectionId,
			bucket: source.bucket,
			key: "docs/report.json",
			tags: { env: "stage", empty: "" },
		});
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("submits cleared tag sets as an empty record", async () => {
		const { api } = openDialog(tagDialog({ tags: "" }));

		await confirmTags();

		expect(api.startTagEdit).toHaveBeenCalledOnce();
		expect(api.startTagEdit).toHaveBeenCalledWith({
			connectionId,
			bucket: source.bucket,
			key: "docs/report.json",
			tags: {},
		});
	});

	it("records active tag edit start failures without closing dialogs", async () => {
		const { api, dialog } = openDialog(tagDialog(), failingStart());

		await confirmTags();

		expect(api.startTagEdit).toHaveBeenCalledOnce();
		expect(getDialogState()).toEqual({
			...dialog,
			error: "Tag edit start failed: Tag queue unavailable.",
		});
		expect(getObjectPage().status).toBe("Tag edit start failed: Tag queue unavailable.");
	});

	it("closes stale tag dialogs instead of surfacing rejected start failures", async () => {
		const { api } = openDialog(
			tagDialog(),
			failingStart(() => showTab({ bucket: "archive-bucket" })),
		);

		await confirmTags();

		expect(api.startTagEdit).toHaveBeenCalledOnce();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(staleStatus);
	});

	it("leaves another tag dialog open when the submitted edit completes", async () => {
		const { pending, api } = pendingStart();
		openDialog(tagDialog(), api);
		const other = tagDialog({ tags: "env=prod" });

		const submission = confirmTags();
		setDialog(other);
		pending.resolve(makeOperationReport("operation-1", "tag-edit"));
		await submission;

		expect(getDialogState()).toBe(other);
	});

	it("leaves another tag dialog open when the submitted edit turns stale", async () => {
		const { pending, api } = pendingStart();
		openDialog(tagDialog(), api);
		const other = tagDialog({ tags: "env=prod" });

		const submission = confirmTags();
		setDialog(other);
		showTab({ bucket: "archive-bucket" });
		pending.reject(new Error("Tag queue unavailable."));
		await submission;

		expect(getDialogState()).toBe(other);
		expect(getObjectPage().status).toBe(staleStatus);
	});
});

describe("confirmPresign", () => {
	const staleStatus = "Presign selection changed. Select the object again to create a presigned URL.";

	const normalizedError: NormalizedError = {
		category: "session-expired",
		title: "Session expired",
		message: "The session token is expired.",
		hint: "Refresh credentials and try again.",
	};

	function presignApi(presign: BuckyApi["presign"]): Partial<BuckyApi> {
		return { presign: vi.fn<BuckyApi["presign"]>(presign) };
	}

	it("ignores non-presign dialogs", async () => {
		const { api, dialog } = openDialog({ kind: "none" });

		await confirmPresign();

		expect(api.presign).not.toHaveBeenCalled();
		expect(getDialogState()).toBe(dialog);
		expect(getObjectPage()).toBe(readyPage);
	});

	it("closes stale presign dialogs before generating URLs", async () => {
		const { api } = openDialog(presignDialog());
		showTab({ prefix: "archive/" });

		await confirmPresign();

		expect(api.presign).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(staleStatus);
	});

	it.each([
		{
			name: "applying late results",
			settle: async () => presignResult(),
		},
		{
			name: "surfacing rejected generation failures",
			settle: async (): Promise<PresignResult> => {
				throw new Error("Signer unavailable.");
			},
		},
	])("closes stale presign dialogs instead of $name", async ({ settle }) => {
		const { api } = openDialog(
			presignDialog(),
			presignApi(() => {
				showTab({ connectionId: otherConnectionId });
				return settle();
			}),
		);

		await confirmPresign();

		expect(api.presign).toHaveBeenCalledOnce();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(staleStatus);
	});

	it("generates URLs with bounded expiry, omits empty filenames, and keeps the dialog open", async () => {
		const result = presignResult();
		const { api, dialog } = openDialog(
			presignDialog({ expires: MAX_SIGV4_PRESIGN_SECONDS + 120, filename: "" }),
			presignApi(async () => result),
		);

		await confirmPresign();

		expect(api.presign).toHaveBeenCalledWith({
			connectionId,
			bucket: source.bucket,
			key: "docs/report.json",
			expiresInSeconds: MAX_SIGV4_PRESIGN_SECONDS,
			filename: undefined,
		});
		expect(getDialogState()).toEqual({
			...dialog,
			requestRevision: expect.any(Number),
			result,
		});
	});

	it.each([
		{ name: "malformed", expires: Number.NaN, expiresInSeconds: DEFAULT_PRESIGN_SECONDS },
		{ name: "non-positive", expires: 0, expiresInSeconds: 1 },
		{ name: "fractional", expires: 90.8, expiresInSeconds: 90 },
	])("normalizes $name presign expiry values before submission", async ({ expires, expiresInSeconds }) => {
		const { api } = openDialog(presignDialog({ expires }));

		await confirmPresign();

		expect(api.presign).toHaveBeenCalledWith(expect.objectContaining({ expiresInSeconds }));
	});

	it.each([
		{
			name: "normalized",
			failing: presignDialog({ expires: 0 }),
			error: normalizedError,
			status: "The session token is expired.",
		},
		{
			name: "error",
			failing: presignDialog(),
			error: new Error("Signer unavailable."),
			status: "Signer unavailable.",
		},
		{
			name: "non-error",
			failing: presignDialog(),
			error: "signer closed unexpectedly",
			status: "Presigned URL generation failed.",
		},
	])("keeps the entered expiry and surfaces $name presign failure copy", async ({ failing, error, status }) => {
		const { dialog } = openDialog(
			failing,
			presignApi(async () => {
				throw error;
			}),
		);

		await confirmPresign();

		expect(getDialogState()).toEqual({
			...dialog,
			error: status,
			requestRevision: expect.any(Number),
		});
		expect(getObjectPage().status).toBe(status);
	});

	it.each([
		{ name: "expiry", change: { expires: 901 } },
		{ name: "filename", change: { filename: "other.json" } },
		{ name: "object key", change: { key: "docs/other.json" } },
	])("does not apply a late result after the $name identity changes", async ({ change }) => {
		const pending = Promise.withResolvers<PresignResult>();
		openDialog(
			presignDialog({ result: presignResult() }),
			presignApi(() => pending.promise),
		);

		const submission = confirmPresign();
		expect(getDialogState()).toMatchObject({ result: undefined });
		const changedDialog = { ...getDialogState(), ...change } as DialogState;
		setDialog(changedDialog);
		pending.resolve(presignResult());
		await submission;

		expect(getDialogState()).toBe(changedDialog);
	});

	it("does not surface a late failure after the request identity changes", async () => {
		const pending = Promise.withResolvers<PresignResult>();
		openDialog(
			presignDialog(),
			presignApi(() => pending.promise),
		);

		const submission = confirmPresign();
		setDialog((current) => (current.kind === "presign" ? { ...current, filename: "other.json" } : current));
		pending.reject(new Error("Signer unavailable."));
		await submission;

		expect(getDialogState()).toMatchObject({ error: undefined });
		expect(getObjectPage().status).toBe("Ready.");
	});

	it("restarts request revisions with the app session", async () => {
		openDialog(presignDialog());
		await confirmPresign();
		await confirmPresign();
		expect(getDialogState()).toMatchObject({ requestRevision: 2 });

		resetAppSession();
		openDialog(presignDialog());
		await confirmPresign();

		expect(getDialogState()).toMatchObject({ requestRevision: 1 });
	});
});
