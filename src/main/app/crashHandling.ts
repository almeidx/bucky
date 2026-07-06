import { warnBestEffort, type Logger } from "../logging/logger.js";

export type CrashEvent = "uncaughtException" | "unhandledRejection";

export interface CrashProcessLike {
  on(event: CrashEvent, listener: (error: unknown) => void): void;
}

export interface CrashDialogLike {
  showErrorBox(title: string, content: string): void;
}

export function installCrashHandlers(input: {
  process: CrashProcessLike;
  logger: Logger;
  dialog: CrashDialogLike;
}): void {
  const reportCrash = (error: unknown): void => {
    void input.logger
      .crash(error)
      .then((path) => {
        showCrashDialog(
          input.dialog,
          "Bucky crashed",
          `A local redacted crash log was written to ${path}.`,
        );
      })
      .catch((crashError) => {
        warnBestEffort(input.logger, "Failed to write crash log", crashError);
        showCrashDialog(
          input.dialog,
          "Bucky crashed",
          "Bucky caught an unrecoverable error, but writing the local crash log failed.",
        );
      });
  };

  input.process.on("uncaughtException", reportCrash);
  input.process.on("unhandledRejection", reportCrash);
}

function showCrashDialog(dialog: CrashDialogLike, title: string, content: string): void {
  try {
    dialog.showErrorBox(title, content);
  } catch {
    // A crash dialog failure must not recurse into crash handling.
  }
}
