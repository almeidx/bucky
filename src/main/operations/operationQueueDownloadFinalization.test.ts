import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import * as partialOwnership from "../storage/ownedPartialFile.js";
import { runDownloadTransfer } from "./operationQueueDownloadRunner.js";
import {
  makeContext,
  makeHost,
  makePartialRegistry,
  makeTransfer,
} from "./operationQueueDownloadRunnerTestHarness.js";

describe("download finalization", () => {
  it("honors cancellation during the final staging ownership check", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-finalize-cancel-"));
    const ownershipChecked = Promise.withResolvers<void>();
    const finishOwnershipCheck = Promise.withResolvers<void>();
    const ownsPartialFile = partialOwnership.ownsPartialFile;
    const ownershipCheck = vi
      .spyOn(partialOwnership, "ownsPartialFile")
      .mockImplementation(async (file) => {
        const owned = await ownsPartialFile(file);
        ownershipChecked.resolve();
        await finishOwnershipCheck.promise;
        return owned;
      });
    let running: Promise<void> | undefined;
    try {
      const finalPath = join(root, "file.txt");
      await writeFile(finalPath, "existing local file");
      const registry = makePartialRegistry();
      const host = makeHost({
        send: async (command: unknown) => {
          if (command instanceof HeadObjectCommand) return { ContentLength: 5 };
          if (command instanceof GetObjectCommand) return { Body: Readable.from(["hello"]) };
          throw new Error("Unexpected provider command.");
        },
        partialRegistry: registry,
      });
      const transfer = makeTransfer("file.txt");
      running = runDownloadTransfer(host, { transfer, context: makeContext(root) });
      await ownershipChecked.promise;
      vi.mocked(host.setAbortController).mock.calls[0]![1].abort();
      finishOwnershipCheck.resolve();
      await running;

      expect(transfer.status).toBe("canceled");
      expect(await readFile(finalPath, "utf8")).toBe("existing local file");
      const staging = vi.mocked(registry.register).mock.calls[0]![0];
      await expect(stat(staging.path)).rejects.toMatchObject({ code: "ENOENT" });
      expect(registry.unregister).toHaveBeenCalledWith(
        expect.objectContaining({ path: staging.path }),
      );
    } finally {
      finishOwnershipCheck.resolve();
      await running;
      ownershipCheck.mockRestore();
      await rm(root, { force: true, recursive: true });
    }
  });
});
