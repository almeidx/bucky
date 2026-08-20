import { validateObjectTags } from "../../shared/modelMetadata.js";
import type { OperationReport } from "../../shared/types.js";
import {
  createSingleObjectOperationHost,
  type OperationQueueHostContext,
} from "./operationQueueHosts.js";
import {
  normalizeMetadataRewriteInput,
  normalizeTagEditInput,
} from "./operationQueueMutationInputs.js";
import { runSingleObjectOperation } from "./operationQueueSimpleRunner.js";

export async function startTagEditOperation(
  ctx: OperationQueueHostContext,
  input: unknown,
): Promise<OperationReport> {
  const normalized = normalizeTagEditInput(input);
  const warnings = validateObjectTags(normalized.tags);
  if (warnings.length > 0) {
    throw new Error(warnings.join(" "));
  }
  const report = ctx.createReport("tag-edit", "Tag edit queued.");
  ctx.operationContexts.set(report.id, { kind: "tag-edit", input: normalized });
  void runSingleObjectOperation(createSingleObjectOperationHost(ctx), {
    report,
    connectionId: normalized.connectionId,
    key: normalized.key,
    run: async (signal) => {
      await ctx.adapter.putTags(
        normalized.connectionId,
        normalized.bucket,
        normalized.key,
        normalized.tags,
        {
          abortSignal: signal,
        },
      );
      return "Tags updated.";
    },
  });
  return structuredClone(report);
}

export async function startMetadataRewriteOperation(
  ctx: OperationQueueHostContext,
  input: unknown,
): Promise<OperationReport> {
  const normalized = normalizeMetadataRewriteInput(input);
  const report = ctx.createReport("metadata-rewrite", "Metadata rewrite queued.");
  ctx.operationContexts.set(report.id, { kind: "metadata-rewrite", input: normalized });
  void runSingleObjectOperation(createSingleObjectOperationHost(ctx), {
    report,
    connectionId: normalized.connectionId,
    key: normalized.key,
    run: async (signal) => {
      await ctx.adapter.rewriteMetadata({ ...normalized, abortSignal: signal });
      return "Metadata rewritten server-side.";
    },
  });
  return structuredClone(report);
}
