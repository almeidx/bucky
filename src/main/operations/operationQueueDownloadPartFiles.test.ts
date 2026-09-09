/* oxlint-disable vitest/require-mock-type-parameters */
import * as crypto from "node:crypto";
import { mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  cleanupTransferPartFile,
  prepareDownloadPartFile,
  unregisterMissingTransferPartFile,
  type DownloadPartialRegistry,
} from "./operationQueueDownloadPartFiles.js";

vi.mock("node:crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:crypto")>();
  return { ...actual, randomUUID: vi.fn<typeof crypto.randomUUID>(actual.randomUUID) };
});

const identity = { etag: '"etag"', contentLength: 5 };

async function createPart(
  finalPath: string,
  contents: string,
  partialRegistry?: DownloadPartialRegistry,
) {
  const result = await prepareDownloadPartFile({
    finalPath,
    currentResumeIdentity: identity,
    partialRegistry,
  });
  await result.handle.writeFile(contents);
  await result.handle.close();
  return result.ownedPart;
}

describe("operationQueueDownloadPartFiles", () => {
  it("resumes a same-session owned part when the remote identity is unchanged", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-part-resume-"));
    try {
      const finalPath = join(root, "object.txt");
      const partialRegistry = makePartialRegistry();
      const ownedPart = await createPart(finalPath, "he", partialRegistry);
      const result = await prepareDownloadPartFile({
        finalPath,
        ownedPart,
        previousResumeIdentity: identity,
        currentResumeIdentity: identity,
        partialRegistry,
      });
      await result.handle.close();

      expect(result).toEqual(
        expect.objectContaining({ partPath: ownedPart.path, ownedPart, bytesDone: 2 }),
      );
      await expect(readFile(ownedPart.path, "utf8")).resolves.toBe("he");
      expect(partialRegistry.register).toHaveBeenCalledWith(ownedPart);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("preserves an unrelated regular sibling before a fresh download", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-part-unowned-"));
    try {
      const finalPath = join(root, "object.txt");
      await writeFile(`${finalPath}.part`, "unrelated");
      const result = await prepareDownloadPartFile({ finalPath, currentResumeIdentity: identity });
      await result.handle.close();

      expect(result.partPath).not.toBe(`${finalPath}.part`);
      expect(result.bytesDone).toBe(0);
      await expect(readFile(result.partPath, "utf8")).resolves.toBe("");
      await expect(readFile(`${finalPath}.part`, "utf8")).resolves.toBe("unrelated");
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("allocates distinct exclusive staging files for the same destination", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-part-exclusive-"));
    try {
      const finalPath = join(root, "object.txt");
      const [first, second] = await Promise.all([
        prepareDownloadPartFile({ finalPath, currentResumeIdentity: identity }),
        prepareDownloadPartFile({ finalPath, currentResumeIdentity: identity }),
      ]);
      await first.handle.writeFile("first");
      await second.handle.writeFile("second");
      await Promise.all([first.handle.close(), second.handle.close()]);

      expect(first.partPath).not.toBe(second.partPath);
      await expect(readFile(first.partPath, "utf8")).resolves.toBe("first");
      await expect(readFile(second.partPath, "utf8")).resolves.toBe("second");
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("retains an absolute ownership path for relative download destinations", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-part-relative-"));
    try {
      const finalPath = relative(process.cwd(), join(root, "object.txt"));
      const partialRegistry = makePartialRegistry();
      const result = await prepareDownloadPartFile({
        finalPath,
        currentResumeIdentity: identity,
        partialRegistry,
      });
      await result.handle.close();

      expect(isAbsolute(result.ownedPart.path)).toBe(true);
      expect(dirname(result.ownedPart.path)).toBe(root);
      expect(partialRegistry.register).toHaveBeenCalledWith(result.ownedPart);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("never claims an existing file when the generated staging name collides", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-part-collision-"));
    const uuid = "00000000-0000-4000-8000-000000000000";
    const randomUUID = vi.mocked(crypto.randomUUID).mockReturnValueOnce(uuid);
    try {
      const path = join(root, `.bucky-download-${uuid}.part`);
      await writeFile(path, "unrelated");
      const partialRegistry = makePartialRegistry();

      await expect(
        prepareDownloadPartFile({
          finalPath: join(root, "object.txt"),
          currentResumeIdentity: identity,
          partialRegistry,
        }),
      ).rejects.toMatchObject({ code: "EEXIST" });

      expect(await readFile(path, "utf8")).toBe("unrelated");
      expect(partialRegistry.register).not.toHaveBeenCalled();
    } finally {
      randomUUID.mockReset();
      await rm(root, { force: true, recursive: true });
    }
  });

  it.each([
    { contents: "hello", previousResumeIdentity: identity },
    { contents: "he", previousResumeIdentity: undefined },
    { contents: "he", previousResumeIdentity: { ...identity, etag: '"old"' } },
  ])(
    "starts over only for its owned stale or complete part: $contents",
    async ({ contents, previousResumeIdentity }) => {
      const root = await mkdtemp(join(tmpdir(), "bucky-download-part-stale-"));
      try {
        const finalPath = join(root, "object.txt");
        const ownedPart = await createPart(finalPath, contents);
        const result = await prepareDownloadPartFile({
          finalPath,
          ownedPart,
          previousResumeIdentity,
          currentResumeIdentity: identity,
        });
        await result.handle.close();

        expect(result.bytesDone).toBe(0);
        await expect(readFile(result.partPath, "utf8")).resolves.toBe("");
      } finally {
        await rm(root, { force: true, recursive: true });
      }
    },
  );

  it("preserves an unrelated directory at the old part path", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-part-nonfile-"));
    try {
      const finalPath = join(root, "object.txt");
      await mkdir(`${finalPath}.part`);
      const result = await prepareDownloadPartFile({ finalPath, currentResumeIdentity: identity });
      await result.handle.close();

      expect((await stat(`${finalPath}.part`)).isDirectory()).toBe(true);
      expect(result.partPath).not.toBe(`${finalPath}.part`);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("does not resume or remove a different file replacing its registered path", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-part-replaced-"));
    try {
      const finalPath = join(root, "object.txt");
      const partialRegistry = makePartialRegistry();
      const ownedPart = await createPart(finalPath, "he", partialRegistry);
      await rename(ownedPart.path, join(root, "original"));
      await writeFile(ownedPart.path, "unrelated");

      const result = await prepareDownloadPartFile({
        finalPath,
        ownedPart,
        previousResumeIdentity: identity,
        currentResumeIdentity: identity,
        partialRegistry,
      });
      await result.handle.close();

      expect(result.bytesDone).toBe(0);
      expect(result.partPath).not.toBe(ownedPart.path);
      expect(await cleanupTransferPartFile(partialRegistry, ownedPart)).toBe(false);
      await expect(readFile(ownedPart.path, "utf8")).resolves.toBe("unrelated");
      await expect(readFile(join(root, "original"), "utf8")).resolves.toBe("he");
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("cleans owned canceled parts and unregisters missing failed parts", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-download-part-cleanup-"));
    try {
      const finalPath = join(root, "object.txt");
      const partialRegistry = makePartialRegistry();
      const ownedPart = await createPart(finalPath, "partial", partialRegistry);
      await writeFile(`${finalPath}.part`, "unrelated");

      expect(await cleanupTransferPartFile(partialRegistry, ownedPart)).toBe(true);
      await expect(stat(ownedPart.path)).rejects.toMatchObject({ code: "ENOENT" });
      await expect(readFile(`${finalPath}.part`, "utf8")).resolves.toBe("unrelated");
      expect(partialRegistry.unregister).toHaveBeenCalledWith(
        expect.objectContaining({ path: ownedPart.path }),
      );

      await unregisterMissingTransferPartFile(partialRegistry, ownedPart);
      expect(partialRegistry.unregister).toHaveBeenCalledTimes(2);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});

function makePartialRegistry(): DownloadPartialRegistry {
  return { register: vi.fn(async () => undefined), unregister: vi.fn(async () => undefined) };
}
