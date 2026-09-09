/* oxlint-disable vitest/require-mock-type-parameters */
import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OperationQueue } from "./operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  connectionId,
  makeAdapter,
  makeLogger,
  makePartialRegistry,
  waitForCondition,
  waitForReport,
} from "./operationQueueDownloadTestHarness.js";

type SendMock = ReturnType<typeof vi.fn>;

const helloEtag = '"5d41402abc4b2a76b9719d911017c592"';

let root: string;

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "bucky-download-local-targets-")));
});

afterEach(async () => {
  await rm(root, { force: true, recursive: true });
});

function headResponse(etag?: string): Record<string, unknown> {
  return etag ? { ContentLength: 5, ETag: etag } : { ContentLength: 5 };
}

function bodyResponse(text = "hello"): Record<string, unknown> {
  return { Body: Readable.from([text]) };
}

function makeQueue(
  responses: unknown[],
  registry?: ReturnType<typeof makePartialRegistry>,
): { queue: OperationQueue; send: SendMock } {
  const send = vi.fn();
  for (const response of responses) {
    send.mockResolvedValueOnce(response);
  }
  const adapter = makeAdapter({
    bundle: vi.fn(async () => ({
      client: { send },
      connection: {},
      secret: {},
    })) as unknown as S3Adapter["bundle"],
  });
  return { queue: new OperationQueue(adapter, makeLogger(), registry), send };
}

describe("operationQueue download local targets operation", () => {
  it.each(["skip", "rename", "overwrite"] as const)(
    "preserves an unrelated part sibling under %s policy",
    async (conflictPolicy) => {
      await writeFile(join(root, "file.txt.part"), "unrelated");
      const { queue } = makeQueue([headResponse(), bodyResponse()]);
      const report = await queue.startDownload({
        connectionId,
        bucket: "bucket",
        keys: ["file.txt"],
        prefixes: [],
        destination: root,
        conflictPolicy,
      });
      await waitForReport(queue, report.id);

      expect(queue.transfers[0]?.status).toBe("succeeded");
      expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
      expect(await readFile(join(root, "file.txt.part"), "utf8")).toBe("unrelated");
    },
  );

  it("downloads an object and its part-named sibling concurrently without sharing staging files", async () => {
    const send = vi.fn(
      async (command: { constructor: { name: string }; input: { Key: string } }) => {
        const contents = command.input.Key === "file.txt" ? "hello" : "other";
        return command.constructor.name === "HeadObjectCommand"
          ? headResponse()
          : bodyResponse(contents);
      },
    );
    const adapter = makeAdapter({
      bundle: vi.fn(async () => ({
        client: { send },
        connection: {},
        secret: {},
      })) as unknown as S3Adapter["bundle"],
    });
    const queue = new OperationQueue(adapter, makeLogger());
    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["file.txt", "file.txt.part"],
      prefixes: [],
      destination: root,
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);

    expect(queue.transfers.map((transfer) => transfer.status)).toEqual(["succeeded", "succeeded"]);
    expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
    expect(await readFile(join(root, "file.txt.part"), "utf8")).toBe("other");
    expect((await readdir(root)).sort()).toEqual(["file.txt", "file.txt.part"]);
  });

  it.each([
    {
      conflictPolicy: "overwrite" as const,
      expectedStatus: "succeeded",
      expectedContent: "later",
      expectedGets: 2,
    },
    {
      conflictPolicy: "rename" as const,
      expectedStatus: "succeeded",
      expectedContent: "first",
      expectedGets: 2,
    },
    {
      conflictPolicy: "skip" as const,
      expectedStatus: "skipped",
      expectedContent: "first",
      expectedGets: 1,
    },
    {
      conflictPolicy: "cancel" as const,
      expectedStatus: "canceled",
      expectedContent: "first",
      expectedGets: 1,
    },
    {
      conflictPolicy: "ask" as const,
      expectedStatus: "failed",
      expectedContent: "first",
      expectedGets: 1,
    },
  ])(
    "coordinates overlapping downloads under $conflictPolicy policy",
    async ({ conflictPolicy, expectedStatus, expectedContent, expectedGets }) => {
      const release = Promise.withResolvers<void>();
      const destination = join(root, "shared.txt");
      const getKeys: string[] = [];
      const send = vi.fn(
        async (command: { constructor: { name: string }; input: { Key: string } }) => {
          if (command.constructor.name === "HeadObjectCommand") return headResponse();
          getKeys.push(command.input.Key);
          if (command.input.Key === "first.txt") await release.promise;
          return bodyResponse(command.input.Key === "first.txt" ? "first" : "later");
        },
      );
      const adapter = makeAdapter({
        bundle: vi.fn(async () => ({
          client: { send },
          connection: {},
          secret: {},
        })) as unknown as S3Adapter["bundle"],
      });
      const queue = new OperationQueue(adapter, makeLogger());
      try {
        const first = await queue.startDownload({
          connectionId,
          bucket: "bucket",
          keys: ["first.txt"],
          prefixes: [],
          destination,
          destinationKind: "file",
          conflictPolicy: "overwrite",
        });
        await waitForCondition(() => getKeys.length === 1);
        const second = await queue.startDownload({
          connectionId,
          bucket: "bucket",
          keys: ["second.txt"],
          prefixes: [],
          destination,
          destinationKind: "file",
          conflictPolicy,
        });
        await waitForCondition(
          () =>
            send.mock.calls.filter(([command]) => command.constructor.name === "HeadObjectCommand")
              .length === 2,
        );
        if (conflictPolicy !== "overwrite") await waitForReport(queue, second.id);
        expect(getKeys).toHaveLength(conflictPolicy === "rename" ? 2 : 1);
        release.resolve();
        await Promise.all([waitForReport(queue, first.id), waitForReport(queue, second.id)]);

        expect(queue.transfers.find((transfer) => transfer.key === "first.txt")?.status).toBe(
          "succeeded",
        );
        expect(queue.transfers.find((transfer) => transfer.key === "second.txt")?.status).toBe(
          expectedStatus,
        );
        expect(getKeys).toHaveLength(expectedGets);
        expect(await readFile(destination, "utf8")).toBe(expectedContent);
        const renamedContents =
          conflictPolicy === "rename"
            ? await readFile(join(root, "shared (1).txt"), "utf8")
            : undefined;
        expect(renamedContents).toBe(conflictPolicy === "rename" ? "later" : undefined);
        expect((await readdir(root)).sort()).toEqual(
          conflictPolicy === "rename" ? ["shared (1).txt", "shared.txt"] : ["shared.txt"],
        );
      } finally {
        release.resolve();
        await queue.shutdown();
      }
    },
  );

  it("preserves exact download destination paths with edge spaces", async () => {
    const destination = join(root, " downloads ");
    const { queue } = makeQueue([headResponse(), bodyResponse()]);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["file.txt"],
      prefixes: [],
      destination,
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);

    expect(await readFile(join(destination, "file.txt"), "utf8")).toBe("hello");
    await expect(stat(join(root, " downloads", "file.txt"))).rejects.toThrow("ENOENT");
    expect(queue.transfers[0]).toEqual(
      expect.objectContaining({
        destination: join(destination, "file.txt"),
        status: "succeeded",
      }),
    );
  });

  it("downloads a single object to an exact selected file path", async () => {
    const finalPath = join(root, "custom-name.txt");
    const registry = makePartialRegistry();
    const { queue } = makeQueue([headResponse(helloEtag), bodyResponse()], registry);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["folder/hello.txt"],
      prefixes: [],
      destination: finalPath,
      destinationKind: "file",
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);

    expect(await readFile(finalPath, "utf8")).toBe("hello");
    expect(registry.register).toHaveBeenCalledWith(
      expect.objectContaining({ path: expect.any(String), ino: expect.any(String) }),
    );
    expect(queue.transfers[0]).toEqual(
      expect.objectContaining({
        destination: finalPath,
        status: "succeeded",
      }),
    );
  });

  it.each([
    {
      expectedContent: "local",
      expectedDetail: { status: "failed" },
      expectedReport: { status: "failed", failed: 1 },
      expectedSendCalls: 1,
      expectedTransfer: {
        status: "failed",
        message: "Local file already exists and no conflict policy was selected.",
      },
      expectedDestination: undefined,
      name: "ask leaves the local file untouched",
      policy: "ask" as const,
      responses: [headResponse()],
    },
    {
      expectedContent: "hello",
      expectedDetail: { status: "succeeded" },
      expectedReport: { status: "succeeded", succeeded: 1 },
      expectedSendCalls: 2,
      expectedDestination: "file.txt",
      expectedTransfer: { status: "succeeded" },
      name: "overwrite replaces the existing regular file",
      policy: "overwrite" as const,
      responses: [headResponse(), bodyResponse()],
    },
    {
      expectedContent: "local",
      expectedDetail: { status: "skipped", message: "Skipped existing local file." },
      expectedReport: { status: "skipped", summary: expect.stringContaining("1 skipped") },
      expectedSendCalls: 1,
      expectedTransfer: { status: "skipped", message: "Skipped existing local file." },
      expectedDestination: undefined,
      name: "skip reports the existing local file as skipped",
      policy: "skip" as const,
      responses: [headResponse()],
    },
    {
      expectedContent: "local",
      expectedDetail: {
        status: "canceled",
        message: "Canceled because the local file already exists.",
      },
      expectedReport: { status: "canceled", summary: expect.stringContaining("1 canceled") },
      expectedSendCalls: 1,
      expectedTransfer: {
        status: "canceled",
        message: "Canceled because the local file already exists.",
      },
      expectedDestination: undefined,
      name: "cancel reports the existing local file as canceled",
      policy: "cancel" as const,
      responses: [headResponse()],
    },
  ])("$name", async (row) => {
    await writeFile(join(root, "file.txt"), "local");
    const { queue, send } = makeQueue(row.responses);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["file.txt"],
      prefixes: [],
      destination: root,
      conflictPolicy: row.policy,
    });
    await waitForReport(queue, report.id);

    expect(await readFile(join(root, "file.txt"), "utf8")).toBe(row.expectedContent);
    expect(send).toHaveBeenCalledTimes(row.expectedSendCalls);
    expect(queue.transfers[0]).toEqual(expect.objectContaining(row.expectedTransfer));
    expect(queue.transfers[0]?.destination).toBe(
      row.expectedDestination && join(root, row.expectedDestination),
    );
    expect(queue.reports[0]).toEqual(expect.objectContaining(row.expectedReport));
    expect(queue.reports[0]?.details[0]).toEqual(expect.objectContaining(row.expectedDetail));
  });

  it("records the renamed destination when local conflicts are renamed", async () => {
    await writeFile(join(root, "file.txt"), "local");
    await writeFile(join(root, "file (1).txt"), "existing");
    const { queue } = makeQueue([headResponse(helloEtag), bodyResponse()]);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["file.txt"],
      prefixes: [],
      destination: root,
      conflictPolicy: "rename",
    });
    await waitForReport(queue, report.id);

    expect(await readFile(join(root, "file.txt"), "utf8")).toBe("local");
    expect(await readFile(join(root, "file (1).txt"), "utf8")).toBe("existing");
    expect(await readFile(join(root, "file (2).txt"), "utf8")).toBe("hello");
    expect(queue.transfers[0]).toEqual(
      expect.objectContaining({
        destination: join(root, "file (2).txt"),
        status: "succeeded",
      }),
    );
  });

  it.each([
    {
      key: "prefix/NUL.txt",
      localPath: ["_"],
      name: "sanitizes reserved local path names after dropping the parent path",
    },
    {
      key: "prefix/nested/NUL.txt",
      localPath: ["prefix", "nested", "_"],
      name: "sanitizes reserved local path names while keeping the bucket layout",
      pathLayout: "bucket" as const,
    },
    {
      key: "/",
      localPath: ["_"],
      name: "maps separator-only object keys to a safe local placeholder file",
    },
  ])("$name", async (row) => {
    const { queue } = makeQueue([headResponse(helloEtag), bodyResponse()]);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: [row.key],
      prefixes: [],
      destination: root,
      pathLayout: row.pathLayout,
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);

    const expectedPath = join(root, ...row.localPath);
    expect(await readFile(expectedPath, "utf8")).toBe("hello");
    expect(await readdir(dirname(expectedPath))).toEqual([basename(expectedPath)]);
    expect(queue.transfers[0]).toEqual(
      expect.objectContaining({
        destination: expectedPath,
        status: "succeeded",
      }),
    );
  });

  it("fails overwrite downloads before reading the body when the target is a directory", async () => {
    await mkdir(join(root, "file.txt"));
    const { queue, send } = makeQueue([headResponse(), bodyResponse()]);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["file.txt"],
      prefixes: [],
      destination: root,
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);

    expect(send).toHaveBeenCalledTimes(1);
    expect(queue.transfers[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        message: "Local destination already exists and is not a regular file.",
      }),
    );
    expect(queue.reports[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        failed: 1,
      }),
    );
    await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
    await expect(stat(join(root, "file.txt"))).resolves.toEqual(
      expect.objectContaining({
        isDirectory: expect.any(Function),
      }),
    );
  });

  it("rejects descendant directory symlinks before requesting the object body", async () => {
    const destination = join(root, "downloads");
    const outside = join(root, "outside");
    await mkdir(destination);
    await mkdir(outside);
    await symlink(outside, join(destination, "linked"), "dir");
    const readBody = vi.fn(function (this: Readable) {
      this.push("hello");
      this.push(null);
    });
    const { queue, send } = makeQueue([headResponse(), { Body: new Readable({ read: readBody }) }]);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["linked/file.txt"],
      prefixes: [],
      destination,
      pathLayout: "bucket",
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);

    expect(await readdir(outside)).toEqual([]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(readBody).not.toHaveBeenCalled();
    expect(queue.transfers[0]).toEqual(expect.objectContaining({ status: "failed" }));
    expect((await lstat(join(destination, "linked"))).isSymbolicLink()).toBe(true);
  });

  it("does not create missing descendants through an outside symlink when the remote body would fail", async () => {
    const destination = join(root, "downloads");
    const outside = join(root, "outside");
    await mkdir(destination);
    await mkdir(outside);
    await chmod(outside, 0o751);
    const outsideMode = (await stat(outside)).mode;
    await symlink(outside, join(destination, "linked"), "dir");
    const { queue, send } = makeQueue([headResponse()]);
    send.mockRejectedValueOnce(new Error("remote body unavailable"));

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["linked/missing/nested/file.txt"],
      prefixes: [],
      destination,
      pathLayout: "bucket",
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);

    expect(await readdir(outside)).toEqual([]);
    expect((await stat(outside)).mode).toBe(outsideMode);
    expect(send).toHaveBeenCalledTimes(1);
    expect(queue.transfers[0]).toEqual(expect.objectContaining({ status: "failed" }));
  });

  it("preserves outside file content and permissions under overwrite through an ancestor symlink", async () => {
    const destination = join(root, "downloads");
    const outside = join(root, "outside");
    const outsideFile = join(outside, "file.txt");
    await mkdir(destination);
    await mkdir(outside);
    await writeFile(outsideFile, "keep this outside file");
    await chmod(outsideFile, 0o640);
    const outsideMode = (await stat(outside)).mode;
    const outsideFileMode = (await stat(outsideFile)).mode;
    await symlink(outside, join(destination, "linked"), "dir");
    const { queue, send } = makeQueue([headResponse(), bodyResponse()]);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["linked/file.txt"],
      prefixes: [],
      destination,
      pathLayout: "bucket",
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);

    expect(await readFile(outsideFile, "utf8")).toBe("keep this outside file");
    expect((await stat(outsideFile)).mode).toBe(outsideFileMode);
    expect((await stat(outside)).mode).toBe(outsideMode);
    expect(await readdir(outside)).toEqual(["file.txt"]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(queue.transfers[0]).toEqual(expect.objectContaining({ status: "failed" }));
  });

  it("downloads through a deliberately selected root symlink and creates normal descendants", async () => {
    const selectedRoot = join(root, "selected");
    const actualRoot = join(root, "actual");
    await mkdir(actualRoot);
    await symlink(actualRoot, selectedRoot, "dir");
    const { queue } = makeQueue([headResponse(), bodyResponse()]);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["new/nested/file.txt"],
      prefixes: [],
      destination: selectedRoot,
      pathLayout: "bucket",
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);

    expect(await readFile(join(actualRoot, "new", "nested", "file.txt"), "utf8")).toBe("hello");
    expect((await lstat(selectedRoot)).isSymbolicLink()).toBe(true);
    expect(queue.transfers[0]).toEqual(expect.objectContaining({ status: "succeeded" }));
  });

  it("preserves an explicitly selected file path through a parent directory symlink", async () => {
    const selectedRoot = join(root, "selected");
    const actualRoot = join(root, "actual");
    await mkdir(actualRoot);
    await symlink(actualRoot, selectedRoot, "dir");
    const finalPath = join(selectedRoot, "custom-name.txt");
    const { queue } = makeQueue([headResponse(), bodyResponse()]);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["remote/file.txt"],
      prefixes: [],
      destination: finalPath,
      destinationKind: "file",
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);

    expect(await readFile(join(actualRoot, "custom-name.txt"), "utf8")).toBe("hello");
    expect(queue.transfers[0]).toEqual(
      expect.objectContaining({ destination: finalPath, status: "succeeded" }),
    );
  });

  it("treats dangling symlink download targets as existing local conflicts", async () => {
    await symlink("missing-target.txt", join(root, "file.txt"));
    const { queue, send } = makeQueue([headResponse(), bodyResponse()]);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["file.txt"],
      prefixes: [],
      destination: root,
      conflictPolicy: "ask",
    });
    await waitForReport(queue, report.id);

    expect(send).toHaveBeenCalledTimes(1);
    expect(queue.transfers[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        message: "Local file already exists and no conflict policy was selected.",
      }),
    );
    const entry = await lstat(join(root, "file.txt"));
    expect(entry.isSymbolicLink()).toBe(true);
    await expect(stat(join(root, "file.txt.part"))).rejects.toThrow("ENOENT");
  });

  it("preserves an outside file when the final destination is a symlink under overwrite", async () => {
    const destination = join(root, "downloads");
    const outsideFile = join(root, "outside.txt");
    await mkdir(destination);
    await writeFile(outsideFile, "keep this outside file");
    await chmod(outsideFile, 0o640);
    const outsideFileMode = (await stat(outsideFile)).mode;
    const finalPath = join(destination, "file.txt");
    await symlink(outsideFile, finalPath);
    const { queue, send } = makeQueue([headResponse(), bodyResponse()]);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["file.txt"],
      prefixes: [],
      destination,
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);

    expect(await readFile(outsideFile, "utf8")).toBe("keep this outside file");
    expect((await stat(outsideFile)).mode).toBe(outsideFileMode);
    expect((await lstat(finalPath)).isSymbolicLink()).toBe(true);
    expect(await readdir(destination)).toEqual(["file.txt"]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(queue.transfers[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        message: "Local destination already exists and is not a regular file.",
      }),
    );
  });

  it("preserves an unrelated symlink at the legacy part path", async () => {
    await symlink("outside.txt", join(root, "file.txt.part"));
    const { queue, send } = makeQueue([headResponse(), bodyResponse()]);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: ["file.txt"],
      prefixes: [],
      destination: root,
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);

    expect(send).toHaveBeenCalledTimes(2);
    expect(queue.transfers[0]).toEqual(
      expect.objectContaining({
        status: "succeeded",
      }),
    );
    const partEntry = await lstat(join(root, "file.txt.part"));
    expect(partEntry.isSymbolicLink()).toBe(true);
    await expect(stat(join(root, "outside.txt"))).rejects.toThrow("ENOENT");
    expect(await readFile(join(root, "file.txt"), "utf8")).toBe("hello");
  });

  it("fails closed on local path probe errors before reading the body", async () => {
    const longName = "a".repeat(300);
    const { queue, send } = makeQueue([headResponse(), bodyResponse()]);

    const report = await queue.startDownload({
      connectionId,
      bucket: "bucket",
      keys: [longName],
      prefixes: [],
      destination: root,
      conflictPolicy: "overwrite",
    });
    await waitForReport(queue, report.id);

    expect(send).toHaveBeenCalledTimes(1);
    expect(queue.transfers[0]).toEqual(
      expect.objectContaining({
        status: "failed",
        message: expect.stringContaining("ENAMETOOLONG"),
      }),
    );
    await expect(stat(join(root, `${longName}.part`))).rejects.toThrow("ENAMETOOLONG");
  });
});
