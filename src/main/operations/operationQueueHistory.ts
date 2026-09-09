import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, mkdtempSync, existsSync } from "node:fs";
import { createReadStream } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import type { OperationId, OperationDetail, TransferItem } from "../../shared/types.js";
import type { DownloadTransferContext } from "./operationQueueDownloadRunner.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";

interface RetiredDownload {
  transfer: TransferItem;
  context: DownloadTransferContext;
}

/** Session-only retry and cleanup records. No streams or live controllers are serialized. */
export class OperationQueueHistory {
  private directory?: string;

  constructor(private readonly root?: string) {}

  rememberDownload(transfer: TransferItem, context: DownloadTransferContext): void {
    this.append("downloads", {
      transfer,
      context: {
        ...context,
        directory: undefined,
        request: { ...context.request, keys: [], prefixes: [] },
      },
    });
  }

  downloads(): AsyncIterable<RetiredDownload> {
    return this.read<RetiredDownload>("downloads");
  }

  rememberUpload(id: OperationId, item: UploadPlanItem): void {
    this.append(id, item);
  }

  uploads(id: OperationId): AsyncIterable<UploadPlanItem> {
    return this.read<UploadPlanItem>(id, true);
  }

  rememberFailedDetail(id: OperationId, detail: OperationDetail): void {
    this.append(`failed-${id}`, detail);
  }

  failedDetails(id: OperationId): AsyncIterable<OperationDetail> {
    return this.read<OperationDetail>(`failed-${id}`, true);
  }

  private append(key: string, value: unknown): void {
    if (!this.directory) {
      if (this.root) mkdirSync(this.root, { recursive: true, mode: 0o700 });
      this.directory = mkdtempSync(join(this.root ?? tmpdir(), "bucky-transfers-"));
    }
    appendFileSync(this.path(key), `${JSON.stringify(value)}\n`, { mode: 0o600 });
  }

  private path(key: string): string {
    return join(this.directory!, `${createHash("sha256").update(key).digest("hex")}.jsonl`);
  }

  private async *read<T>(key: string, required = false): AsyncGenerator<T> {
    if (!this.directory || !existsSync(this.path(key))) {
      if (required) throw new Error("The operation retry history is unavailable.");
      return;
    }
    const input = createReadStream(this.path(key), { encoding: "utf8" });
    const lines = createInterface({ input, crlfDelay: Infinity });
    try {
      for await (const line of lines) yield JSON.parse(line) as T;
    } finally {
      lines.close();
      input.destroy();
    }
  }
}
