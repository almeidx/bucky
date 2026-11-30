/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import {
	CONNECTION_CREATION_ROLLBACK_FAILED_ERROR,
	PLAINTEXT_CONSENT_REQUIRED_ERROR,
} from "../../../../../shared/constants.js";
import type {
	BrowseTabState,
	ConnectionId,
	ConnectionMetadata,
	NormalizedError,
	RendererSnapshot,
	TabId,
	ValidationResult,
} from "../../../../../shared/types.js";
import { appUiStore, setTestingConnectionId } from "../../../state/appUiStore.js";
import { bucketListStore } from "../../../state/bucketListStore.js";
import type { DialogState } from "../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../state/dialogStore.js";
import { type ObjectPageState, getObjectPage, setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererSnapshot, setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import {
	type ConnectionEditorValidationStartState,
	connectionEditorValidationStartState,
	connectionInputFromValues,
	connectionSaveRequest,
	connectionSecretFromValues,
	connectionTestFailureState,
	createConnectionInputFromValues,
	isPlaintextConsentRequiredError,
	openConnectionEditor,
	parsePinnedBuckets,
	refreshedConnectionForValidation,
	saveConnection,
	stringOrUndefined,
	testConnectionFromEditor,
	updateConnectionInputFromValues,
} from "./connectionEditor.js";
import type { ConnectionFormValues } from "./connectionFormState.js";

type CreateConnection = BuckyApi["createConnection"];
type UpdateConnection = BuckyApi["updateConnection"];
type TestConnection = BuckyApi["testConnection"];
type Snapshot = BuckyApi["snapshot"];
type ListBuckets = BuckyApi["listBuckets"];

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const validation: ValidationResult = {
	ok: true,
	checkedAt: "2026-06-22T00:00:00.000Z",
	message: "Connected.",
};
const checkedAt = "2026-06-21T12:30:00.000Z";

const tlsError: NormalizedError = {
	category: "tls",
	title: "TLS error",
	message: " Certificate rejected. ",
	hint: "Check the certificate.",
};

const blankError: NormalizedError = {
	category: "network",
	title: "Network error",
	message: " ",
	hint: "Check the endpoint.",
};

function connectionMetadata(overrides: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
	return {
		id: connectionId,
		displayName: "AWS",
		provider: "aws-s3",
		endpoint: "",
		region: "us-east-1",
		addressing: "virtual",
		maskedAccessKeyId: "AKIA...TEST",
		skipTlsVerify: false,
		acceptedHttpWarning: true,
		acceptedTlsWarning: false,
		pinnedBuckets: ["example-backups"],
		bucketRegions: {},
		status: "verified",
		secretStorage: "keyring",
		createdAt: "2026-06-22T00:00:00.000Z",
		updatedAt: "2026-06-22T00:00:00.000Z",
		...overrides,
	};
}

function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: tabId,
		connectionId,
		bucket: "example-backups",
		prefix: "",
		filterText: "",
		selectedKeys: [],
		selectedRowIds: [],
		loaded: true,
		historyBack: [],
		historyForward: [],
		...overrides,
	};
}

function rendererSnapshot(connections: ConnectionMetadata[], tab?: BrowseTabState): RendererSnapshot {
	const base = makeSnapshot(makeState());
	return {
		...base,
		config: { ...base.config, connections },
		state: { ...base.state, activeTabId: tab?.id, tabs: tab ? [tab] : [] },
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

function formValues(overrides: Partial<ConnectionFormValues> = {}): ConnectionFormValues {
	return {
		displayName: "Local MinIO",
		provider: "minio",
		endpoint: "https://minio.example.test",
		region: "us-east-1",
		addressing: "path",
		accessKeyId: "MINIO_ACCESS",
		secretAccessKey: "MINIO_SECRET",
		sessionToken: "session-token",
		sessionExpiresAt: "2026-06-22T12:00:00.000Z",
		customCaBundlePath: "/etc/ssl/minio-ca.pem",
		skipTlsVerify: false,
		acceptedHttpWarning: true,
		acceptedTlsWarning: true,
		acceptPlaintextStorage: false,
		pinnedBuckets: "backups, logs\nreports",
		...overrides,
	};
}

/** Seeds the stores and installs a mock api whose connection test passes with `validation`. */
function setup(options: { activeTab?: BrowseTabState; api?: Partial<BuckyApi>; dialog?: DialogState } = {}) {
	const initial = rendererSnapshot([connectionMetadata()], "activeTab" in options ? options.activeTab : activeTab());
	setRendererSnapshot(initial);
	setDialog(options.dialog ?? { kind: "none" });
	setObjectPage(readyPage());
	// The mock api edits the snapshot it is given, so it gets its own copy.
	const api = installMockApi(structuredClone(initial), {
		testConnection: vi.fn<TestConnection>(async () => validation),
		...options.api,
	});
	return { api, initial };
}

function visibleBucketNames(): string[] {
	return bucketListStore.state.buckets.map((bucket) => bucket.name);
}

describe("opening the connection editor", () => {
	it("opens connection editor dialogs", () => {
		const connection = connectionMetadata({ lastValidation: validation });
		setup();

		openConnectionEditor(connection);

		expect(getDialogState()).toEqual({
			kind: "connection",
			connection,
			validation,
		});
	});
});

describe("saving a connection", () => {
	it("creates new connections from form values and closes the dialog", async () => {
		const snapshot = rendererSnapshot([connectionMetadata({ displayName: "Created" })]);
		const { api } = setup({
			api: { createConnection: vi.fn<CreateConnection>(async () => snapshot) },
			dialog: { kind: "connection" },
		});

		await saveConnection(formValues({ displayName: "Created" }));

		expect(api.createConnection).toHaveBeenCalledWith(
			expect.objectContaining({
				displayName: "Created",
				secret: expect.objectContaining({
					accessKeyId: "MINIO_ACCESS",
					secretAccessKey: "MINIO_SECRET",
				}),
			}),
		);
		expect(api.updateConnection).not.toHaveBeenCalled();
		expect(getRendererSnapshot()?.config).toBe(snapshot.config);
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("updates edited connections without replacement secrets unless both key fields are present", async () => {
		const snapshot = rendererSnapshot([connectionMetadata({ displayName: "Updated" })]);
		const { api } = setup({
			api: { updateConnection: vi.fn<UpdateConnection>(async () => snapshot) },
			dialog: { kind: "connection", connection: connectionMetadata() },
		});

		await saveConnection(formValues({ displayName: "Updated", accessKeyId: "", secretAccessKey: "" }));

		expect(api.updateConnection).toHaveBeenCalledWith(expect.not.objectContaining({ secret: expect.anything() }));
		expect(api.updateConnection).toHaveBeenCalledWith(
			expect.objectContaining({ id: connectionId, displayName: "Updated" }),
		);
		expect(api.createConnection).not.toHaveBeenCalled();
		expect(getRendererSnapshot()?.config).toBe(snapshot.config);
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("records connection save failures without closing the dialog", async () => {
		const dialog = { kind: "connection" } satisfies DialogState;
		const { initial } = setup({
			api: {
				createConnection: vi.fn<CreateConnection>(async () => {
					throw new Error("Keyring locked.");
				}),
			},
			dialog,
		});

		await saveConnection(formValues());

		expect(getRendererSnapshot()).toBe(initial);
		expect(getDialogState()).toEqual({
			...dialog,
			error: "Connection save failed: Keyring locked.",
		});
		expect(getObjectPage().status).toBe("Connection save failed: Keyring locked.");
	});

	it("records edited connection update failures without closing the dialog", async () => {
		const dialog = {
			kind: "connection",
			connection: connectionMetadata(),
		} satisfies DialogState;
		const { api, initial } = setup({
			api: {
				updateConnection: vi.fn<UpdateConnection>(async () => {
					throw new Error("Config store locked.");
				}),
			},
			dialog,
		});

		await saveConnection(formValues({ displayName: "Updated" }));

		expect(api.createConnection).not.toHaveBeenCalled();
		expect(api.updateConnection).toHaveBeenCalledWith(
			expect.objectContaining({ id: connectionId, displayName: "Updated" }),
		);
		expect(getRendererSnapshot()).toBe(initial);
		expect(getDialogState()).toEqual({
			...dialog,
			error: "Connection save failed: Config store locked.",
		});
		expect(getObjectPage().status).toBe("Connection save failed: Config store locked.");
	});

	it("keeps the editor open and requests plaintext consent after a keyring fallback rejection", async () => {
		setup({
			api: {
				createConnection: vi.fn<CreateConnection>(async () => {
					throw new Error(`Error invoking remote method: ${PLAINTEXT_CONSENT_REQUIRED_ERROR}`);
				}),
			},
			dialog: { kind: "connection" },
		});

		await saveConnection(formValues());

		expect(getDialogState()).toEqual({
			kind: "connection",
			plaintextConsentRequired: true,
			error: undefined,
		});
		expect(getObjectPage().status).toContain(PLAINTEXT_CONSENT_REQUIRED_ERROR);
	});
});

describe("testing a connection from the editor", () => {
	it("ignores connection tests without an explicit or edited connection", async () => {
		const { api } = setup({ dialog: { kind: "none" } });

		await testConnectionFromEditor();

		expect(api.testConnection).not.toHaveBeenCalled();
		expect(appUiStore.state.testingConnectionId).toBeUndefined();
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("tests connections, applies refreshed snapshots, and refreshes active buckets", async () => {
		const refreshedConnection = connectionMetadata({ displayName: "Refreshed AWS" });
		const snapshot = rendererSnapshot([refreshedConnection], activeTab());
		let testingWhileInFlight: ConnectionId | undefined;
		const { api } = setup({
			api: {
				snapshot: vi.fn<Snapshot>(async () => snapshot),
				testConnection: vi.fn<TestConnection>(async () => {
					testingWhileInFlight = appUiStore.state.testingConnectionId;
					return validation;
				}),
			},
			dialog: { kind: "connection", connection: connectionMetadata(), validation },
		});

		await testConnectionFromEditor();

		expect(api.testConnection).toHaveBeenCalledWith(connectionId);
		expect(getRendererSnapshot()?.config).toBe(snapshot.config);
		expect(getDialogState()).toEqual({
			announceValidation: true,
			kind: "connection",
			connection: refreshedConnection,
			validation,
			testing: false,
		});
		expect(api.listBuckets).toHaveBeenCalledWith(connectionId);
		await vi.waitFor(() => expect(visibleBucketNames()).toEqual(["example-backups"]));
		expect(testingWhileInFlight).toBe(connectionId);
		expect(appUiStore.state.testingConnectionId).toBeUndefined();
	});

	it("drops the refreshed bucket list when the tab that started the test leaves the connection", async () => {
		const { api } = setup({
			api: {
				listBuckets: vi.fn<ListBuckets>(async () => {
					setRendererSnapshot(
						rendererSnapshot([connectionMetadata()], activeTab({ connectionId: "other-connection" as ConnectionId })),
					);
					return [{ name: "example-backups", status: "verified", manuallyPinned: false }];
				}),
			},
			dialog: { kind: "connection", connection: connectionMetadata(), validation },
		});

		await testConnectionFromEditor();

		expect(api.listBuckets).toHaveBeenCalledWith(connectionId);
		await vi.waitFor(() => expect(bucketListStore.state.bucketListNotice).toBeUndefined());
		expect(visibleBucketNames()).toEqual([]);
	});

	it("refreshes active buckets without source options when no active tab was captured", async () => {
		const snapshot = rendererSnapshot([connectionMetadata()], activeTab());
		const { api } = setup({
			activeTab: undefined,
			api: { snapshot: vi.fn<Snapshot>(async () => snapshot) },
			dialog: { kind: "connection", connection: connectionMetadata(), validation },
		});

		await testConnectionFromEditor();

		expect(getRendererSnapshot()?.config).toBe(snapshot.config);
		expect(api.listBuckets).toHaveBeenCalledWith(connectionId);
		// No tab was captured to guard the load, so it lands although no tab is active.
		await vi.waitFor(() => expect(visibleBucketNames()).toEqual(["example-backups"]));
	});

	it("does not refresh buckets when the live active connection source changes during testing", async () => {
		// The tab moves while `testConnection` is in flight, which is the only way
		// the source captured when the action started can go stale.
		const snapshot = rendererSnapshot([connectionMetadata()], activeTab());
		const { api } = setup({
			api: {
				snapshot: vi.fn<Snapshot>(async () => snapshot),
				testConnection: vi.fn<TestConnection>(async () => {
					setRendererSnapshot(
						rendererSnapshot([connectionMetadata()], activeTab({ connectionId: "other-connection" as ConnectionId })),
					);
					return validation;
				}),
			},
			dialog: { kind: "connection", connection: connectionMetadata(), validation },
		});

		await testConnectionFromEditor();

		expect(getRendererSnapshot()?.config).toBe(snapshot.config);
		expect(api.listBuckets).not.toHaveBeenCalled();
	});

	it("surfaces snapshot refresh failures after successful connection tests", async () => {
		const connection = connectionMetadata();
		const { api, initial } = setup({
			api: {
				snapshot: vi.fn<Snapshot>(async () => {
					throw new Error("Snapshot unavailable.");
				}),
			},
			dialog: { kind: "connection", connection },
		});

		await testConnectionFromEditor();

		expect(getDialogState()).toEqual({
			announceValidation: true,
			kind: "connection",
			connection,
			validation,
			validationRefreshError: "Connection snapshot refresh failed: Snapshot unavailable.",
			testing: false,
		});
		expect(getRendererSnapshot()).toBe(initial);
		expect(api.listBuckets).not.toHaveBeenCalled();
		expect(getObjectPage().status).toBe("Connection snapshot refresh failed: Snapshot unavailable.");
		expect(appUiStore.state.testingConnectionId).toBeUndefined();
	});

	it("surfaces connection test failures without snapshot refreshes", async () => {
		const error: NormalizedError = {
			category: "tls",
			title: "TLS validation failed",
			message: "Certificate rejected.",
			hint: "Check the CA bundle.",
		};
		const connection = connectionMetadata();
		const { api } = setup({
			api: {
				testConnection: vi.fn<TestConnection>(async () => {
					throw error;
				}),
			},
			dialog: { kind: "connection", connection },
		});

		await testConnectionFromEditor();

		expect(api.snapshot).not.toHaveBeenCalled();
		expect(api.listBuckets).not.toHaveBeenCalled();
		expect(getDialogState()).toMatchObject({
			announceValidation: true,
			kind: "connection",
			connection,
			validation: {
				ok: false,
				message: "Certificate rejected.",
				error,
			},
			testing: false,
		});
		expect(getObjectPage().status).toBe("Connection test failed: Certificate rejected.");
		expect(appUiStore.state.testingConnectionId).toBeUndefined();
	});

	it("does not apply a late result over a newer dialog or clear another pending connection", async () => {
		const pendingTest = Promise.withResolvers<ValidationResult>();
		const snapshot = rendererSnapshot([connectionMetadata({ displayName: "Refreshed AWS" })], activeTab());
		const { api } = setup({
			api: {
				snapshot: vi.fn<Snapshot>(async () => snapshot),
				testConnection: vi.fn<TestConnection>(() => pendingTest.promise),
			},
			dialog: { kind: "connection", connection: connectionMetadata() },
		});

		const testRequest = testConnectionFromEditor();
		await vi.waitFor(() => expect(api.testConnection).toHaveBeenCalled());
		setDialog({ kind: "none" });
		const newerConnectionId = "connection-newer" as ConnectionId;
		setTestingConnectionId(newerConnectionId);
		pendingTest.resolve(validation);
		await testRequest;

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(appUiStore.state.testingConnectionId).toBe(newerConnectionId);
		expect(getRendererSnapshot()?.config).toBe(snapshot.config);
		await vi.waitFor(() => expect(visibleBucketNames()).toEqual(["example-backups"]));
	});
});

describe("connection editor input state", () => {
	it("parses pinned buckets without deduping or normalizing names", () => {
		expect(parsePinnedBuckets(" backups, logs\nbackups\n reports/ ")).toEqual([
			"backups",
			"logs",
			"backups",
			"reports/",
		]);
	});

	it("trims optional strings to undefined when empty", () => {
		expect(stringOrUndefined(" value ")).toBe("value");
		expect(stringOrUndefined(" \n ")).toBeUndefined();
		expect(stringOrUndefined(undefined)).toBeUndefined();
	});

	it("builds create inputs from form values", () => {
		expect(createConnectionInputFromValues(formValues())).toEqual({
			displayName: "Local MinIO",
			provider: "minio",
			endpoint: "https://minio.example.test",
			region: "us-east-1",
			addressing: "path",
			customCaBundlePath: "/etc/ssl/minio-ca.pem",
			skipTlsVerify: false,
			acceptedHttpWarning: true,
			acceptedTlsWarning: true,
			acceptPlaintextStorage: false,
			pinnedBuckets: ["backups", "logs", "reports"],
			secret: {
				accessKeyId: "MINIO_ACCESS",
				secretAccessKey: "MINIO_SECRET",
				sessionToken: "session-token",
				sessionExpiresAt: "2026-06-22T12:00:00.000Z",
			},
		});
	});

	it("trims optional fields while preserving required credential values", () => {
		const values = formValues({
			accessKeyId: "  MINIO_ACCESS  ",
			secretAccessKey: "  MINIO_SECRET  ",
			sessionToken: "  ",
			sessionExpiresAt: "\n",
			customCaBundlePath: "  ",
			pinnedBuckets: " backups, \n logs \n\n reports ",
		});

		expect(connectionInputFromValues(values)).toMatchObject({
			customCaBundlePath: undefined,
			pinnedBuckets: ["backups", "logs", "reports"],
		});
		expect(connectionSecretFromValues(values)).toEqual({
			accessKeyId: "  MINIO_ACCESS  ",
			secretAccessKey: "  MINIO_SECRET  ",
			sessionToken: undefined,
			sessionExpiresAt: undefined,
		});
	});

	it("omits replacement secrets for edits unless both key fields are present", () => {
		expect(
			updateConnectionInputFromValues(connectionId, formValues({ accessKeyId: "", secretAccessKey: "" })),
		).not.toHaveProperty("secret");
		expect(
			updateConnectionInputFromValues(connectionId, formValues({ accessKeyId: "MINIO_ACCESS", secretAccessKey: "" })),
		).not.toHaveProperty("secret");
		expect(
			updateConnectionInputFromValues(
				connectionId,
				formValues({ accessKeyId: "MINIO_ACCESS", secretAccessKey: "MINIO_SECRET" }),
			),
		).toMatchObject({
			id: connectionId,
			secret: {
				accessKeyId: "MINIO_ACCESS",
				secretAccessKey: "MINIO_SECRET",
			},
		});
	});

	it("builds discriminated create and update save requests", () => {
		expect(connectionSaveRequest(formValues()).kind).toBe("create");
		expect(connectionSaveRequest(formValues(), connectionId)).toMatchObject({
			kind: "update",
			input: { id: connectionId },
		});
	});
});

describe("connection editor failure state", () => {
	it.each([
		{
			name: "trims normalized error messages",
			error: tlsError,
			expected: {
				message: "Certificate rejected.",
				status: "Connection test failed: Certificate rejected.",
				validation: {
					ok: false,
					checkedAt,
					message: "Certificate rejected.",
					error: tlsError,
				},
			},
		},
		{
			name: "carries plain error messages through",
			error: new Error("Network down."),
			expected: {
				message: "Network down.",
				status: "Connection test failed: Network down.",
				validation: {
					ok: false,
					checkedAt,
					message: "Network down.",
				},
			},
		},
		{
			name: "falls back when the normalized message is blank",
			error: blankError,
			expected: {
				message: "Action failed.",
				status: "Connection test failed: Action failed.",
				validation: {
					ok: false,
					checkedAt,
					message: "Action failed.",
					error: blankError,
				},
			},
		},
	])("builds connection test failure state that $name", ({ error, expected }) => {
		expect(connectionTestFailureState(error, checkedAt)).toEqual(expected);
	});

	it.each([
		{
			name: "unwraps remote-method plaintext consent rejections",
			error: new Error(`Error invoking remote method: ${PLAINTEXT_CONSENT_REQUIRED_ERROR}`),
			expected: true,
		},
		{
			name: "does not request consent when the rejected creation also failed to roll back",
			error: new Error(
				`Error invoking remote method: ${PLAINTEXT_CONSENT_REQUIRED_ERROR} ${CONNECTION_CREATION_ROLLBACK_FAILED_ERROR} Config directory is read-only.`,
			),
			expected: false,
		},
		{
			name: "ignores unrelated keyring failures",
			error: new Error("keyring issue"),
			expected: false,
		},
	])("$name", ({ error, expected }) => {
		expect(isPlaintextConsentRequiredError(error)).toBe(expected);
	});
});

describe("connection editor dialog state", () => {
	it("falls back to the edited connection when the snapshot no longer lists it", () => {
		const fallback = connectionMetadata({ displayName: "Fallback" });

		expect(refreshedConnectionForValidation(rendererSnapshot([]), fallback)).toBe(fallback);
	});
});

describe("connectionEditorValidationStartState", () => {
	const editedConnection = connectionMetadata();
	const editedValidation = {
		checkedAt: "2026-07-02T00:00:00.000Z",
		message: "Last check failed.",
		ok: false,
	};
	const explicitConnection = connectionMetadata({
		lastValidation: {
			checkedAt: "2026-07-02T00:00:00.000Z",
			message: "Connection verified.",
			ok: true,
		},
	});

	it.each<{
		name: string;
		dialog: DialogState;
		connection?: ConnectionMetadata;
		expected: ConnectionEditorValidationStartState | undefined;
	}>([
		{
			name: "returns undefined when no explicit or edited connection is available",
			dialog: { kind: "none" },
			connection: undefined,
			expected: undefined,
		},
		{
			name: "uses the edited connection and preserves the current dialog validation",
			dialog: {
				kind: "connection",
				connection: editedConnection,
				validation: editedValidation,
			},
			connection: undefined,
			expected: {
				connection: editedConnection,
				dialog: {
					kind: "connection",
					connection: editedConnection,
					validation: editedValidation,
					testing: true,
				},
			},
		},
		{
			name: "uses explicit connections and falls back to their last validation",
			dialog: { kind: "none" },
			connection: explicitConnection,
			expected: {
				connection: explicitConnection,
				dialog: {
					kind: "connection",
					connection: explicitConnection,
					validation: explicitConnection.lastValidation,
					testing: true,
				},
			},
		},
	])("$name", ({ dialog, connection, expected }) => {
		expect(connectionEditorValidationStartState(dialog, connection)).toEqual(expected);
	});
});
