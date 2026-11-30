/* @vitest-environment happy-dom */
import { toast } from "sonner";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { PLAINTEXT_CONSENT_REQUIRED_ERROR } from "../../../../../shared/constants.js";
import type {
	ConnectionId,
	ConnectionMetadata,
	ImportCandidate,
	ObjectRow,
	RendererSnapshot,
} from "../../../../../shared/types.js";
import type { DialogState } from "../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../state/dialogStore.js";
import { type ObjectPageState, getObjectPage, setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererSnapshot, setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { requiresImportHttpWarning } from "../connectionHelpers.js";
import {
	connectionImportPlaintextWarningDialogState,
	connectionImportScanFailedDialogState,
	connectionImportScanStartedDialogState,
	connectionImportScanSucceededDialogState,
	connectionImportSubmitFailedDialogState,
	connectionImportSubmittingDialogState,
	connectionImportWarningDialogState,
	importCandidate,
	loadImportCandidates,
} from "./connectionImport.js";

type ImportCandidates = BuckyApi["importCandidates"];
type ImportConnection = BuckyApi["importConnection"];

const awsCandidate = candidate({
	id: "aws:prod",
	displayName: "AWS prod",
	endpoint: "https://s3.amazonaws.com",
});
const httpCandidate = candidate({
	id: "rclone:local",
	source: "rclone",
	displayName: "Local object store",
	endpoint: "http://127.0.0.1:9000",
});

function candidate(overrides: Partial<ImportCandidate> = {}): ImportCandidate {
	return {
		id: "aws:default",
		source: "aws",
		profileName: "default",
		displayName: "AWS default",
		endpoint: "https://s3.amazonaws.com",
		hasSecret: true,
		...overrides,
	};
}

function connection(overrides: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
	return {
		id: "connection-1" as ConnectionId,
		displayName: "AWS",
		provider: "aws-s3",
		endpoint: "https://s3.amazonaws.com",
		region: "us-east-1",
		addressing: "virtual",
		maskedAccessKeyId: "AKIA...TEST",
		skipTlsVerify: false,
		acceptedHttpWarning: true,
		acceptedTlsWarning: false,
		pinnedBuckets: [],
		bucketRegions: {},
		status: "unverified",
		secretStorage: "keyring",
		createdAt: "2026-06-22T00:00:00.000Z",
		updatedAt: "2026-06-22T00:00:00.000Z",
		...overrides,
	};
}

function rendererSnapshot(connections: ConnectionMetadata[], keyringAvailable = true): RendererSnapshot {
	const base = makeSnapshot(makeState());
	return {
		...base,
		config: { ...base.config, connections },
		state: { ...base.state, activeTabId: undefined, tabs: [] },
		capabilities: { ...base.capabilities, keyringAvailable },
	};
}

function readyPage(): ObjectPageState {
	return {
		rows: [],
		isTruncated: false,
		loading: false,
		status: "Ready.",
		fullyLoaded: true,
	};
}

function busyObjectPage(): ObjectPageState {
	const row = {
		id: "reports/",
		type: "prefix",
		key: "reports/",
		displayName: "reports/",
	} satisfies ObjectRow;

	return {
		...readyPage(),
		rows: [row],
		continuationToken: "next",
		isTruncated: true,
		loading: true,
		status: "Loading reports.",
		fullyLoaded: false,
	};
}

function connectionDialog(overrides: Partial<Extract<DialogState, { kind: "connection" }>> = {}): DialogState {
	return {
		kind: "connection",
		...overrides,
	};
}

function setup(
	options: {
		api?: Partial<BuckyApi>;
		dialog?: DialogState;
		keyringAvailable?: boolean;
		page?: ObjectPageState;
	} = {},
) {
	const initial = rendererSnapshot([connection()], options.keyringAvailable);
	const page = options.page ?? readyPage();
	setRendererSnapshot(initial);
	setDialog(options.dialog ?? { kind: "none" });
	setObjectPage(page);
	// The mock api edits the snapshot it is given, so it gets its own copy.
	const api = installMockApi(structuredClone(initial), {
		importCandidates: vi.fn<ImportCandidates>(async () => [awsCandidate]),
		...options.api,
	});
	return { api, initial, page };
}

function spyOnToastSuccess() {
	const spy = vi.spyOn(toast, "success");
	onTestFinished(() => spy.mockRestore());
	return spy;
}

describe("loading import candidates", () => {
	it("loads import candidates into the connection dialog", async () => {
		const { api, initial } = setup({
			api: {
				importCandidates: vi.fn<ImportCandidates>(async () => [awsCandidate, httpCandidate]),
			},
		});

		await loadImportCandidates();

		expect(api.importCandidates).toHaveBeenCalledTimes(1);
		expect(getRendererSnapshot()).toBe(initial);
		expect(getDialogState()).toEqual({
			kind: "connection",
			importCandidates: [awsCandidate, httpCandidate],
			importError: undefined,
			importHttpWarningCandidate: undefined,
			importLoading: false,
			importMode: true,
			importPlaintextCandidate: undefined,
		});
	});

	it("surfaces import discovery failures on the dialog and object page", async () => {
		const previousPage = busyObjectPage();
		const { initial } = setup({
			api: {
				importCandidates: vi.fn<ImportCandidates>(async () => {
					throw new Error("Import scan failed.");
				}),
			},
			dialog: { kind: "connection", importCandidates: [awsCandidate] },
			page: previousPage,
		});

		await loadImportCandidates();

		expect(getRendererSnapshot()).toBe(initial);
		expect(getDialogState()).toEqual({
			kind: "connection",
			importCandidates: undefined,
			importError: { kind: "scan", message: "Import scan failed." },
			importHttpWarningCandidate: undefined,
			importLoading: false,
			importMode: true,
			importPlaintextCandidate: undefined,
			importReturnToManual: true,
			importingCandidateId: undefined,
		});
		expect(getObjectPage()).toEqual({
			...previousPage,
			status: "Import discovery failed: Import scan failed.",
		});
	});
});

describe("importing a candidate", () => {
	it("opens an HTTP warning dialog before importing secret-bearing HTTP candidates", async () => {
		const { api, initial, page } = setup();

		await importCandidate(httpCandidate);

		expect(api.importConnection).not.toHaveBeenCalled();
		expect(getRendererSnapshot()).toBe(initial);
		expect(getObjectPage()).toBe(page);
		expect(getDialogState()).toEqual({
			kind: "connection",
			importHttpWarningCandidate: httpCandidate,
			importMode: true,
		});
	});

	it("imports accepted candidates, applies snapshots, and closes dialogs", async () => {
		const snapshot = rendererSnapshot([connection({ displayName: "Local object store" })]);
		const { api } = setup({
			api: {
				importConnection: vi.fn<ImportConnection>(async () => snapshot),
			},
			dialog: { kind: "connection", importHttpWarningCandidate: httpCandidate },
		});

		await importCandidate(httpCandidate, true);

		expect(api.importConnection).toHaveBeenCalledWith("rclone:local", true, false);
		expect(getRendererSnapshot()?.config).toBe(snapshot.config);
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("imports non-warning candidates without passing HTTP acceptance", async () => {
		const snapshot = rendererSnapshot([connection({ displayName: "AWS prod" })]);
		const { api } = setup({
			api: {
				importConnection: vi.fn<ImportConnection>(async () => snapshot),
			},
		});

		await importCandidate(awsCandidate);

		expect(api.importConnection).toHaveBeenCalledWith("aws:prod", false, false);
		expect(getRendererSnapshot()?.config).toBe(snapshot.config);
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("preflights plaintext consent before mutating when secure storage is unavailable", async () => {
		const { api } = setup({
			dialog: { kind: "connection", importCandidates: [awsCandidate], importMode: true },
			keyringAvailable: false,
		});

		await importCandidate(awsCandidate);

		expect(api.importConnection).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({
			kind: "connection",
			importCandidates: [awsCandidate],
			importError: undefined,
			importHttpWarningCandidate: undefined,
			importMode: true,
			importPlaintextCandidate: awsCandidate,
			importingCandidateId: undefined,
		});

		await importCandidate(awsCandidate, false, true);

		expect(api.importConnection).toHaveBeenCalledWith("aws:prod", false, true);
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("announces successful import provenance once", async () => {
		const toastSuccess = spyOnToastSuccess();
		setup();

		await importCandidate(awsCandidate);

		expect(toastSuccess).toHaveBeenCalledOnce();
		expect(toastSuccess).toHaveBeenCalledWith("Imported AWS prod", { description: "Source: AWS CLI." });
	});

	it("surfaces import submission failures without clearing active candidate lists", async () => {
		const previousPage = busyObjectPage();
		const toastSuccess = spyOnToastSuccess();
		const { api, initial } = setup({
			api: {
				importConnection: vi.fn<ImportConnection>(async () => {
					throw new Error("Import write failed.");
				}),
			},
			dialog: { kind: "connection", importCandidates: [awsCandidate] },
			page: previousPage,
		});

		await importCandidate(awsCandidate);

		expect(api.importConnection).toHaveBeenCalledWith("aws:prod", false, false);
		expect(getRendererSnapshot()).toBe(initial);
		expect(toastSuccess).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({
			kind: "connection",
			importCandidates: [awsCandidate],
			importError: { kind: "import", message: "Import write failed." },
			importHttpWarningCandidate: undefined,
			importMode: true,
			importPlaintextCandidate: undefined,
			importingCandidateId: undefined,
		});
		expect(getObjectPage()).toEqual({
			...previousPage,
			status: "Import failed: Import write failed.",
		});
	});

	it("surfaces accepted HTTP import failures without applying snapshots", async () => {
		const previousPage = busyObjectPage();
		const { api, initial } = setup({
			api: {
				importConnection: vi.fn<ImportConnection>(async () => {
					throw new Error("HTTP import failed.");
				}),
			},
			dialog: { kind: "connection", importHttpWarningCandidate: httpCandidate },
			page: previousPage,
		});

		await importCandidate(httpCandidate, true);

		expect(api.importConnection).toHaveBeenCalledWith("rclone:local", true, false);
		expect(getRendererSnapshot()).toBe(initial);
		expect(getDialogState()).toEqual({
			kind: "connection",
			importError: { kind: "import", message: "HTTP import failed." },
			importHttpWarningCandidate: httpCandidate,
			importMode: true,
			importPlaintextCandidate: undefined,
			importingCandidateId: undefined,
		});
		expect(getObjectPage()).toEqual({
			...previousPage,
			status: "Import failed: HTTP import failed.",
		});
	});

	it("keeps the candidate for an explicit plaintext-consent retry", async () => {
		const previousPage = busyObjectPage();
		const snapshot = rendererSnapshot([connection({ displayName: "Imported" })]);
		const { api } = setup({
			api: {
				importConnection: vi
					.fn<ImportConnection>()
					.mockRejectedValueOnce(new Error(PLAINTEXT_CONSENT_REQUIRED_ERROR))
					.mockResolvedValueOnce(snapshot),
			},
			dialog: { kind: "connection", importCandidates: [httpCandidate] },
			page: previousPage,
		});

		await importCandidate(httpCandidate, true);

		expect(getDialogState()).toEqual({
			kind: "connection",
			importCandidates: [httpCandidate],
			importError: undefined,
			importHttpWarningCandidate: undefined,
			importMode: true,
			importPlaintextCandidate: httpCandidate,
			importingCandidateId: undefined,
		});
		expect(getObjectPage()).toBe(previousPage);

		await importCandidate(httpCandidate, true, true);

		expect(api.importConnection).toHaveBeenLastCalledWith("rclone:local", true, true);
		expect(getRendererSnapshot()?.config).toBe(snapshot.config);
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("keeps the plaintext retry affordance after a same-candidate generic failure", async () => {
		const { api } = setup({
			api: {
				importConnection: vi.fn<ImportConnection>(async () => {
					throw new Error("Import write failed.");
				}),
			},
			dialog: {
				kind: "connection",
				importPlaintextCandidate: httpCandidate,
			},
		});

		await importCandidate(httpCandidate, true, true);

		expect(api.importConnection).toHaveBeenCalledWith("rclone:local", true, true);
		expect(getDialogState()).toEqual({
			kind: "connection",
			importError: { kind: "import", message: "Import write failed." },
			importHttpWarningCandidate: undefined,
			importMode: true,
			importPlaintextCandidate: httpCandidate,
			importingCandidateId: undefined,
		});
	});
});

describe("connection import discovery dialog state", () => {
	it("opens a loading import dialog from a closed dialog", () => {
		expect(connectionImportScanStartedDialogState({ kind: "none" })).toEqual({
			kind: "connection",
			importLoading: true,
			importMode: true,
		});
	});

	it.each([
		{
			name: "discovery success",
			actual: (): unknown => connectionImportScanSucceededDialogState({ kind: "none" }, [awsCandidate]),
		},
		{
			name: "discovery failure",
			actual: (): unknown => connectionImportScanFailedDialogState({ kind: "none" }, "failed"),
		},
	])("leaves a closed dialog closed on $name", ({ actual }) => {
		expect(actual()).toEqual({ kind: "none" });
	});
});

describe("connection import submit dialog state", () => {
	it.each([
		{
			name: "submission start",
			actual: (): unknown => connectionImportSubmittingDialogState({ kind: "none" }, "aws:prod"),
		},
		{
			name: "submission failure",
			actual: (): unknown => connectionImportSubmitFailedDialogState({ kind: "none" }, "Import failed."),
		},
	])("leaves a closed dialog closed on $name", ({ actual }) => {
		expect(actual()).toEqual({ kind: "none" });
	});

	it("marks the pending candidate and clears the previous error when submission starts", () => {
		expect(
			connectionImportSubmittingDialogState(
				connectionDialog({
					importCandidates: [awsCandidate],
					importError: { kind: "import", message: "Previous failure." },
				}),
				"aws:prod",
			),
		).toEqual({
			kind: "connection",
			importCandidates: [awsCandidate],
			importError: undefined,
			importHttpWarningCandidate: undefined,
			importMode: true,
			importPlaintextCandidate: undefined,
			importingCandidateId: "aws:prod",
		});
	});

	it("keeps same-candidate warnings pending and clears stale warnings for a different import", () => {
		expect(
			connectionImportSubmittingDialogState(
				connectionDialog({ importHttpWarningCandidate: httpCandidate }),
				httpCandidate.id,
			),
		).toEqual({
			kind: "connection",
			importError: undefined,
			importHttpWarningCandidate: httpCandidate,
			importMode: true,
			importPlaintextCandidate: undefined,
			importingCandidateId: httpCandidate.id,
		});

		expect(
			connectionImportSubmittingDialogState(
				connectionImportPlaintextWarningDialogState(
					connectionDialog({ importCandidates: [httpCandidate] }),
					httpCandidate,
				),
				httpCandidate.id,
			),
		).toEqual({
			kind: "connection",
			importCandidates: [httpCandidate],
			importError: undefined,
			importHttpWarningCandidate: undefined,
			importMode: true,
			importPlaintextCandidate: httpCandidate,
			importingCandidateId: httpCandidate.id,
		});

		expect(
			connectionImportSubmittingDialogState(
				connectionDialog({
					importHttpWarningCandidate: httpCandidate,
					importPlaintextCandidate: httpCandidate,
				}),
				awsCandidate.id,
			),
		).toEqual({
			kind: "connection",
			importError: undefined,
			importHttpWarningCandidate: undefined,
			importMode: true,
			importPlaintextCandidate: undefined,
			importingCandidateId: awsCandidate.id,
		});
	});
});

describe("connection import HTTP warnings", () => {
	it.each<{ name: string; candidate: ImportCandidate; expected: boolean }>([
		{
			name: "secret-bearing HTTP endpoints require a warning",
			candidate: httpCandidate,
			expected: true,
		},
		{
			name: "HTTP endpoints without a secret do not",
			candidate: candidate({ endpoint: "http://127.0.0.1:9000", hasSecret: false }),
			expected: false,
		},
		{
			name: "an explicit opt-out suppresses the warning",
			candidate: candidate({ endpoint: "http://127.0.0.1:9000", requiresHttpWarning: false }),
			expected: false,
		},
		{
			name: "candidates without an endpoint do not",
			candidate: candidate({ endpoint: undefined, hasSecret: true }),
			expected: false,
		},
		{
			name: "an explicit opt-in warns even for HTTPS endpoints",
			candidate: candidate({ endpoint: "https://s3.amazonaws.com", requiresHttpWarning: true }),
			expected: true,
		},
	])("$name", ({ candidate: importedCandidate, expected }) => {
		expect(requiresImportHttpWarning(importedCandidate)).toBe(expected);
	});

	it("keeps discovery loading while replacing the previous error with the warning", () => {
		expect(
			connectionImportWarningDialogState(
				connectionDialog({
					importCandidates: [awsCandidate],
					importError: { kind: "import", message: "Import failed." },
					importLoading: true,
				}),
				httpCandidate,
			),
		).toEqual({
			kind: "connection",
			importCandidates: [awsCandidate],
			importError: undefined,
			importHttpWarningCandidate: httpCandidate,
			importLoading: true,
			importMode: true,
			importPlaintextCandidate: undefined,
		});
	});
});
