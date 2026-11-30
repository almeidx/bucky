import { mkdir, open, rename, type FileHandle } from "node:fs/promises";
import { dirname } from "node:path";
import { Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { S3Client } from "@aws-sdk/client-s3";
import { nowIso } from "../../shared/modelDefaults.js";
import type { DownloadRequest, TransferItem } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import { ownsPartialFile, removeOwnedPartialFile, type OwnedPartialFile } from "../storage/ownedPartialFile.js";
import { DownloadDirectory, DownloadDirectoryGuard } from "./operationQueueDownloadDirectory.js";
import { verifyDownload } from "./operationQueueDownloadIntegrity.js";
import {
	cleanupTransferPartFile,
	type DownloadPartialRegistry,
	type DownloadResumeIdentity,
	prepareDownloadPartFile,
	unregisterMissingTransferPartFile,
} from "./operationQueueDownloadPartFiles.js";
import {
	buildDownloadGetCommand,
	buildDownloadHeadCommand,
	type DownloadObjectHead,
	normalizeDownloadObjectHead,
} from "./operationQueueDownloadProviderRequests.js";
import type { DownloadTransferContext } from "./operationQueueHistory.js";
import {
	completeCanceledTransfer,
	completeSkippedTransfer,
	type OperationQueueRuntime,
} from "./operationQueueRuntime.js";
import { bodyToReadable, progressTransform } from "./operationQueueTransferBodyStreams.js";

/** Runs one download attempt. `context` keeps the staging file and resume identity for a later retry. */
export async function runDownloadTransfer(
	runtime: OperationQueueRuntime,
	input: {
		transfer: TransferItem;
		context: DownloadTransferContext;
		preferredDestination?: string;
		onProgress?: () => void;
	},
): Promise<void> {
	const { transfer, context, preferredDestination, onProgress } = input;
	const { request, destinationRoot, stripPrefix } = context;
	const controller = new AbortController();
	runtime.setAbortController(transfer.id, controller);
	let releaseTarget: (() => void) | undefined;
	let acceptedPartFile = false;
	const directoryGuard =
		request.destinationKind === "file"
			? undefined
			: new DownloadDirectoryGuard((context.directory ??= new DownloadDirectory(destinationRoot)));
	try {
		transfer.status = "running";
		transfer.startedAt = nowIso();
		transfer.attempts += 1;
		transfer.message = "Downloading.";
		runtime.emit();
		await context.directory?.resolveRoot();
		const { client } = await runtime.adapter.bundle(request.connectionId, request.bucket);
		const headOutput = await client.send(buildDownloadHeadCommand(request, transfer.key), {
			abortSignal: controller.signal,
		});
		const head = normalizeDownloadObjectHead(headOutput);
		transfer.bytesTotal = head.contentLength;
		onProgress?.();
		controller.signal.throwIfAborted();
		const target = await runtime.downloadTargets.reserve({
			destinationRoot,
			key: transfer.key,
			stripPrefix,
			policy: request.conflictPolicy,
			destinationKind: request.destinationKind ?? "directory",
			preferredPath: preferredDestination,
			signal: controller.signal,
			directoryGuard,
		});
		if (target.status === "download") releaseTarget = target.release;
		controller.signal.throwIfAborted();
		if (target.status === "skip") {
			if (context.ownedPart) await directoryGuard?.validate(context.ownedPart.path);
			await directoryGuard?.revalidate();
			await cleanupTransferPartFile(runtime.partialRegistry, context.ownedPart);
			completeSkippedTransfer(transfer, target.message);
			runtime.emit();
			return;
		}
		if (target.status === "cancel") {
			if (context.ownedPart) await directoryGuard?.validate(context.ownedPart.path);
			await directoryGuard?.revalidate();
			await cleanupTransferPartFile(runtime.partialRegistry, context.ownedPart);
			completeCanceledTransfer(transfer, target.message);
			runtime.emit();
			return;
		}
		const finalPath = target.path;
		transfer.destination = finalPath;
		await writeDownloadTransferFile({
			client,
			request,
			transfer,
			finalPath,
			directoryGuard,
			previousResumeIdentity: context.resumeIdentity,
			ownedPart: context.ownedPart,
			onPartFileAccepted: (ownedPart) => {
				context.ownedPart = ownedPart;
				acceptedPartFile = true;
			},
			head,
			partialRegistry: runtime.partialRegistry,
			signal: controller.signal,
			onResumeIdentityAccepted: (identity) => {
				context.resumeIdentity = identity;
			},
			onProgress,
			onWriteProgress: () => runtime.emit("progress"),
		});
		transfer.status = "succeeded";
		transfer.message = "Download complete.";
		transfer.completedAt = nowIso();
		runtime.emit();
	} catch (error) {
		let canAccessPart = true;
		if (directoryGuard) {
			try {
				await directoryGuard.revalidate();
				if (context.ownedPart) {
					await directoryGuard.validate(context.ownedPart.path);
				}
			} catch {
				// A changed ancestor must not redirect cancellation cleanup either.
				canAccessPart = false;
			}
		}
		if (controller.signal.aborted) {
			completeCanceledTransfer(transfer);
			if (canAccessPart) await cleanupTransferPartFile(runtime.partialRegistry, context.ownedPart);
		} else {
			transfer.status = "failed";
			transfer.error = normalizeError(error, "download object");
			transfer.message = transfer.error.message;
			transfer.completedAt = nowIso();
			if (canAccessPart) {
				if (acceptedPartFile && transfer.bytesDone === 0) {
					await cleanupTransferPartFile(runtime.partialRegistry, context.ownedPart);
				} else {
					await unregisterMissingTransferPartFile(runtime.partialRegistry, context.ownedPart);
				}
			}
		}
		runtime.emit();
	} finally {
		releaseTarget?.();
		runtime.deleteAbortController(transfer.id);
	}
}

async function writeDownloadTransferFile(input: {
	client: Pick<S3Client, "send">;
	request: DownloadRequest;
	transfer: TransferItem;
	finalPath: string;
	directoryGuard?: DownloadDirectoryGuard;
	previousResumeIdentity?: DownloadResumeIdentity;
	ownedPart?: OwnedPartialFile;
	onPartFileAccepted: (file: OwnedPartialFile) => void;
	head: DownloadObjectHead;
	partialRegistry?: DownloadPartialRegistry;
	signal: AbortSignal;
	onResumeIdentityAccepted: (identity: DownloadResumeIdentity) => void;
	onProgress?: () => void;
	onWriteProgress?: () => void;
}): Promise<void> {
	if (input.directoryGuard) {
		if (input.ownedPart) await input.directoryGuard.validate(input.ownedPart.path);
		await input.directoryGuard.validate(input.finalPath, true);
		await input.directoryGuard.revalidate();
	} else {
		await mkdir(dirname(input.finalPath), { recursive: true });
	}
	const partFile = await prepareDownloadPartFile({
		finalPath: input.finalPath,
		ownedPart: input.ownedPart,
		previousResumeIdentity: input.previousResumeIdentity,
		currentResumeIdentity: input.head.resumeIdentity,
		partialRegistry: input.partialRegistry,
	});
	input.onPartFileAccepted(partFile.ownedPart);
	try {
		input.onResumeIdentityAccepted(input.head.resumeIdentity);
		input.transfer.bytesDone = partFile.bytesDone;
		input.onProgress?.();
		input.signal.throwIfAborted();
		await input.directoryGuard?.validate(partFile.partPath);
		await input.directoryGuard?.revalidate();
		const response = await input.client.send(
			buildDownloadGetCommand(input.request, input.transfer.key, partFile.bytesDone, input.head.etag),
			{ abortSignal: input.signal },
		);
		const body = await bodyToReadable(response.Body);
		try {
			input.signal.throwIfAborted();
			await input.directoryGuard?.revalidate();
			await writeDownloadBodyToPart({
				body,
				handle: partFile.handle,
				offset: partFile.bytesDone,
				signal: input.signal,
				onProgress: (bytes) => {
					input.transfer.bytesDone += bytes;
					input.onProgress?.();
					input.onWriteProgress?.();
				},
			});
		} finally {
			// Validation can fail after GET but before pipeline takes ownership of the body.
			body.destroy();
		}
		input.signal.throwIfAborted();
		await input.directoryGuard?.revalidate();
		await partFile.handle.sync();
		await verifyDownload(partFile.handle, input.head.contentLength, input.head, async () => {
			await input.directoryGuard?.revalidate();
			await removeOwnedPartialFile(partFile.ownedPart);
		});
		input.signal.throwIfAborted();
		if (!(await ownsPartialFile(partFile.ownedPart))) {
			throw new Error("Download staging file was replaced or removed.");
		}
		input.signal.throwIfAborted();
		await input.directoryGuard?.revalidate();
		input.signal.throwIfAborted();
		await rename(partFile.partPath, input.finalPath);
		await fsyncDirectory(dirname(input.finalPath));
		await input.partialRegistry?.unregister(partFile.ownedPart).catch(() => undefined);
	} finally {
		await partFile.handle.close();
	}
}

async function writeDownloadBodyToPart(input: {
	body: NodeJS.ReadableStream;
	handle: FileHandle;
	offset: number;
	signal: AbortSignal;
	onProgress: (bytes: number) => void;
}): Promise<void> {
	let position = input.offset;
	// The pipeline may destroy its writable on failure. Keep descriptor lifetime
	// with this attempt so destroying a stream never closes a reused descriptor.
	const output = new Writable({
		write(chunk: Buffer, _encoding, callback) {
			const write = async () => {
				let offset = 0;
				while (offset < chunk.length) {
					const { bytesWritten } = await input.handle.write(chunk, offset, chunk.length - offset, position);
					if (bytesWritten === 0) throw new Error("Could not write download staging file.");
					offset += bytesWritten;
					position += bytesWritten;
				}
			};
			void write().then(() => callback(), callback);
		},
	});
	await pipeline(input.body, progressTransform(input.onProgress), output, {
		signal: input.signal,
	});
}

export async function fsyncDirectory(path: string): Promise<void> {
	const handle = await open(path, "r").catch(() => undefined);
	if (!handle) {
		return;
	}
	try {
		await handle.sync().catch(() => undefined);
	} finally {
		await handle.close().catch(() => undefined);
	}
}
