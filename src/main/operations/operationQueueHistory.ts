import { createHash } from "node:crypto";
import { appendFileSync, createReadStream, existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import type {
	ConnectionId,
	DownloadRequest,
	MetadataRewriteInput,
	OperationDetail,
	OperationId,
	RenamePlan,
	RenamePlanItem,
	TransferItem,
	UploadRequest,
} from "../../shared/types.js";
import type { OwnedPartialFile } from "../storage/ownedPartialFile.js";
import type { DownloadDirectory } from "./operationQueueDownloadDirectory.js";
import type { DownloadResumeIdentity } from "./operationQueueDownloadPartFiles.js";
import type { DeleteInput, TagEditInput } from "./operationQueueInputs.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";

export interface DownloadTransferContext {
	request: DownloadRequest;
	destinationRoot: string;
	stripPrefix: string;
	resumeIdentity?: DownloadResumeIdentity;
	ownedPart?: OwnedPartialFile;
	/** Absent when the destination is an exact file rather than a directory. */
	directory?: DownloadDirectory;
}

export interface UploadRetryContext {
	request: UploadRequest;
	item: UploadPlanItem;
}

export interface UploadOperationRetryContext {
	kind: "upload";
	input: UploadRequest;
	rememberFailedItem: (item: UploadPlanItem) => void;
	failedItems: () => AsyncIterable<UploadPlanItem>;
}

export interface RenameRetryContext {
	kind: "rename";
	connectionId: ConnectionId;
	plan: RenamePlan;
	attemptedItems: RenamePlanItem[];
}

export type OperationRetryContext =
	| UploadOperationRetryContext
	| RenameRetryContext
	| { kind: "delete"; input: DeleteInput }
	| { kind: "tag-edit"; input: TagEditInput }
	| { kind: "metadata-rewrite"; input: MetadataRewriteInput };

interface RetiredDownload {
	transfer: TransferItem;
	context: DownloadTransferContext;
}

/** Session-only retry and cleanup records. No streams or live controllers are serialized. */
export class OperationQueueHistory {
	private directory?: string;

	constructor(private readonly root: string) {}

	rememberDownload(transfer: TransferItem, context: DownloadTransferContext): void {
		this.append("downloads", {
			transfer,
			context: {
				...context,
				directory: undefined,
				request: { ...context.request, keys: [], prefixes: [] },
			},
		});
	}

	downloads(): AsyncIterable<RetiredDownload> {
		return this.read<RetiredDownload>("downloads");
	}

	/** Failed upload items go to disk, so a retry never depends on rows the queue has already dropped. */
	uploadRetryContext(id: OperationId, input: UploadRequest): UploadOperationRetryContext {
		let failedCount = 0;
		const uploads = () => this.read<UploadPlanItem>(id, true);
		return {
			kind: "upload",
			input,
			rememberFailedItem: (item) => {
				this.append(id, item);
				failedCount += 1;
			},
			failedItems: async function* () {
				let count = 0;
				if (failedCount === 0) return;
				for await (const item of uploads()) {
					count += 1;
					yield item;
				}
				if (count !== failedCount) throw new Error("The upload retry history is incomplete.");
			},
		};
	}

	rememberFailedDetail(id: OperationId, detail: OperationDetail): void {
		this.append(`failed-${id}`, detail);
	}

	failedDetails(id: OperationId): AsyncIterable<OperationDetail> {
		return this.read<OperationDetail>(`failed-${id}`, true);
	}

	private append(key: string, value: unknown): void {
		if (!this.directory) {
			mkdirSync(this.root, { recursive: true, mode: 0o700 });
			this.directory = mkdtempSync(join(this.root, "bucky-transfers-"));
		}
		appendFileSync(this.path(key), `${JSON.stringify(value)}\n`, { mode: 0o600 });
	}

	private path(key: string): string {
		return join(this.directory!, `${createHash("sha256").update(key).digest("hex")}.jsonl`);
	}

	private async *read<T>(key: string, required = false): AsyncGenerator<T> {
		if (!this.directory || !existsSync(this.path(key))) {
			if (required) throw new Error("The operation retry history is unavailable.");
			return;
		}
		const input = createReadStream(this.path(key), { encoding: "utf8" });
		const lines = createInterface({ input, crlfDelay: Infinity });
		try {
			for await (const line of lines) yield JSON.parse(line) as T;
		} finally {
			lines.close();
			input.destroy();
		}
	}
}
