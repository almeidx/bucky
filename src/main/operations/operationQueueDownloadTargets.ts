import { basename, dirname, extname, join, resolve } from "node:path";
import { localRelativePathForKey } from "../../shared/modelLocalPaths.js";
import type { DownloadRequest } from "../../shared/types.js";
import { lstatIfExists } from "../storage/fsErrors.js";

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
      const target = await resolveTarget(input, (path) => reservations.has(resolve(path)));
      input.signal.throwIfAborted();
      if (target.status !== "download") {
        return target;
      }
      const reservationPath = resolve(target.path);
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
): Promise<DownloadTargetResolution> {
  return resolveTarget({
    destinationRoot,
    key,
    stripPrefix,
    policy,
    destinationKind,
    preferredPath,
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
  }: DownloadTargetInput,
  isReserved: (path: string) => boolean = () => false,
): Promise<DownloadTargetResolution> {
  const parts = localRelativePathForKey(key, stripPrefix);
  const basePath = destinationKind === "file" ? destinationRoot : join(destinationRoot, ...parts);
  if (preferredPath && !isReserved(preferredPath) && !(await pathExists(preferredPath))) {
    return { status: "download", path: preferredPath };
  }
  const existing = await lstatIfExists(basePath);
  if (!existing && !isReserved(basePath)) {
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
    if (!isReserved(renamed) && !(await pathExists(renamed))) {
      return { status: "download", path: renamed };
    }
  }
  throw new Error("Could not find a non-conflicting local file name.");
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
