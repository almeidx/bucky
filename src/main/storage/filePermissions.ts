import { chmod } from "node:fs/promises";

export async function repairFileMode(path: string): Promise<void> {
  try {
    await chmod(path, 0o600);
  } catch {
    return undefined;
  }
}
