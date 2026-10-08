import type { RefObject } from "react";
import type { BrowseTabState, ObjectRow } from "../../../shared/types.js";
import type { DialogState } from "../state/dialogStore.js";
import type { PreviewRequestState } from "../state/requestLifecycleStore.js";
import type { CopySelectionKind } from "./appKeyboardShortcutCommandTypes.js";

export type { CopySelectionKind } from "./appKeyboardShortcutCommandTypes.js";

export interface UseAppKeyboardShortcutsOptions {
	activeTab?: BrowseTabState;
	diagnosticsOpen: boolean;
	dialog: DialogState;
	filterInputRef: RefObject<HTMLInputElement | null>;
	paletteOpen: boolean;
	previewOpen: boolean;
	previewRequest?: PreviewRequestState;
	pathInputRef: RefObject<HTMLInputElement | null>;
	selectedRows: readonly ObjectRow[];
	tableRef: RefObject<HTMLDivElement | null>;
	visibleRows: readonly ObjectRow[];
	clearSelectedRows: () => void | Promise<void>;
	currentKeyboardRowIndex: (tab: BrowseTabState) => number | undefined;
	requestDelete: () => void | Promise<void>;
	openSingleObjectRename: () => void;
	previewObject: (key: string) => void | Promise<void>;
	openCommandPalette: () => void;
	refreshPrefix: (tab: BrowseTabState) => void | Promise<void>;
	closeActiveTab: () => void | Promise<void>;
	toggleInspector: () => void | Promise<void>;
	requestDownload: () => void | Promise<void>;
	requestUpload: () => void | Promise<void>;
	copySelection: (kind: CopySelectionKind) => void | Promise<void>;
	selectAllLoaded: () => void | Promise<void>;
}

export interface AppKeyboardShortcutListenerOptions extends UseAppKeyboardShortcutsOptions {
	bucketContextMenuOpen: boolean;
	contextMenuOpen: boolean;
}

export interface InputFocusActionsOptions {
	filterInputRef: RefObject<HTMLInputElement | null>;
	pathInputRef: RefObject<HTMLInputElement | null>;
}

export interface InputFocusActions {
	focusFilterInput: () => void;
	focusPathInput: () => void;
}
