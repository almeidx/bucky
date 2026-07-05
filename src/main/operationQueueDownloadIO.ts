import { createWriteStream } from "node:fs";
import { open } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { bodyToReadable, progressTransform } from "./operationQueueTransferBodyStreams.js";

export async function writeDownloadBodyToPart(input: {
  body: unknown;
  path: string;
  append: boolean;
  signal: AbortSignal;
  onProgress(bytes: number): void;
}): Promise<void> {
  await pipeline(
    await bodyToReadable(input.body),
    progressTransform(input.onProgress),
    createWriteStream(input.path, { flags: input.append ? "a" : "w" }),
    { signal: input.signal },
  );
}

export async function fsyncFile(path: string): Promise<void> {
  const handle = await open(path, "r");
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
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
