import type { BucketSummary, CreateObjectKind, ObjectRow } from "../../../../shared/types.js";
import type { BucketContextMenuState, ContextMenuState } from "../../state/contextMenuStore.js";
import type { CopyContextSource, DialogSource } from "../../state/dialogSources.js";

export interface AppContextMenuBindings {
	calculateFolderSize: (rows: readonly ObjectRow[], source?: DialogSource) => void | Promise<void>;
	copySelection: (
		format: "key" | "uri" | "public-url",
		rows?: ObjectRow[],
		source?: DialogSource,
	) => void | Promise<void>;
	copyText: (label: string, value: string, source?: CopyContextSource) => void | Promise<void>;
	openBucketInNewTab: (bucketName: string) => void | Promise<void>;
	openCreateObjectDialog: (kind: CreateObjectKind, source?: DialogSource) => void;
	openMetadataDialog: (key: string) => void | Promise<void>;
	openFolderInNewTab: (row: ObjectRow) => void | Promise<void>;
	openPresignDialog: (key: string) => void | Promise<void>;
	openRenameDialog: (rows?: ObjectRow[], source?: DialogSource) => void;
	openCopyDialog: (rows: ObjectRow[], source: DialogSource) => void;
	openTagsDialog: (key: string) => void | Promise<void>;
	previewObject: (key: string) => void | Promise<void>;
	requestDelete: (rows?: ObjectRow[], source?: DialogSource) => void | Promise<void>;
	requestDeleteBucket: (bucket: BucketSummary, source: BucketContextMenuState["source"]) => void;
	requestDownload: (showOptions?: boolean, rows?: ObjectRow[], source?: DialogSource) => void | Promise<void>;
	runBucketContextMenuAction: (
		menu: BucketContextMenuState | undefined,
		action: (menu: BucketContextMenuState) => void,
	) => void;
	runContextMenuAction: (menu: ContextMenuState | undefined, action: (menu: ContextMenuState) => void) => void;
	chooseBucket: (bucketName: string) => void | Promise<void>;
}
