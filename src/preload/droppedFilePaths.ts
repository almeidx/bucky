import { webUtils } from "electron";
import type { LocalUploadEntry } from "../shared/types.js";

type DroppedEntry = DroppedDirectoryEntry | DroppedFileEntry;

interface DroppedDirectoryEntry {
	readonly fullPath?: string;
	readonly isDirectory: true;
	readonly isFile: false;
	readonly name: string;
	createReader: () => {
		readEntries: (success: (entries: DroppedEntry[]) => void, failure?: (error: unknown) => void) => void;
	};
}

interface DroppedFileEntry {
	readonly fullPath?: string;
	readonly isDirectory: false;
	readonly isFile: true;
	readonly name: string;
	file: (success: (file: File) => void, failure?: (error: unknown) => void) => void;
}

export async function droppedFilePaths(files: File[], items: DataTransferItem[] = []): Promise<LocalUploadEntry[]> {
	const filePaths = new Set<string>();
	const discoveredDirectoryPaths: string[] = [];
	const addFile = (file: File | null | undefined, blockedDirectories: Set<string>): void => {
		if (!file) {
			return;
		}
		const path = droppedFilePath(file);
		if (path && !isPathUnderAnyDirectory(path, blockedDirectories)) {
			filePaths.add(path);
		}
	};

	for (const item of items) {
		if (item.kind !== "file") {
			continue;
		}
		const entry = droppedEntryForItem(item);
		if (!entry?.isDirectory) {
			continue;
		}
		const directoryPath = await droppedDirectoryPath(entry, item);
		if (directoryPath) {
			discoveredDirectoryPaths.push(directoryPath);
		}
	}
	const directoryPaths = minimalDirectoryPaths(discoveredDirectoryPaths);
	files.forEach((file) => addFile(file, directoryPaths));
	for (const item of items) {
		if (item.kind !== "file") {
			continue;
		}
		const entry = droppedEntryForItem(item);
		if (entry?.isDirectory) {
			continue;
		}
		if (entry?.isFile) {
			addFile(await droppedEntryFile(entry), directoryPaths);
		} else {
			addFile(item.getAsFile(), directoryPaths);
		}
	}
	return [
		...Array.from(directoryPaths, (path) => ({ path, kind: "directory" as const })),
		...Array.from(filePaths, (path) => ({ path, kind: "file" as const })),
	];
}

function minimalDirectoryPaths(paths: string[]): Set<string> {
	const byNormalizedPath = new Map<string, string>();
	for (const path of paths) {
		const normalizedPath = normalizeLocalPath(path);
		if (!byNormalizedPath.has(normalizedPath)) {
			byNormalizedPath.set(normalizedPath, path);
		}
	}
	const uniquePaths = Array.from(byNormalizedPath.values());
	return new Set(
		uniquePaths.filter(
			(path) =>
				!uniquePaths.some((candidate) => candidate !== path && isPathUnderAnyDirectory(path, new Set([candidate]))),
		),
	);
}

function isPathUnderAnyDirectory(path: string, directories: Set<string>): boolean {
	const normalizedPath = normalizeLocalPath(path);
	for (const directory of directories) {
		const normalizedDirectory = normalizeLocalPath(directory);
		if (normalizedPath === normalizedDirectory || normalizedPath.startsWith(`${normalizedDirectory}/`)) {
			return true;
		}
	}
	return false;
}

function normalizeLocalPath(path: string): string {
	return path.replace(/\\/gu, "/").replace(/\/+$/u, "");
}

function droppedFilePath(file: File): string | undefined {
	try {
		const path = webUtils.getPathForFile(file);
		return path ? path : undefined;
	} catch {
		return undefined;
	}
}

function droppedEntryForItem(item: DataTransferItem): DroppedEntry | undefined {
	const rawEntry: unknown = item.webkitGetAsEntry?.();
	return isDroppedDirectoryEntry(rawEntry) || isDroppedFileEntry(rawEntry) ? rawEntry : undefined;
}

function isDroppedDirectoryEntry(value: unknown): value is DroppedDirectoryEntry {
	return (
		isObjectLike(value) &&
		value.isDirectory === true &&
		value.isFile === false &&
		typeof value.name === "string" &&
		typeof value.createReader === "function"
	);
}

function isDroppedFileEntry(value: unknown): value is DroppedFileEntry {
	return (
		isObjectLike(value) &&
		value.isDirectory === false &&
		value.isFile === true &&
		typeof value.name === "string" &&
		typeof value.file === "function"
	);
}

// Deliberately looser than shared/guards.ts isRecord: DataTransfer entries arrive as
// array-like objects, so arrays must pass.
function isObjectLike(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

async function droppedEntryFile(entry: DroppedFileEntry): Promise<File | undefined> {
	const { promise, resolve } = Promise.withResolvers<File | undefined>();
	entry.file(resolve, () => resolve(undefined));
	return promise;
}

async function droppedDirectoryPath(entry: DroppedDirectoryEntry, item: DataTransferItem): Promise<string | undefined> {
	const directFile = item.getAsFile();
	const directPath = directFile ? droppedFilePath(directFile) : undefined;
	if (directPath) {
		return directPath;
	}
	const descendant = await firstLocalFileDescendant(entry);
	if (!descendant) {
		return undefined;
	}
	const relative = entryPathRelativeToDirectory(entry, descendant.entry);
	if (relative) {
		return parentPath(descendant.path, relative.split("/").filter(Boolean).length);
	}
	return pathThroughNamedDirectory(descendant.path, entry.name);
}

async function firstLocalFileDescendant(
	entry: DroppedDirectoryEntry,
): Promise<{ entry: DroppedFileEntry; path: string } | undefined> {
	for (const child of await readDroppedDirectory(entry)) {
		if (child.isFile) {
			const file = await droppedEntryFile(child);
			const path = file ? droppedFilePath(file) : undefined;
			if (path) {
				return { entry: child, path };
			}
			continue;
		}
		const descendant = await firstLocalFileDescendant(child);
		if (descendant) {
			return descendant;
		}
	}
	return undefined;
}

async function readDroppedDirectory(entry: DroppedDirectoryEntry): Promise<DroppedEntry[]> {
	const reader = entry.createReader();
	const entries: DroppedEntry[] = [];
	for (;;) {
		const { promise, resolve } = Promise.withResolvers<DroppedEntry[]>();
		reader.readEntries(resolve, () => resolve([]));
		const batch = await promise;
		if (batch.length === 0) {
			return entries;
		}
		entries.push(...batch);
	}
}

function entryPathRelativeToDirectory(
	directory: DroppedDirectoryEntry,
	descendant: DroppedFileEntry,
): string | undefined {
	const directoryPath = normalizeEntryPath(directory.fullPath);
	const descendantPath = normalizeEntryPath(descendant.fullPath);
	if (!directoryPath || !descendantPath) {
		return undefined;
	}
	const prefix = `${directoryPath}/`;
	return descendantPath.startsWith(prefix) ? descendantPath.slice(prefix.length) : undefined;
}

function normalizeEntryPath(path: string | undefined): string | undefined {
	const normalized = path?.replace(/\\/gu, "/").replace(/^\/+|\/+$/gu, "");
	return normalized || undefined;
}

function parentPath(path: string, levels: number): string | undefined {
	let current = path.replace(/[/\\]+$/u, "");
	for (let index = 0; index < levels; index += 1) {
		const separator = Math.max(current.lastIndexOf("/"), current.lastIndexOf("\\"));
		if (separator <= 0) {
			return undefined;
		}
		current = current.slice(0, separator);
	}
	return current || undefined;
}

function pathThroughNamedDirectory(path: string, directoryName: string): string | undefined {
	if (!directoryName) {
		return undefined;
	}
	const normalizedPath = path.replace(/\\/gu, "/");
	const parts = normalizedPath.split("/");
	const directoryIndex = parts.lastIndexOf(directoryName);
	if (directoryIndex === -1) {
		return undefined;
	}
	const prefix = normalizedPath.startsWith("/") ? "/" : "";
	return `${prefix}${parts
		.slice(0, directoryIndex + 1)
		.filter(Boolean)
		.join("/")}`;
}
