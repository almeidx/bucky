import { vi } from "vitest";
import type { ConnectionId, RendererSnapshot, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type {
  DialogState,
  DialogStateUpdater,
  DownloadDialogState,
} from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createDownloadDestinationActions,
  type DownloadDestinationApi,
} from "./downloadDestinationRunner.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
export const source: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "",
};

export type ChooseDirectory = DownloadDestinationApi["chooseDirectory"];
export type ChooseSavePath = DownloadDestinationApi["chooseSavePath"];

export function createHarness(
  options: {
    chooseDirectory?: ChooseDirectory;
    chooseSavePath?: ChooseSavePath;
    closeStaleDownloadDialog?: (source: DialogSource) => boolean;
    dialog?: DialogState;
    page?: ObjectPageState;
    snapshot?: RendererSnapshot;
  } = {},
) {
  let dialog = options.dialog ?? downloadDialog();
  let page = options.page ?? objectPage();
  const chooseDirectory =
    options.chooseDirectory ?? vi.fn<ChooseDirectory>(async () => "/tmp/picked-directory");
  const chooseSavePath =
    options.chooseSavePath ?? vi.fn<ChooseSavePath>(async () => "/tmp/manifest-copy.json");
  const closeStaleDownloadDialog = vi.fn<(source: DialogSource) => boolean>(
    options.closeStaleDownloadDialog ?? (() => false),
  );
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const actions = createDownloadDestinationActions({
    api: { chooseDirectory, chooseSavePath },
    closeStaleDownloadDialog,
    latestDialog: () => dialog,
    latestSnapshot: () => options.snapshot,
    setDialog,
  });

  return {
    actions,
    chooseDirectory,
    chooseSavePath,
    closeStaleDownloadDialog,
    get dialog() {
      return dialog;
    },
    get page() {
      return page;
    },
    setDialog,
    setObjectPage,
  };
}

export function downloadDialog(overrides: Partial<DownloadDialogState> = {}): DownloadDialogState {
  return {
    kind: "download",
    keys: ["manifest.json"],
    prefixes: [],
    source,
    destination: "",
    destinationKind: "directory",
    pathLayout: "selection",
    conflictPolicy: "rename",
    rememberDefault: true,
    alwaysAsk: false,
    ...overrides,
  };
}

export function objectPage(): ObjectPageState {
  return {
    rows: [
      {
        id: "object:manifest.json",
        type: "object",
        key: "manifest.json",
        displayName: "manifest.json",
      },
    ],
    isTruncated: false,
    loading: false,
    status: "Loaded manifest.",
    fullyLoaded: true,
  };
}

export function snapshotWithDefault(defaultDownloadDirectory: string): RendererSnapshot {
  return {
    config: { defaultDownloadDirectory },
  } as RendererSnapshot;
}
