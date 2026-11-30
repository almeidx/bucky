import { Readable } from "node:stream";
import type { DownloadRequest } from "../../shared/types.js";
import { DownloadDirectory, DownloadDirectoryGuard } from "./operationQueueDownloadDirectory.js";
import { DownloadTargetReservations } from "./operationQueueDownloadTargets.js";

export function failingReadable(): Readable {
	let step = 0;
	const stream = new Readable({
		read() {
			if (step === 0) {
				step = 1;
				this.push(Buffer.from("hel"));
				return;
			}
			if (step === 1) {
				step = 2;
				this.destroy(new Error("network drop"));
			}
		},
	});
	return stream;
}

export function hangingReadable(): Readable {
	let emitted = false;
	return new Readable({
		read() {
			if (emitted) {
				return;
			}
			emitted = true;
			this.push(Buffer.from("hel"));
		},
	});
}

/** Resolves a target while nothing else is reserved, and gives the reservation straight back. */
export async function resolveDownloadTarget(
	destinationRoot: string,
	key: string,
	stripPrefix: string,
	policy: DownloadRequest["conflictPolicy"],
	destinationKind: NonNullable<DownloadRequest["destinationKind"]>,
	preferredPath?: string,
	directoryGuard?: DownloadDirectoryGuard,
) {
	const target = await new DownloadTargetReservations().reserve({
		destinationRoot,
		key,
		stripPrefix,
		policy,
		preferredPath,
		directoryGuard:
			destinationKind === "file"
				? undefined
				: (directoryGuard ?? new DownloadDirectoryGuard(new DownloadDirectory(destinationRoot))),
		signal: new AbortController().signal,
	});
	if (target.status !== "download") return target;
	target.release();
	return { status: target.status, path: target.path };
}
