import type { BrowseTabState, ObjectRow } from "../../../shared/types.js";
import { dialogSourceFromTab } from "../state/dialogSourceFactories.js";
import type { CopyContextSource, DialogSource } from "../state/dialogSources.js";
import { getInspectorDetails } from "../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../state/objectPageStore.js";
import { getActiveObjectSelection } from "../state/objectSelectionStoreSelectors.js";
import { getRendererActiveTab, getRendererSnapshot } from "../state/rendererSnapshotStore.js";
import {
	copyFailedObjectPage,
	copySelectionLabel,
	copySelectionText,
	type CopySelectionKind,
} from "./clipboardState.js";
import { createClipboardWriteAction } from "./clipboardWriteAction.js";

interface ClipboardActionsOptions {
	latestActiveTab: () => BrowseTabState | undefined;
	setObjectPage: (update: ObjectPageUpdater) => void;
}

export interface ClipboardActions {
	copyBucketName: () => Promise<void>;
	copyInspectorField: (label: string, value: string) => Promise<void>;
	copyInspectorRawKey: () => Promise<void>;
	copyInspectorS3Uri: () => Promise<void>;
	copySelection: (kind: CopySelectionKind, rows?: ObjectRow[], source?: DialogSource) => Promise<void>;
	copyText: (label: string, text: string, source?: CopyContextSource) => Promise<void>;
}

// Every copy runs from a menu item, a shortcut or a button, so the selection
// and inspector details are read when the copy happens rather than subscribed
// to: a copy triggered after the selection moved should copy what is selected
// now, and nothing here is rendered.
export function useClipboardActions({ latestActiveTab, setObjectPage }: ClipboardActionsOptions): ClipboardActions {
	const copyText = createClipboardWriteAction({ latestActiveTab, setObjectPage });

	async function copySelection(kind: CopySelectionKind, rows?: ObjectRow[], source?: DialogSource): Promise<void> {
		const selection = getActiveObjectSelection();
		const copiedRows = rows ?? selection.selectedRows;
		const copiedSource = source ?? dialogSourceFromTab(selection.activeTab);
		if (copiedRows.length === 0) {
			return;
		}
		const connection = getRendererSnapshot()?.config.connections.find(
			(candidate) => candidate.id === copiedSource?.connectionId,
		);
		let text: string | undefined;
		try {
			text = copySelectionText(kind, copiedRows, copiedSource, connection);
		} catch (error) {
			setObjectPage((current) => copyFailedObjectPage(current, copySelectionLabel(kind, copiedRows.length), error));
			return;
		}
		if (text === undefined) {
			return;
		}
		await copyText(copySelectionLabel(kind, copiedRows.length), text, copiedSource);
	}

	async function copyBucketName(): Promise<void> {
		const source = dialogSourceFromTab(getRendererActiveTab());
		const bucket = source?.bucket;
		if (bucket) {
			await copyText("Copy bucket name", bucket, source);
		}
	}

	async function copyInspectorField(label: string, value: string): Promise<void> {
		const source = dialogSourceFromTab(getRendererActiveTab());
		await copyText(`Copy ${label}`, value, source);
	}

	async function copyInspectorRawKey(): Promise<void> {
		const source = dialogSourceFromTab(getRendererActiveTab());
		const inspector = getInspectorDetails();
		if (inspector?.key) {
			await copyText("Copy raw key", inspector.key, source);
		}
	}

	async function copyInspectorS3Uri(): Promise<void> {
		const source = dialogSourceFromTab(getRendererActiveTab());
		const inspector = getInspectorDetails();
		if (inspector?.s3Uri) {
			await copyText("Copy S3 URI", inspector.s3Uri, source);
		}
	}

	return {
		copyBucketName,
		copyInspectorField,
		copyInspectorRawKey,
		copyInspectorS3Uri,
		copySelection,
		copyText,
	};
}
