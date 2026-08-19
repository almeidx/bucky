import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AppPaths } from "../app/paths.js";
import type { OperationId, OperationReport } from "../../shared/types.js";

export async function tempPaths(): Promise<{ root: string; paths: AppPaths }> {
  const root = await mkdtemp(join(tmpdir(), "bucky-state-"));
  const paths: AppPaths = {
    configDir: root,
    stateDir: root,
    logDir: root,
    tempDir: root,
    configFile: join(root, "config.toml"),
    stateFile: join(root, "state.json"),
    partialRegistryFile: join(root, "partials.json"),
  };
  return { root, paths };
}

export function makeReport(id: string, status: OperationReport["status"]): OperationReport {
  return {
    id: id as OperationId,
    kind: "download",
    status,
    createdAt: "2026-06-06T00:00:00.000Z",
    updatedAt: "2026-06-06T00:00:01.000Z",
    summary: `${id} ${status}`,
    itemCount: 0,
    succeeded: status === "succeeded" ? 1 : 0,
    failed: status === "failed" ? 1 : 0,
    canceled: status === "canceled" ? 1 : 0,
    details: [],
  };
}
