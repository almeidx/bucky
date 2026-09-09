import { constants, type BigIntStats } from "node:fs";
import { lstat, open, unlink, type FileHandle } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { isRecord } from "../../shared/guards.js";
import { isMissingFileError } from "./fsErrors.js";

/** Identity captured from an exclusively created staging file, never from a discovered path. */
export interface OwnedPartialFile {
  path: string;
  dev: string;
  ino: string;
  birthtimeNs: string;
}

export function partialFileIdentity(path: string, entry: BigIntStats): OwnedPartialFile {
  return {
    path,
    dev: entry.dev.toString(),
    ino: entry.ino.toString(),
    birthtimeNs: entry.birthtimeNs.toString(),
  };
}

export function isOwnedPartialFile(value: unknown): value is OwnedPartialFile {
  return (
    isRecord(value) &&
    typeof value.path === "string" &&
    isAbsolute(value.path) &&
    [value.dev, value.ino, value.birthtimeNs].every(
      (part) => typeof part === "string" && /^\d+$/.test(part),
    )
  );
}

export function samePartialFileIdentity(left: OwnedPartialFile, right: OwnedPartialFile): boolean {
  return (
    left.path === right.path &&
    left.dev === right.dev &&
    left.ino === right.ino &&
    left.birthtimeNs === right.birthtimeNs
  );
}

function matches(file: OwnedPartialFile, entry: BigIntStats): boolean {
  return entry.isFile() && samePartialFileIdentity(file, partialFileIdentity(file.path, entry));
}

export async function ownsPartialFile(file: OwnedPartialFile): Promise<boolean> {
  const entry = await lstat(file.path, { bigint: true }).catch((error: unknown) => {
    if (isMissingFileError(error)) return undefined;
    throw error;
  });
  return entry !== undefined && matches(file, entry);
}

export async function openOwnedPartialFile(
  file: OwnedPartialFile,
): Promise<FileHandle | undefined> {
  if (!(await ownsPartialFile(file))) return undefined;
  const handle = await open(file.path, constants.O_RDWR | constants.O_NOFOLLOW).catch(
    (error: unknown) => {
      if (isMissingFileError(error) || (isRecord(error) && error.code === "ELOOP"))
        return undefined;
      throw error;
    },
  );
  if (!handle) return undefined;
  try {
    if (matches(file, await handle.stat({ bigint: true })) && (await ownsPartialFile(file)))
      return handle;
  } catch (error) {
    await handle.close();
    throw error;
  }
  await handle.close();
  return undefined;
}

export async function removeOwnedPartialFile(file: OwnedPartialFile): Promise<boolean> {
  if (!(await ownsPartialFile(file))) return false;
  return unlink(file.path).then(
    () => true,
    (error: unknown) => {
      if (isMissingFileError(error)) return false;
      throw error;
    },
  );
}
