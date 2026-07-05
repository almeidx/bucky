export class PreviewByteLimitError extends Error {
  constructor() {
    super("Preview exceeded byte limit.");
  }
}

export class PreviewTimeoutError extends Error {
  constructor() {
    super("Preview timed out.");
  }
}
