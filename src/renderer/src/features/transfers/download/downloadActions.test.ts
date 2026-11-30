/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { ObjectRow, RendererSnapshot } from "../../../../../shared/types.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { DialogState, DownloadDialogState } from "../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../state/dialogStore.js";
import { getObjectPage, setObjectPage, type ObjectPageState } from "../../../state/objectPageStore.js";
import { getRendererSnapshot, setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { getDownloadAttempt } from "../../../state/requestLifecycleStore.js";
import {
	connectionId,
	makeActiveTabSwitchSnapshot,
	makeOperationReport,
	makeSnapshot,
	makeState,
	tabId,
} from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { chooseDownloadDestination, confirmDownload, requestDownload } from "./downloadActions.js";

type DownloadDestinationKind = DownloadDialogState["destinationKind"];

type ChooseDirectory = BuckyApi["chooseDirectory"];
type ChooseSavePath = BuckyApi["chooseSavePath"];
type LocalPathExists = BuckyApi["localPathExists"];
type SetDownloadPreferences = BuckyApi["setDownloadPreferences"];
type StartDownload = BuckyApi["startDownload"];
type DownloadConfig = Partial<RendererSnapshot["config"]>;

const source: DialogSource = {
	tabId,
	connectionId,
	bucket: "example-backups",
	prefix: "",
};

const manifestRow: ObjectRow = {
	id: "object:manifest.json",
	type: "object",
	key: "manifest.json",
	displayName: "manifest.json",
};

const nestedRow: ObjectRow = { id: "object:logs/app.log", type: "object", key: "logs/app.log", displayName: "app.log" };
const prefixRow: ObjectRow = { id: "prefix:configs/", type: "prefix", key: "configs/", displayName: "configs" };

const stalePage = {
	...objectPage(),
	status: "Download selection changed. Select the items again to start a download.",
};

describe("requestDownload", () => {
	it("opens options when the stored-default target already exists", async () => {
		const api = seed({
			api: { localPathExists: vi.fn<LocalPathExists>(async () => true) },
			config: { defaultDownloadDirectory: "/tmp/default-downloads" },
			dialog: { kind: "none" },
		});

		await requestDownload(false, [manifestRow], source);

		expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json");
		expect(api.startDownload).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual(downloadDialog({ destination: "/tmp/default-downloads" }));
		expect(getDownloadAttempt()).toBeUndefined();
	});

	it("starts the stored-default request when the target is available", async () => {
		const api = seed({
			api: { localPathExists: vi.fn<LocalPathExists>(async () => false) },
			config: { defaultDownloadDirectory: "/tmp/default-downloads/" },
			dialog: { kind: "none" },
		});

		await requestDownload(false, [nestedRow], source);

		expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/app.log");
		expect(api.startDownload).toHaveBeenCalledWith({
			connectionId,
			bucket: "example-backups",
			keys: ["logs/app.log"],
			prefixes: [],
			destination: "/tmp/default-downloads/",
			destinationKind: "directory",
			pathLayout: "selection",
			conflictPolicy: "ask",
		});
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getDownloadAttempt()).toBeUndefined();
	});

	it.each([
		{
			name: "no default destination is stored, offering to remember one",
			config: {},
			forceOptions: false,
			dialog: { destination: "", rememberDefault: true, alwaysAsk: false },
		},
		{
			name: "options are asked for despite a stored default",
			config: { defaultDownloadDirectory: "/tmp/default-downloads" },
			forceOptions: true,
			dialog: { destination: "/tmp/default-downloads", rememberDefault: false, alwaysAsk: false },
		},
		{
			name: "preferences say to always ask",
			config: { defaultDownloadDirectory: "/tmp/default-downloads", alwaysAskDownloadDirectory: true },
			forceOptions: false,
			dialog: { destination: "/tmp/default-downloads", rememberDefault: false, alwaysAsk: true },
		},
	])("opens the dialog without checking a target when $name", async ({ config, forceOptions, dialog }) => {
		const api = seed({ config, dialog: { kind: "none" } });

		await requestDownload(forceOptions, [manifestRow], source);

		expect(api.localPathExists).not.toHaveBeenCalled();
		expect(api.startDownload).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual(downloadDialog(dialog));
	});

	it.each([
		{
			selection: "an object with a prefix",
			rows: [manifestRow, prefixRow],
			keys: ["manifest.json"],
			prefixes: ["configs/"],
		},
		{
			selection: "several objects",
			rows: [manifestRow, nestedRow],
			keys: ["manifest.json", "logs/app.log"],
			prefixes: [],
		},
		{ selection: "a prefix alone", rows: [prefixRow], keys: [], prefixes: ["configs/"] },
	])("opens stored-default options instead of quick-starting $selection", async ({ rows, keys, prefixes }) => {
		const api = seed({ config: { defaultDownloadDirectory: "/tmp/default-downloads" }, dialog: { kind: "none" } });

		await requestDownload(false, rows, source);

		expect(api.localPathExists).not.toHaveBeenCalled();
		expect(api.startDownload).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual(downloadDialog({ keys, prefixes, destination: "/tmp/default-downloads" }));
	});

	it.each([
		{ settlement: "the target is missing", settle: async () => false },
		{ settlement: "the target already exists", settle: async () => true },
		{
			settlement: "the target check fails",
			settle: async (): Promise<boolean> => {
				throw new Error("Path probe unavailable.");
			},
		},
	])("does not act on a stored-default download when the tab changes before $settlement", async ({ settle }) => {
		const api = seed({
			api: {
				localPathExists: vi.fn<LocalPathExists>(async () => {
					switchActiveTab();
					return settle();
				}),
			},
			config: { defaultDownloadDirectory: "/tmp/default-downloads" },
			dialog: { kind: "none" },
		});

		await requestDownload(false, [manifestRow], source);

		expect(api.startDownload).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual(stalePage);
		expect(getDownloadAttempt()).toBeUndefined();
	});
});

describe("confirmDownload", () => {
	it("does not confirm when the active dialog is not a download", async () => {
		const api = seed({ dialog: { kind: "none" } });
		const snapshot = getRendererSnapshot();
		const page = getObjectPage();

		await confirmDownload();

		expect(api.startDownload).not.toHaveBeenCalled();
		expect(api.chooseDirectory).not.toHaveBeenCalled();
		expect(api.chooseSavePath).not.toHaveBeenCalled();
		expect(api.setDownloadPreferences).not.toHaveBeenCalled();
		expect(getRendererSnapshot()).toBe(snapshot);
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toBe(page);
	});

	it("starts downloads with a trimmed selected destination and closes the dialog", async () => {
		const api = seed({ dialog: downloadDialog({ destination: " /tmp/downloads " }) });

		await confirmDownload();

		expect(api.chooseDirectory).not.toHaveBeenCalled();
		expect(api.setDownloadPreferences).not.toHaveBeenCalled();
		expect(api.startDownload).toHaveBeenCalledWith({
			connectionId,
			bucket: "example-backups",
			keys: ["manifest.json"],
			prefixes: [],
			destination: "/tmp/downloads",
			destinationKind: "directory",
			pathLayout: "selection",
			conflictPolicy: "rename",
		});
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual(objectPage());
	});

	it("suppresses selected-destination downloads when the dialog source is stale", async () => {
		const api = seed({ dialog: downloadDialog({ destination: "/tmp/downloads" }) });
		switchActiveTab();
		const snapshot = getRendererSnapshot();

		await confirmDownload();

		expect(api.chooseDirectory).not.toHaveBeenCalled();
		expect(api.chooseSavePath).not.toHaveBeenCalled();
		expect(api.setDownloadPreferences).not.toHaveBeenCalled();
		expect(getRendererSnapshot()).toBe(snapshot);
		expect(api.startDownload).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual(stalePage);
	});

	describe("destination selection", () => {
		it.each([
			{
				destinationKind: "directory",
				dialogOverrides: {},
				defaultDownloadDirectory: "/tmp/default-downloads",
				pickerArgument: "/tmp/default-downloads",
				started: { destination: "/tmp/picked-directory" },
			},
			{
				destinationKind: "file",
				dialogOverrides: { destinationKind: "file" as const },
				defaultDownloadDirectory: "/tmp/default-downloads/",
				pickerArgument: "/tmp/default-downloads/manifest.json",
				started: { destination: "/tmp/manifest-copy.json", destinationKind: "file" },
			},
		])(
			"chooses a $destinationKind destination when none is selected",
			async ({ destinationKind, dialogOverrides, defaultDownloadDirectory, pickerArgument, started }) => {
				const api = seed({
					config: { defaultDownloadDirectory },
					dialog: downloadDialog(dialogOverrides),
				});

				await confirmDownload();

				const picker = destinationKind === "file" ? api.chooseSavePath : api.chooseDirectory;
				expect(picker).toHaveBeenCalledWith(pickerArgument);
				expect(api.startDownload).toHaveBeenCalledWith(expect.objectContaining(started));
				expect(getDialogState()).toEqual({ kind: "none" });
			},
		);

		it("does not start downloads when the destination picker is canceled", async () => {
			const api = seed({ api: { chooseDirectory: vi.fn<ChooseDirectory>(async () => undefined) } });

			await confirmDownload();

			expect(api.startDownload).not.toHaveBeenCalled();
			expect(api.setDownloadPreferences).not.toHaveBeenCalled();
			expect(getDialogState()).toEqual(downloadDialog());
			expect(getObjectPage()).toEqual(objectPage());
		});

		it.each([
			{
				outcome: "resolves",
				makeChooseDirectory: () =>
					vi.fn<ChooseDirectory>(async () => {
						switchActiveTab();
						return "/tmp/picked-directory";
					}),
			},
			{
				outcome: "fails",
				makeChooseDirectory: () =>
					vi.fn<ChooseDirectory>(async () => {
						switchActiveTab();
						throw new Error("Portal picker unavailable.");
					}),
			},
		])(
			"suppresses start after destination selection $outcome and makes the dialog stale",
			async ({ makeChooseDirectory }) => {
				const api = seed({ api: { chooseDirectory: makeChooseDirectory() } });

				await confirmDownload();

				expect(api.chooseDirectory).toHaveBeenCalledOnce();
				expect(api.setDownloadPreferences).not.toHaveBeenCalled();
				expect(api.startDownload).not.toHaveBeenCalled();
				expect(getDialogState()).toEqual({ kind: "none" });
				expect(getObjectPage()).toEqual(stalePage);
			},
		);

		it("keeps destination picker failures in the configured dialog", async () => {
			const previousPage = {
				...objectPage(),
				continuationToken: "next",
				isTruncated: true,
				loading: true,
				status: "Loading downloads.",
				fullyLoaded: false,
			};
			const api = seed({
				api: {
					chooseDirectory: vi.fn<ChooseDirectory>(async () => {
						throw new Error("Portal picker unavailable.");
					}),
				},
				page: previousPage,
			});

			await confirmDownload();

			expect(getDialogState()).toEqual(
				downloadDialog({ error: "Download destination selection failed: Portal picker unavailable." }),
			);
			expect(getObjectPage()).toEqual(previousPage);
			expect(api.startDownload).not.toHaveBeenCalled();
		});
	});

	describe("completion", () => {
		it("persists changed download preferences before starting downloads", async () => {
			const nextSnapshot = snapshotWithConfig({
				defaultDownloadDirectory: "/tmp/picked-directory",
				alwaysAskDownloadDirectory: true,
			});
			const api = seed({
				api: { setDownloadPreferences: vi.fn<SetDownloadPreferences>(async () => nextSnapshot) },
				config: { defaultDownloadDirectory: "/tmp/old-default", alwaysAskDownloadDirectory: false },
				dialog: downloadDialog({ alwaysAsk: true, rememberDefault: true }),
			});

			await confirmDownload();

			expect(api.setDownloadPreferences).toHaveBeenCalledWith("/tmp/picked-directory", true);
			expect(getRendererSnapshot()?.config).toMatchObject({
				defaultDownloadDirectory: "/tmp/picked-directory",
				alwaysAskDownloadDirectory: true,
			});
			expect(api.startDownload).toHaveBeenCalledWith({
				connectionId,
				bucket: "example-backups",
				keys: ["manifest.json"],
				prefixes: [],
				destination: "/tmp/picked-directory",
				destinationKind: "directory",
				pathLayout: "selection",
				conflictPolicy: "rename",
			});
			expect(vi.mocked(api.setDownloadPreferences).mock.invocationCallOrder[0]!).toBeLessThan(
				vi.mocked(api.startDownload).mock.invocationCallOrder[0]!,
			);
			expect(getDialogState()).toEqual({ kind: "none" });
		});

		it("suppresses start after preference persistence makes the dialog stale", async () => {
			const nextSnapshot = {
				...snapshotWithConfig({ defaultDownloadDirectory: "/tmp/picked-directory" }),
				state: makeActiveTabSwitchSnapshot(makeState()).state,
			};
			const api = seed({
				api: { setDownloadPreferences: vi.fn<SetDownloadPreferences>(async () => nextSnapshot) },
				dialog: downloadDialog({ rememberDefault: true }),
			});

			await confirmDownload();

			expect(api.setDownloadPreferences).toHaveBeenCalledOnce();
			expect(getRendererSnapshot()?.config.defaultDownloadDirectory).toBe("/tmp/picked-directory");
			expect(api.startDownload).not.toHaveBeenCalled();
			expect(getDialogState()).toEqual({ kind: "none" });
			expect(getObjectPage()).toEqual(stalePage);
		});

		it("keeps preference persistence failures in the captured configured dialog", async () => {
			const dialog = downloadDialog({ rememberDefault: true });
			const api = seed({
				api: {
					setDownloadPreferences: vi.fn<SetDownloadPreferences>(async () => {
						throw new Error("Settings are read-only.");
					}),
				},
				dialog,
			});
			const snapshot = getRendererSnapshot();

			await confirmDownload();

			expect(getDialogState()).toEqual({
				...dialog,
				error: "Download preference save failed: Settings are read-only.",
			});
			expect(getRendererSnapshot()).toBe(snapshot);
			expect(api.startDownload).not.toHaveBeenCalled();
		});

		it("keeps start failures in the active configured dialog", async () => {
			const previousPage = {
				...objectPage(),
				continuationToken: "next",
				isTruncated: true,
				loading: true,
				status: "Loading downloads.",
				fullyLoaded: false,
			};
			const dialog = downloadDialog({ destination: "/tmp/downloads" });
			seed({
				api: {
					startDownload: vi.fn<StartDownload>(async () => {
						throw new Error("Download queue unavailable.");
					}),
				},
				dialog,
				page: previousPage,
			});

			await confirmDownload();

			expect(getDialogState()).toEqual({ ...dialog, error: "Download start failed: Download queue unavailable." });
			expect(getObjectPage()).toEqual(previousPage);
		});

		it("closes the dialog without a failure when a failed start finds it stale", async () => {
			seed({
				api: {
					startDownload: vi.fn<StartDownload>(async () => {
						switchActiveTab();
						throw new Error("Download queue unavailable.");
					}),
				},
				dialog: downloadDialog({ destination: "/tmp/downloads" }),
			});

			await confirmDownload();

			expect(getDialogState()).toEqual({ kind: "none" });
			expect(getObjectPage()).toEqual(stalePage);
		});

		it("saves a changed always-ask preference without replacing the stored default", async () => {
			const api = seed({
				config: { defaultDownloadDirectory: "/tmp/current-default", alwaysAskDownloadDirectory: false },
				dialog: downloadDialog({ destination: "/tmp/one-off", alwaysAsk: true }),
			});

			await confirmDownload();

			expect(api.setDownloadPreferences).toHaveBeenCalledWith("/tmp/current-default", true);
			expect(api.startDownload).toHaveBeenCalledWith(expect.objectContaining({ destination: "/tmp/one-off" }));
		});

		it("never remembers an exact file path as the default directory", async () => {
			const api = seed({
				dialog: downloadDialog({
					destination: "/tmp/exact-file.json",
					destinationKind: "file",
					rememberDefault: true,
					conflictPolicy: "overwrite",
				}),
			});

			await confirmDownload();

			expect(api.setDownloadPreferences).not.toHaveBeenCalled();
			expect(api.startDownload).toHaveBeenCalledWith(
				expect.objectContaining({
					destination: "/tmp/exact-file.json",
					destinationKind: "file",
					conflictPolicy: "overwrite",
				}),
			);
		});

		it("leaves a dialog that changed while the download was starting open", async () => {
			const dialog = downloadDialog({ destination: "/tmp/downloads" });
			const changed = { ...dialog, alwaysAsk: true };
			seed({
				api: {
					startDownload: vi.fn<StartDownload>(async () => {
						setDialog(changed);
						return makeOperationReport("operation-1", "download");
					}),
				},
				dialog,
			});

			await confirmDownload();

			expect(getDialogState()).toBe(changed);
		});
	});
});

describe("chooseDownloadDestination", () => {
	interface PickerCase {
		kind: DownloadDestinationKind;
		picker: (api: BuckyApi) => unknown;
		storedDefaultArg: string;
		chosenDialog: () => DownloadDialogState;
		cancelOptions: () => { api: Partial<BuckyApi>; dialog: DownloadDialogState };
		cancelArg: string;
		failureApi: () => Partial<BuckyApi>;
		failureStatus: string;
		staleApi: () => Partial<BuckyApi>;
	}

	const pickerCases: PickerCase[] = [
		{
			kind: "directory",
			picker: (api) => api.chooseDirectory,
			storedDefaultArg: "/tmp/default-downloads",
			chosenDialog: () => ({
				...pickerDialog(),
				destination: "/tmp/picked-directory",
				destinationKind: "directory",
			}),
			cancelOptions: () => ({
				api: { chooseDirectory: vi.fn<ChooseDirectory>(async () => undefined) },
				dialog: pickerDialog({ destination: "/tmp/current" }),
			}),
			cancelArg: "/tmp/current",
			failureApi: () => ({
				chooseDirectory: vi.fn<ChooseDirectory>(async () => {
					throw new Error("Portal picker unavailable.");
				}),
			}),
			failureStatus: "Download destination selection failed: Portal picker unavailable.",
			staleApi: () => ({
				chooseDirectory: vi.fn<ChooseDirectory>(async () => {
					switchActiveTab();
					return "/tmp/picked-directory";
				}),
			}),
		},
		{
			kind: "file",
			picker: (api) => api.chooseSavePath,
			storedDefaultArg: "/tmp/default-downloads/manifest.json",
			chosenDialog: () => ({
				...pickerDialog(),
				destination: "/tmp/manifest-copy.json",
				destinationKind: "file",
				rememberDefault: false,
			}),
			cancelOptions: () => ({
				api: { chooseSavePath: vi.fn<ChooseSavePath>(async () => undefined) },
				dialog: pickerDialog({
					destination: "/tmp/current-manifest.json",
					destinationKind: "file",
				}),
			}),
			cancelArg: "/tmp/current-manifest.json",
			failureApi: () => ({
				chooseSavePath: vi.fn<ChooseSavePath>(async () => {
					throw new Error("Save picker unavailable.");
				}),
			}),
			failureStatus: "Download destination selection failed: Save picker unavailable.",
			staleApi: () => ({
				chooseSavePath: vi.fn<ChooseSavePath>(async () => {
					switchActiveTab();
					return "/tmp/manifest-copy.json";
				}),
			}),
		},
	];

	it.each(pickerCases)(
		"chooses a $kind destination with the stored default",
		async ({ kind, picker, storedDefaultArg, chosenDialog }) => {
			const api = seed({
				config: { defaultDownloadDirectory: "/tmp/default-downloads" },
				dialog: pickerDialog(),
			});

			await chooseDownloadDestination(kind);

			expect(picker(api)).toHaveBeenCalledWith(storedDefaultArg);
			expect(getDialogState()).toEqual(chosenDialog());
			expect(getDownloadAttempt()).toBeUndefined();
		},
	);

	it.each(pickerCases)(
		"leaves the dialog unchanged when $kind selection is canceled",
		async ({ kind, picker, cancelOptions, cancelArg }) => {
			const options = cancelOptions();
			const api = seed(options);
			const page = getObjectPage();

			await chooseDownloadDestination(kind);

			expect(picker(api)).toHaveBeenCalledWith(cancelArg);
			expect(getDialogState()).toBe(options.dialog);
			expect(getObjectPage()).toBe(page);
		},
	);

	it.each(pickerCases)(
		"keeps $kind picker failures in the configured dialog",
		async ({ kind, failureApi, failureStatus }) => {
			seed({ api: failureApi(), dialog: pickerDialog() });

			await chooseDownloadDestination(kind);

			expect(getDialogState()).toEqual(pickerDialog({ error: failureStatus }));
			expect(getObjectPage()).toEqual(objectPage());
		},
	);

	it.each(pickerCases)("suppresses $kind picker results after stale target changes", async ({ kind, staleApi }) => {
		seed({ api: staleApi(), dialog: pickerDialog() });

		await chooseDownloadDestination(kind);

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual(stalePage);
	});

	it("suppresses file picker failures after stale target changes", async () => {
		seed({
			api: {
				chooseSavePath: vi.fn<ChooseSavePath>(async () => {
					switchActiveTab();
					throw new Error("Portal picker unavailable.");
				}),
			},
			dialog: pickerDialog(),
		});

		await chooseDownloadDestination("file");

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual(stalePage);
	});

	it("leaves a dialog that replaced the one the picker was opened from untouched", async () => {
		const replacement = pickerDialog({ keys: ["other.json"] });
		seed({
			api: {
				chooseDirectory: vi.fn<ChooseDirectory>(async () => {
					setDialog(replacement);
					return "/tmp/picked-directory";
				}),
			},
			dialog: pickerDialog(),
		});

		await chooseDownloadDestination("directory");

		expect(getDialogState()).toBe(replacement);
	});

	it("does not open pickers when the active dialog is not a download", async () => {
		const api = seed({ dialog: { kind: "none" } });

		await chooseDownloadDestination("directory");
		await chooseDownloadDestination("file");

		expect(api.chooseDirectory).not.toHaveBeenCalled();
		expect(api.chooseSavePath).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it.each([
		{ selection: "prefixes", dialog: pickerDialog({ prefixes: ["configs/"] }) },
		{ selection: "multi-key selections", dialog: pickerDialog({ keys: ["manifest.json", "extra.json"] }) },
	])("does not choose a file destination for $selection", async ({ dialog }) => {
		const api = seed({ dialog });

		await chooseDownloadDestination("file");

		expect(api.chooseSavePath).not.toHaveBeenCalled();
		expect(getDialogState()).toBe(dialog);
	});
});

function seed(
	options: {
		api?: Partial<BuckyApi>;
		config?: DownloadConfig;
		dialog?: DialogState;
		page?: ObjectPageState;
	} = {},
): BuckyApi {
	const snapshot = snapshotWithConfig(options.config);
	setRendererSnapshot(snapshot);
	setObjectPage(options.page ?? objectPage());
	setDialog(options.dialog ?? downloadDialog());
	return installMockApi(snapshot, {
		chooseDirectory: vi.fn<ChooseDirectory>(async () => "/tmp/picked-directory"),
		chooseSavePath: vi.fn<ChooseSavePath>(async () => "/tmp/manifest-copy.json"),
		setDownloadPreferences: vi.fn<SetDownloadPreferences>(async () =>
			snapshotWithConfig({ defaultDownloadDirectory: "/tmp/picked-directory" }),
		),
		startDownload: vi.fn<StartDownload>(async () => makeOperationReport("operation-1", "download")),
		...options.api,
	});
}

/** Makes every dialog opened for `source` stale: the active tab now shows another location. */
function switchActiveTab(): void {
	setRendererSnapshot((current) =>
		current ? { ...current, state: makeActiveTabSwitchSnapshot(current.state).state } : current,
	);
}

function snapshotWithConfig(config: DownloadConfig = {}): RendererSnapshot {
	const snapshot = makeSnapshot(makeState());
	return { ...snapshot, config: { ...snapshot.config, ...config } };
}

function downloadDialog(overrides: Partial<DownloadDialogState> = {}): DownloadDialogState {
	return {
		kind: "download",
		keys: ["manifest.json"],
		prefixes: [],
		source,
		destination: "",
		destinationKind: "directory",
		pathLayout: "selection",
		conflictPolicy: "rename",
		rememberDefault: false,
		alwaysAsk: false,
		...overrides,
	};
}

function pickerDialog(overrides: Partial<DownloadDialogState> = {}): DownloadDialogState {
	return downloadDialog({ rememberDefault: true, ...overrides });
}

function objectPage(): ObjectPageState {
	return {
		rows: [manifestRow],
		isTruncated: false,
		loading: false,
		status: "Loaded manifest.",
		fullyLoaded: true,
	};
}
