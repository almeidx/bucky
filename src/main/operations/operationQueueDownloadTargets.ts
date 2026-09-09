import { basename, dirname, extname, join, resolve } from "node:path";
import { realpath } from "node:fs/promises";
import { localRelativePathForKey } from "../../shared/modelLocalPaths.js";
import type { DownloadRequest } from "../../shared/types.js";
import { isMissingFileError, lstatIfExists } from "../storage/fsErrors.js";
import { DownloadDirectory, DownloadDirectoryGuard } from "./operationQueueDownloadDirectory.js";

export type DownloadTargetResolution =
  | { status: "download"; path: string }
  | { status: "skip"; message: string }
  | { status: "cancel"; message: string };

export type DownloadTargetReservation =
  | { status: "download"; path: string; release: () => void }
  | Exclude<DownloadTargetResolution, { status: "download" }>;

interface DownloadTargetInput {
  destinationRoot: string;
  key: string;
  stripPrefix: string;
  policy: DownloadRequest["conflictPolicy"];
  destinationKind: NonNullable<DownloadRequest["destinationKind"]>;
  preferredPath?: string;
  directoryGuard?: DownloadDirectoryGuard;
}

// All queue hosts in this process share target ownership, including while no
// final file exists yet. Never keep the resolution lock while waiting for an owner.
const reservations = new Map<string, Promise<void>>();
let pendingResolution = Promise.resolve();

export async function reserveDownloadTarget(
  input: DownloadTargetInput & { signal: AbortSignal },
): Promise<DownloadTargetReservation> {
  while (true) {
    input.signal.throwIfAborted();
    const previousResolution = pendingResolution;
    const resolutionDone = Promise.withResolvers<void>();
    pendingResolution = resolutionDone.promise;
    let owner: Promise<void> | undefined;
    try {
      await previousResolution;
      input.signal.throwIfAborted();
      const target = await resolveTarget(input, async (path) =>
        reservations.has(await canonicalReservationPath(path)),
      );
      input.signal.throwIfAborted();
      if (target.status !== "download") {
        return target;
      }
      const reservationPath = await canonicalReservationPath(target.path);
      input.signal.throwIfAborted();
      owner = reservations.get(reservationPath);
      if (!owner) {
        const released = Promise.withResolvers<void>();
        reservations.set(reservationPath, released.promise);
        let active = true;
        return {
          ...target,
          release: () => {
            if (!active) return;
            active = false;
            reservations.delete(reservationPath);
            released.resolve();
          },
        };
      }
    } finally {
      resolutionDone.resolve();
    }
    await waitForOwner(owner, input.signal);
  }
}

export async function resolveDownloadTarget(
  destinationRoot: string,
  key: string,
  stripPrefix: string,
  policy: DownloadRequest["conflictPolicy"],
  destinationKind: NonNullable<DownloadRequest["destinationKind"]>,
  preferredPath?: string,
  directoryGuard?: DownloadDirectoryGuard,
): Promise<DownloadTargetResolution> {
  return resolveTarget({
    destinationRoot,
    key,
    stripPrefix,
    policy,
    destinationKind,
    preferredPath,
    directoryGuard,
  });
}

async function resolveTarget(
  {
    destinationRoot,
    key,
    stripPrefix,
    policy,
    destinationKind,
    preferredPath,
    directoryGuard,
  }: DownloadTargetInput,
  isReserved: (path: string) => Promise<boolean> = async () => false,
): Promise<DownloadTargetResolution> {
  const parts = localRelativePathForKey(key, stripPrefix);
  const guard =
    destinationKind === "file"
      ? undefined
      : (directoryGuard ?? new DownloadDirectoryGuard(new DownloadDirectory(destinationRoot)));
  let basePath = destinationKind === "file" ? destinationRoot : join(destinationRoot, ...parts);
  if (guard) {
    basePath = await guard.resolvePath(basePath);
    await guard.validate(basePath);
    if (preferredPath) {
      preferredPath = await guard.resolvePath(preferredPath, true);
      await guard.validate(preferredPath);
    }
  }
  if (preferredPath && !(await isReserved(preferredPath)) && !(await pathExists(preferredPath))) {
    return { status: "download", path: preferredPath };
  }
  const existing = await lstatIfExists(basePath);
  if (!existing && !(await isReserved(basePath))) {
    return { status: "download", path: basePath };
  }
  if (policy === "overwrite") {
    if (existing && !existing.isFile()) {
      throw new Error("Local destination already exists and is not a regular file.");
    }
    return { status: "download", path: basePath };
  }
  if (policy === "ask") {
    throw new Error("Local file already exists and no conflict policy was selected.");
  }
  if (policy === "skip") {
    return { status: "skip", message: "Skipped existing local file." };
  }
  if (policy === "cancel") {
    return { status: "cancel", message: "Canceled because the local file already exists." };
  }
  for (let index = 1; index < 10_000; index += 1) {
    const renamed = localConflictRenamePath(basePath, index);
    if (!(await isReserved(renamed)) && !(await pathExists(renamed))) {
      return { status: "download", path: renamed };
    }
  }
  throw new Error("Could not find a non-conflicting local file name.");
}

async function canonicalReservationPath(path: string): Promise<string> {
  let parent = dirname(resolve(path));
  const segments = [basename(path)];
  while (true) {
    try {
      // Resolve parent aliases, including explicitly selected file parents. Do
      // not follow a final-entry symlink or create directories while reserving.
      return join(await realpath(parent), ...segments);
    } catch (error) {
      if (!isMissingFileError(error) || parent === dirname(parent)) {
        throw error;
      }
      segments.unshift(basename(parent));
      parent = dirname(parent);
    }
  }
}

async function waitForOwner(owner: Promise<void>, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  const aborted = Promise.withResolvers<never>();
  const onAbort = () => aborted.reject(signal.reason);
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    await Promise.race([owner, aborted.promise]);
    signal.throwIfAborted();
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

async function pathExists(path: string): Promise<boolean> {
  return lstatIfExists(path).then((entry) => Boolean(entry));
}

function localConflictRenamePath(basePath: string, index: number): string {
  const directory = dirname(basePath);
  const name = basename(basePath);
  const extension = extname(name);
  const stem = extension ? name.slice(0, -extension.length) : name;
  return join(directory, stem + " (" + index + ")" + extension);
}
