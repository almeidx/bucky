import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { describe, expect, it, vi } from "vitest";
import * as partialOwnership from "../storage/ownedPartialFile.js";
import {
	bundling,
	connectionId,
	makeAdapter,
	makePartialRegistry,
	makeQueue,
	waitForReport,
} from "./operationQueueTestUtils.js";

describe("download finalization", () => {
	it("honors cancellation during the final staging ownership check", async () => {
		const root = await mkdtemp(join(tmpdir(), "bucky-download-finalize-cancel-"));
		const ownershipChecked = Promise.withResolvers<void>();
		const finishOwnershipCheck = Promise.withResolvers<void>();
		const ownsPartialFile = partialOwnership.ownsPartialFile;
		// The check is the last await before the rename; holding it open is the only way to cancel in that window.
		const ownershipCheck = vi.spyOn(partialOwnership, "ownsPartialFile").mockImplementation(async (file) => {
			const owned = await ownsPartialFile(file);
			ownershipChecked.resolve();
			await finishOwnershipCheck.promise;
			return owned;
		});
		try {
			const finalPath = join(root, "file.txt");
			await writeFile(finalPath, "existing local file");
			const registry = makePartialRegistry();
			const queue = makeQueue(
				makeAdapter(
					bundling(async (command: unknown) => {
						if (command instanceof HeadObjectCommand) return { ContentLength: 5 };
						if (command instanceof GetObjectCommand) return { Body: Readable.from(["hello"]) };
						throw new Error("Unexpected provider command.");
					}),
				),
				{ partialRegistry: registry },
			);
			const report = await queue.startDownload({
				connectionId,
				bucket: "bucket",
				keys: ["file.txt"],
				prefixes: [],
				destination: root,
				conflictPolicy: "overwrite",
			});
			await ownershipChecked.promise;
			const transfer = queue.transfers[0]!;
			queue.cancelTransfer(transfer.id);
			finishOwnershipCheck.resolve();
			await waitForReport(queue, report.id);

			expect(transfer.status).toBe("canceled");
			expect(await readFile(finalPath, "utf8")).toBe("existing local file");
			const staging = vi.mocked(registry.register).mock.calls[0]![0];
			await expect(stat(staging.path)).rejects.toMatchObject({ code: "ENOENT" });
			expect(registry.unregister).toHaveBeenCalledWith(expect.objectContaining({ path: staging.path }));
		} finally {
			finishOwnershipCheck.resolve();
			ownershipCheck.mockRestore();
			await rm(root, { force: true, recursive: true });
		}
	});
});
