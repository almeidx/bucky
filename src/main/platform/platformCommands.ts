import { spawn } from "node:child_process";
import { constants as fsConstants } from "node:fs";
import { access } from "node:fs/promises";

export async function commandExists(command: string): Promise<boolean> {
  const pathEnv = process.env.PATH;
  if (!pathEnv) {
    return false;
  }
  const pathDirs = pathEnv.split(":");
  for (const directory of pathDirs) {
    try {
      await access(`${directory}/${command}`, fsConstants.X_OK);
      return true;
    } catch {
      // Continue searching PATH.
    }
  }
  return new Promise((resolve) => {
    // The name goes in as a positional argument, never interpolated into the
    // script, so a command name can never be read as shell syntax.
    const child = spawn("sh", ["-c", 'command -v "$1"', "sh", command]);
    child.on("close", (code) => resolve(code === 0));
    child.on("error", () => resolve(false));
  });
}

export function runCommand(command: string, args: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: "ignore" });
    child.on("close", (code) => resolve(code === 0));
    child.on("error", () => resolve(false));
  });
}

export function runCommandOutput(
  command: string,
  args: string[],
  timeoutMs = 1500,
): Promise<{ ok: boolean; stdout: string }> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "ignore"] });
    let settled = false;
    let stdout = "";
    const finish = (ok: boolean): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      resolve({ ok, stdout });
    };
    const timeout = setTimeout(() => {
      child.kill();
      finish(false);
    }, timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.on("close", (code) => finish(code === 0));
    child.on("error", () => {
      finish(false);
    });
  });
}
