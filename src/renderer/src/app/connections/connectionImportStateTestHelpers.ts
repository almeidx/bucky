import type { ImportCandidate } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";

export const awsProdCandidate = candidate({
  id: "aws:prod",
  displayName: "AWS prod",
  endpoint: "https://s3.amazonaws.com",
});
export const httpCandidate = candidate({
  id: "rclone:local",
  source: "rclone",
  displayName: "Local object store",
  endpoint: "http://127.0.0.1:9000",
});

export function candidate(overrides: Partial<ImportCandidate> = {}): ImportCandidate {
  return {
    id: "aws:default",
    source: "aws",
    profileName: "default",
    displayName: "AWS default",
    endpoint: "https://s3.amazonaws.com",
    hasSecret: true,
    ...overrides,
  };
}

export function connectionDialog(
  overrides: Partial<Extract<DialogState, { kind: "connection" }>> = {},
): DialogState {
  return {
    kind: "connection",
    ...overrides,
  };
}
