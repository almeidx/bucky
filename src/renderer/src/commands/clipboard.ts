import { toast } from "sonner";
import type { ConnectionMetadata, ObjectRow } from "../../../shared/types.js";
import { userActionErrorMessage } from "../app/state/appErrorState.js";
import { isActiveCopyContextSource } from "../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../state/dialogSourceFactories.js";
import type { CopyContextSource, DialogSource } from "../state/dialogSources.js";
import { getInspectorDetails } from "../state/objectDetailsStore.js";
import { setObjectPage } from "../state/objectPageStore.js";
import { getActiveObjectSelection } from "../state/objectSelectionStoreSelectors.js";
import { getRendererActiveTab, getRendererSnapshot } from "../state/rendererSnapshotStore.js";

// Every copy runs from a menu item, a shortcut or a button, so the selection
// and inspector details are read when the copy happens: a copy triggered after
// the selection moved copies what is selected now.

export type CopySelectionKind = "key" | "uri" | "public-url";

/**
 * Writes `text` to the clipboard and confirms with a toast. With a `source`,
 * the outcome is only reported while the active tab still matches it; a failed
 * write is shown in the object-page status.
 */
export async function copyText(label: string, text: string, source?: CopyContextSource): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
		if (!source || isActiveCopyContextSource(getRendererActiveTab(), source)) {
			const subject = label.replace(/^Copy\s+/u, "");
			toast.success(`${subject.charAt(0).toUpperCase()}${subject.slice(1)} copied`);
		}
	} catch (error) {
		if (source && !isActiveCopyContextSource(getRendererActiveTab(), source)) {
			setObjectPage((page) => ({
				...page,
				status: "Copy context changed. Repeat the copy action to continue.",
			}));
			return;
		}
		setObjectPage((page) => ({ ...page, status: `${label} failed: ${userActionErrorMessage(error)}` }));
	}
}

/** Copies the given rows, or the active selection, as keys, S3 URIs or unsigned URLs. */
export async function copySelection(kind: CopySelectionKind, rows?: ObjectRow[], source?: DialogSource): Promise<void> {
	const selection = getActiveObjectSelection();
	const copiedRows = rows ?? selection.selectedRows;
	const copiedSource = source ?? dialogSourceFromTab(selection.activeTab);
	if (copiedRows.length === 0) {
		return;
	}
	const connection = getRendererSnapshot()?.config.connections.find(
		(candidate) => candidate.id === copiedSource?.connectionId,
	);
	const label = copySelectionLabel(kind, copiedRows.length);
	let text: string | undefined;
	try {
		text = copySelectionText(kind, copiedRows, copiedSource?.bucket, connection);
	} catch (error) {
		setObjectPage((page) => ({ ...page, status: `${label} failed: ${userActionErrorMessage(error)}` }));
		return;
	}
	if (text === undefined) {
		return;
	}
	await copyText(label, text, copiedSource);
}

export async function copyBucketName(): Promise<void> {
	const source = dialogSourceFromTab(getRendererActiveTab());
	if (source) {
		await copyText("Copy bucket name", source.bucket, source);
	}
}

export async function copyInspectorField(label: string, value: string): Promise<void> {
	await copyText(`Copy ${label}`, value, dialogSourceFromTab(getRendererActiveTab()));
}

export async function copyInspectorRawKey(): Promise<void> {
	const key = getInspectorDetails()?.key;
	if (key) {
		await copyText("Copy raw key", key, dialogSourceFromTab(getRendererActiveTab()));
	}
}

export async function copyInspectorS3Uri(): Promise<void> {
	const s3Uri = getInspectorDetails()?.s3Uri;
	if (s3Uri) {
		await copyText("Copy S3 URI", s3Uri, dialogSourceFromTab(getRendererActiveTab()));
	}
}

function copySelectionLabel(kind: CopySelectionKind, count: number): string {
	if (kind === "public-url") {
		return count === 1 ? "Copy public URL" : `Copy ${count} public URLs`;
	}
	if (kind === "uri") {
		return count === 1 ? "Copy 1 selected S3 URI" : `Copy ${count} selected S3 URIs`;
	}
	return count === 1 ? "Copy 1 selected key" : `Copy ${count} selected keys`;
}

function copySelectionText(
	kind: CopySelectionKind,
	rows: ObjectRow[],
	bucket: string | undefined,
	connection: ConnectionMetadata | undefined,
): string | undefined {
	if (kind === "public-url") {
		if (!bucket || !connection || rows.some((row) => row.type === "prefix")) return undefined;
		return rows.map((row) => publicObjectUrl(connection, bucket, row.key)).join("\n");
	}
	if (kind === "uri") {
		return bucket ? rows.map((row) => `s3://${bucket}/${row.key}`).join("\n") : undefined;
	}
	return rows.map((row) => row.key).join("\n");
}

function publicObjectUrl(connection: ConnectionMetadata, bucket: string, key: string): string {
	const region = connection.bucketRegions[bucket] || connection.region || "us-east-1";
	const endpoint = new URL(connection.endpoint.trim() || "https://s3.amazonaws.com");
	if (endpoint.protocol !== "https:" && endpoint.protocol !== "http:") {
		throw new Error("Public URLs require an HTTP or HTTPS endpoint.");
	}
	if (endpoint.hostname === "s3.amazonaws.com" && endpoint.pathname === "/") {
		endpoint.hostname = `s3.${region}.${region.startsWith("cn-") ? "amazonaws.com.cn" : "amazonaws.com"}`;
	}
	endpoint.username = "";
	endpoint.password = "";
	endpoint.search = "";
	endpoint.hash = "";
	const encode = (part: string): string =>
		encodeURIComponent(part).replace(
			/[!'()*]/g,
			(character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
		);
	const path = endpoint.pathname.replace(/\/$/, "");
	if (connection.addressing === "virtual") {
		endpoint.hostname = `${bucket}.${endpoint.hostname}`;
	}
	const bucketPath = connection.addressing === "path" ? `/${encode(bucket)}` : "";
	return `${endpoint.origin}${path}${bucketPath}/${key.split("/").map(encode).join("/")}`;
}
