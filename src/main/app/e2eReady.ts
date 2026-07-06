import { writeFile } from "node:fs/promises";

type ReadyApp = {
  quit(): void;
};

type ReadyWindow = {
  webContents: {
    getTitle(): string;
  };
};

type ReadyEnv = {
  BUCKY_E2E_MOCK?: string;
  BUCKY_E2E_QUIT_AFTER_READY?: string;
  BUCKY_E2E_READY_FILE?: string;
  NODE_ENV?: string;
};

export async function markE2eRendererReady(input: {
  app: ReadyApp;
  env?: ReadyEnv;
  now?: () => Date;
  window: ReadyWindow;
}): Promise<boolean> {
  const env = input.env ?? process.env;
  const readyFile = nonEmptyString(env.BUCKY_E2E_READY_FILE);
  if (env.NODE_ENV !== "test" || env.BUCKY_E2E_MOCK !== "1" || !readyFile) {
    return false;
  }

  const payload = {
    readyAt: (input.now?.() ?? new Date()).toISOString(),
    title: input.window.webContents.getTitle(),
  };
  await writeFile(readyFile, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });

  if (env.BUCKY_E2E_QUIT_AFTER_READY === "1") {
    setImmediate(() => input.app.quit());
  }
  return true;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
