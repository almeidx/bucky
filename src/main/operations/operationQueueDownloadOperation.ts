import { downloadSelectionRoot } from "../../shared/modelLocalPaths.js";
import type { DownloadRequest, OperationReport } from "../../shared/types.js";
import {
  createDownloadOperationProgressState,
  queueDirectDownload,
  queuePrefixDownload,
  updateDownloadOperationProgress,
  updateDownloadPrefixListingProgress,
} from "./operationQueueDownloadProgressState.js";
import type { DownloadOperationHost } from "./operationQueueDownloadOperationTypes.js";
import { enqueueDownloadTransfer } from "./operationQueueDownloadTransferExecution.js";
import { DownloadDirectory } from "./operationQueueDownloadDirectory.js";
import { OperationQueueTransferWork } from "./operationQueueTransferWork.js";

export type {
  ByteProgress,
  DownloadOperationHost,
} from "./operationQueueDownloadOperationTypes.js";
export { runDownloadTransferRetry } from "./operationQueueDownloadTransferExecution.js";

export async function runDownloadOperation(
  host: DownloadOperationHost,
  report: OperationReport,
  request: DownloadRequest,
): Promise<void> {
  const signal = host.operationSignal(report);
  const work = new OperationQueueTransferWork();
  try {
    host.markReportRunning(report);
    const destination = request.destination;
    if (!destination) {
      throw new Error("No download destination selected.");
    }
    if (
      request.destinationKind === "file" &&
      (request.keys.length !== 1 || request.prefixes.length > 0)
    ) {
      throw new Error("Exact file destinations are only valid for a single object download.");
    }
    const stripPrefix =
      request.pathLayout === "bucket" ? "" : downloadSelectionRoot(request.keys, request.prefixes);
    const directory =
      request.destinationKind === "file" ? undefined : new DownloadDirectory(destination);
    await directory?.resolveRoot();
    const progress = createDownloadOperationProgressState(request);
    const updateProgress = () => {
      updateDownloadOperationProgress(host, report, progress);
    };
    updateProgress();
    for (const key of request.keys) {
      if (signal.aborted) {
        break;
      }
      queueDirectDownload(progress);
      work.add(
        enqueueDownloadTransfer(
          host,
          report,
          request,
          key,
          destination,
          stripPrefix,
          signal,
          updateProgress,
          directory,
        ),
      );
      updateProgress();
      await work.waitForCapacity();
      if (signal.aborted) {
        break;
      }
    }
    for (const prefix of request.prefixes) {
      if (signal.aborted) {
        break;
      }
      updateDownloadPrefixListingProgress(host, report, prefix, progress);
      for await (const object of host.adapter.listObjectsRecursive(
        request.connectionId,
        request.bucket,
        prefix,
        { abortSignal: signal },
      )) {
        if (signal.aborted) {
          break;
        }
        if (!object.key.startsWith(prefix)) {
          host.addReportDetail(report, {
            key: object.key,
            status: "skipped",
            message: "Skipped object outside requested prefix.",
          });
          updateProgress();
          continue;
        }
        queuePrefixDownload(progress);
        work.add(
          enqueueDownloadTransfer(
            host,
            report,
            request,
            object.key,
            destination,
            stripPrefix,
            signal,
            updateProgress,
            directory,
          ),
        );
        updateProgress();
        await work.waitForCapacity();
        if (signal.aborted) {
          break;
        }
      }
    }
    await work.finish();
    host.finishReport(report, { canceled: signal.aborted });
  } catch (error) {
    await work.drain();
    if (signal.aborted) {
      host.finishReport(report, { canceled: true });
    } else {
      host.failReport(report, error);
    }
  }
}
