export { manifestTableRow, objectTableRow } from "./objectListSelectionFlowTestHelpers.js";

export const stateStoreUnavailableMessage = "State store unavailable.";

export function captureUnhandledRejections() {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);

  return {
    stop: () => process.off("unhandledRejection", onUnhandled),
    unhandled,
  };
}
